import { randomBytes } from "node:crypto";
import { ReviewSchema } from "../shared/review";
import { FileError, readJsonFile } from "./files";
import { createServer, HttpError, listen, type Route } from "./http";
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

export async function startReviewServer(options: ReviewServerOptions): Promise<ReviewServer> {
  const token = options.token ?? randomBytes(32).toString("base64url");
  const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
  let lastRequest = Date.now();
  let stopping: Promise<void> | undefined;
  let markClosed: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    markClosed = resolve;
  });

  const routes: Route[] = [
    { method: "GET", path: "/api/health", handler: () => ({ ok: true }) },
    {
      method: "GET",
      path: "/api/review",
      handler: async () => {
        try {
          const review = await readJsonFile(options.review, ReviewSchema);
          if (!review) throw new HttpError(404, `The review file ${options.review} is gone.`);
          return review;
        } catch (error) {
          if (error instanceof FileError) throw new HttpError(500, error.message);
          throw error;
        }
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
