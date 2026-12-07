import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import type { z } from "zod";
import { ReviewSchema } from "../shared/review";
import { BoxIdSchema, BoxReviewSchema, PositionSchema, withBoxReview } from "../shared/session";
import { FileError, formatIssues, readJsonFile } from "./files";
import { createServer, HttpError, listen, type Route, readJson } from "./http";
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

  const routes: Route[] = [
    { method: "GET", path: "/api/health", handler: () => ({ ok: true }) },
    {
      method: "GET",
      path: "/api/review",
      handler: () => loadReview(options.review),
    },
    { method: "GET", path: "/api/session", handler: () => session.current },
    {
      method: "PUT",
      path: "/api/session/steps/:stepId/:box",
      handler: async ({ req, params }) => {
        const box = parse(BoxIdSchema, params.box);
        const value = parse(BoxReviewSchema, await readJson(req));
        const stepId = params.stepId ?? "";
        return session.update((s) => ({ ...s, steps: withBoxReview(s.steps, stepId, box, value) }));
      },
    },
    {
      method: "PUT",
      path: "/api/session/position",
      handler: async ({ req }) => {
        const position = parse(PositionSchema, await readJson(req));
        return session.update((s) => ({ ...s, position }));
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
