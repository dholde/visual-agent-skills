import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { z } from "zod";
import { ReviewSchema } from "../shared/review";
import {
  BoxIdSchema,
  BoxReviewSchema,
  PositionSchema,
  QuestionSchema,
  reviewSummary,
  type Session,
  withBoxReview,
} from "../shared/session";
import { AgentChannel } from "./agent-channel";
import { EventHub } from "./events";
import { FileError, formatIssues, readJsonFile } from "./files";
import { FreshnessCache } from "./freshness";
import { createServer, HttpError, listen, type Route, readJson } from "./http";
import { questionPrompt } from "./prompt";
import { SessionStore } from "./session-store";
import { removeServerInfo, writeServerInfo } from "./state";

/**
 * The review server of one worktree: serves the UI and the branch's review,
 * records itself in `.visual-review/server.json`, and stops when asked or
 * after a long time without requests (docs/decisions.md #31).
 */

export interface ReviewServerOptions {
  /** Top folder of the worktree; server.json goes into its `.visual-review/`. */
  root: string;
  branch: string;
  /** Path of the review.json to serve. */
  review: string;
  /** Folder of the built UI. */
  uiDir?: string;
  /** Fixed port (tests); random by default. */
  port?: number;
  /** Fixed token (tests); random by default. */
  token?: string;
  /** Stop after this long without any request. Default: 4 hours. */
  idleMs?: number;
}

export interface ReviewServer {
  port: number;
  token: string;
  /** The address to open, with the token in the fragment. */
  url: string;
  /** Stops the server and removes server.json. */
  close(): Promise<void>;
  /** Resolves once the server has stopped, for whatever reason. */
  closed: Promise<void>;
}

export const DEFAULT_IDLE_MS = 4 * 60 * 60 * 1000;

const AnswerSchema = z.object({
  text: z.string().trim().min(1, "The answer is empty.").max(100_000),
});

/** The session file belongs next to its review: `.visual-review/<branch>/session.json`. */
export function sessionFileFor(review: string): string {
  return join(dirname(review), "session.json");
}

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new HttpError(400, `Invalid request:\n${formatIssues(result.error)}`);
  return result.data;
}

async function loadReview(path: string) {
  try {
    const review = await readJsonFile(path, ReviewSchema);
    if (!review) throw new HttpError(404, `The review file ${path} is gone.`);
    return review;
  } catch (error) {
    if (error instanceof FileError) throw new HttpError(500, error.message);
    throw error;
  }
}

export async function startReviewServer(options: ReviewServerOptions): Promise<ReviewServer> {
  const token = options.token ?? randomBytes(32).toString("base64url");
  const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
  let lastRequest = Date.now();
  let stopping: Promise<void> | undefined;
  let markClosed: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    markClosed = resolve;
  });

  const initialReview = await readJsonFile(options.review, ReviewSchema);
  if (!initialReview) throw new FileError(`There is no review file at ${options.review}.`);
  const session = await SessionStore.open(
    sessionFileFor(options.review),
    initialReview.change.fingerprint,
  );
  const hub = new EventHub();
  const freshness = new FreshnessCache(options.root);
  const channel = new AgentChannel((status) => hub.broadcast("agent", status));
  // Questions nobody answered before the server stopped are still open.
  for (const entry of session.current.chat) {
    if (entry.answer === undefined) channel.push({ kind: "question", id: entry.id });
  }

  /** Saves a session change and tells the open pages. */
  const change = async (update: (s: Session) => Session) => {
    const updated = await session.update(update);
    hub.broadcast("session", updated);
    return updated;
  };

  const routes: Route[] = [
    { method: "GET", path: "/api/health", handler: () => ({ ok: true }) },
    {
      method: "GET",
      path: "/api/review",
      handler: () => loadReview(options.review),
    },
    { method: "GET", path: "/api/session", handler: () => session.current },
    {
      method: "GET",
      path: "/api/status",
      handler: async () => ({
        freshness: await freshness.get(await loadReview(options.review)),
        agent: channel.status,
        finishedAt: session.current.finishedAt,
      }),
    },
    {
      method: "PUT",
      path: "/api/session/steps/:stepId/:box",
      handler: async ({ req, params }) => {
        const box = parse(BoxIdSchema, params.box);
        const value = parse(BoxReviewSchema, await readJson(req));
        const stepId = params.stepId ?? "";
        // A change after finishing reopens the review.
        return change((s) => ({
          ...s,
          steps: withBoxReview(s.steps, stepId, box, value),
          finishedAt: undefined,
        }));
      },
    },
    {
      method: "PUT",
      path: "/api/session/position",
      handler: async ({ req }) => {
        const position = parse(PositionSchema, await readJson(req));
        return change((s) => ({ ...s, position }));
      },
    },
    {
      method: "GET",
      path: "/api/events",
      tokenInQuery: true,
      handler: ({ res }) => {
        hub.open(res, [
          { event: "session", data: session.current },
          { event: "agent", data: channel.status },
        ]);
      },
    },
    {
      method: "POST",
      path: "/api/questions",
      handler: async ({ req }) => {
        const { stepId, box, text } = parse(QuestionSchema, await readJson(req));
        let id = "";
        const updated = await change((s) => {
          id = `q-${s.chat.length + 1}`;
          const entry = { id, stepId, box, question: text, askedAt: new Date().toISOString() };
          return { ...s, chat: [...s.chat, entry] };
        });
        channel.push({ kind: "question", id });
        return updated;
      },
    },
    {
      method: "GET",
      path: "/api/agent/next",
      handler: async ({ url }) => {
        const seconds = Number(url.searchParams.get("timeout") ?? "50");
        const clamped = Math.min(120, Math.max(1, Number.isFinite(seconds) ? seconds : 50));
        const result = await channel.next(clamped * 1000, {
          fresh: url.searchParams.get("fresh") === "1",
          name: url.searchParams.get("agent") ?? undefined,
        });
        if (result.kind === "review") {
          const review = await loadReview(options.review);
          return { ...result, summary: reviewSummary(review, session.current) };
        }
        if (result.kind !== "question") return result;
        const entry = session.current.chat.find((other) => other.id === result.id);
        if (!entry) return { kind: "idle" };
        const review = await loadReview(options.review);
        return { ...result, prompt: questionPrompt(review, session.current.chat, entry) };
      },
    },
    {
      method: "POST",
      path: "/api/finish",
      handler: async () => {
        const updated = await change((s) => ({ ...s, finishedAt: new Date().toISOString() }));
        channel.push({ kind: "review" });
        return updated;
      },
    },
    {
      method: "POST",
      path: "/api/agent/answers/:id",
      handler: async ({ req, params }) => {
        const { text } = parse(AnswerSchema, await readJson(req));
        const id = params.id ?? "";
        if (!session.current.chat.some((entry) => entry.id === id)) {
          throw new HttpError(404, `There is no question "${id}".`);
        }
        const answeredAt = new Date().toISOString();
        await change((s) => ({
          ...s,
          chat: s.chat.map((entry) =>
            entry.id === id ? { ...entry, answer: text, answeredAt } : entry,
          ),
        }));
        channel.settle({ kind: "question", id });
        return { ok: true };
      },
    },
    {
      method: "POST",
      path: "/api/shutdown",
      handler: ({ res }) => {
        res.writeHead(204);
        res.end(() => void close());
      },
    },
  ];

  const server = createServer({
    token,
    routes,
    uiDir: options.uiDir,
    onRequest: () => {
      lastRequest = Date.now();
    },
  });
  const port = await listen(server, options.port);

  const idleCheck = setInterval(
    () => {
      if (Date.now() - lastRequest >= idleMs) void close();
    },
    Math.min(60_000, Math.max(50, idleMs / 4)),
  );
  idleCheck.unref();

  function close(): Promise<void> {
    stopping ??= (async () => {
      clearInterval(idleCheck);
      channel.close();
      hub.close();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
      await removeServerInfo(options.root, process.pid);
      markClosed();
    })();
    return stopping;
  }

  await writeServerInfo(options.root, {
    port,
    token,
    pid: process.pid,
    branch: options.branch,
    review: options.review,
    startedAt: new Date().toISOString(),
  });

  return { port, token, url: `http://127.0.0.1:${port}/#token=${token}`, close, closed };
}
