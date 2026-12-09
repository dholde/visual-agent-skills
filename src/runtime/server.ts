import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { clearInterval, setInterval } from "node:timers";
import { z } from "zod";
import { AgentChannel } from "./agent-channel";
import { EventHub } from "./events";
import { FileError, formatIssues, readJsonFile } from "./files";
import { createServer, HttpError, listen, type Route, readJson } from "./http";
import type { AgentEvent, SkillContext, SkillDefinition } from "./skill";
import { removeServerInfo, writeServerInfo } from "./state";
import { StateStore } from "./state-store";

/**
 * The local server of one skill in one worktree: serves the skill's UI, its
 * data and state, runs the page's actions and passes events to the agent. It
 * records itself in `<dataDir>/server.json` and stops when asked or after a
 * long time without requests (docs/decisions.md #31).
 */

export interface ServerOptions {
  context: SkillContext;
  /** Path of the data file to serve. */
  data: string;
  /** Folder of the built UI. */
  uiDir?: string;
  /** Fixed port (tests); random by default. */
  port?: number;
  /** Fixed token (tests); random by default. */
  token?: string;
  /** Stop after this long without any request. Default: 4 hours. */
  idleMs?: number;
}

export interface RunningServer {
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

/** The state file belongs next to its data file, e.g. `.visual-review/<branch>/session.json`. */
export function stateFileFor<D, S>(skill: SkillDefinition<D, S>, data: string): string {
  return join(dirname(data), skill.state.file);
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new HttpError(400, `Invalid request:\n${formatIssues(result.error)}`);
  return result.data;
}

export async function startServer<D, S>(
  skill: SkillDefinition<D, S>,
  options: ServerOptions,
): Promise<RunningServer> {
  const { context } = options;
  const token = options.token ?? randomBytes(32).toString("base64url");
  const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
  let lastRequest = Date.now();
  let stopping: Promise<void> | undefined;
  let markClosed: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    markClosed = resolve;
  });

  /** Reads the data file again for every use: the agent may rewrite it while the server runs. */
  const loadData = async (): Promise<D> => {
    try {
      const data = await readJsonFile(options.data, skill.data.schema);
      if (data === undefined) throw new HttpError(404, `The file ${options.data} is gone.`);
      return data;
    } catch (error) {
      if (error instanceof FileError) throw new HttpError(500, error.message);
      throw error;
    }
  };

  const initialData = await readJsonFile(options.data, skill.data.schema);
  if (initialData === undefined) throw new FileError(`There is no file at ${options.data}.`);
  const store = await StateStore.open(
    stateFileFor(skill, options.data),
    skill.state.schema,
    () => skill.state.empty(initialData),
    (saved) => skill.state.open?.(saved, initialData) ?? saved,
  );
  const hub = new EventHub();
  const channel = new AgentChannel((status) => hub.broadcast("agent", status));
  // Events nobody answered before the server stopped are still open.
  for (const event of skill.agent.pending(store.current)) channel.push(event);

  /** Saves a state change, tells the open pages, then hands the agent its event. */
  const change = async (update: (state: S) => { state: S; agent?: AgentEvent }) => {
    let event: AgentEvent | undefined;
    const updated = await store.update((state) => {
      const result = update(state);
      event = result.agent;
      return result.state;
    });
    hub.broadcast("state", updated);
    if (event) channel.push(event);
    return updated;
  };

  const routes: Route[] = [
    { method: "GET", path: "/api/health", handler: () => ({ ok: true }) },
    { method: "GET", path: "/api/data", handler: () => loadData() },
    { method: "GET", path: "/api/state", handler: () => store.current },
    {
      method: "GET",
      path: "/api/status",
      handler: async () => ({
        ...(await skill.status?.api?.({ context, data: await loadData(), state: store.current })),
        agent: channel.status,
      }),
    },
    {
      method: "POST",
      path: "/api/actions/:name",
      handler: async ({ req, params }) => {
        const name = params.name ?? "";
        const definition = Object.hasOwn(skill.actions, name) ? skill.actions[name] : undefined;
        if (!definition) throw new HttpError(404, `There is no action "${name}".`);
        const payload = parse(definition.schema, (await readJson(req)) ?? {});
        return change((state) => definition.run(state, payload));
      },
    },
    {
      method: "GET",
      path: "/api/events",
      tokenInQuery: true,
      handler: ({ res }) => {
        hub.open(res, [
          { event: "state", data: store.current },
          { event: "agent", data: channel.status },
        ]);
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
        if (result.kind === "idle" || result.kind === "replaced") return { kind: result.kind };
        const event = result as AgentEvent;
        const text = skill.agent.text(event, await loadData(), store.current);
        if (text === undefined) return { kind: "idle" };
        return { kind: event.kind, id: event.id, text };
      },
    },
    {
      method: "POST",
      path: "/api/agent/answers/:id",
      handler: async ({ req, params }) => {
        const { text } = parse(AnswerSchema, await readJson(req));
        const id = params.id ?? "";
        if (skill.agent.answer(store.current, id, text) === undefined) {
          throw new HttpError(404, `There is nothing to answer with the id "${id}".`);
        }
        await change((state) => ({ state: skill.agent.answer(state, id, text) ?? state }));
        channel.settle(id);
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
    name: skill.serverName,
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
      await removeServerInfo(skill, context.root, process.pid);
      markClosed();
    })();
    return stopping;
  }

  await writeServerInfo(skill, context.root, {
    port,
    token,
    pid: process.pid,
    branch: context.branch,
    data: options.data,
    startedAt: new Date().toISOString(),
  });

  return { port, token, url: `http://127.0.0.1:${port}/#token=${token}`, close, closed };
}
