import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, resolve, sep } from "node:path";

/**
 * The local HTTP server: a tiny router for `/api`, the built UI as static
 * files, and the checks from docs/decisions.md #9. It only listens on
 * 127.0.0.1, every request must name that host, and every API call needs the
 * session token.
 */

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface RequestContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Readonly<Record<string, string>>;
}

export type Handler = (context: RequestContext) => unknown;

export interface Route {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** A path like `/api/actions/:name`. */
  path: string;
  handler: Handler;
  /** Accept the token as `?token=` too, for EventSource, which can't send headers. */
  tokenInQuery?: boolean;
}

export interface ServerOptions {
  token: string;
  /** What the user calls the server in error messages. Default: "server". */
  name?: string;
  routes: readonly Route[];
  /** Folder of the built UI; without it, only `/api` is served. */
  uiDir?: string;
  /** Called on every request, e.g. to reset an idle timer. */
  onRequest?: () => void;
}

interface CompiledRoute extends Route {
  pattern: RegExp;
  names: string[];
}

function compile(route: Route): CompiledRoute {
  const names: string[] = [];
  const source = route.path
    .split("/")
    .map((part) => {
      if (!part.startsWith(":")) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      names.push(part.slice(1));
      return "([^/]+)";
    })
    .join("/");
  return { ...route, pattern: new RegExp(`^${source}$`), names };
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'",
};

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(text);
}

const MAX_BODY = 1024 * 1024;

/** Reads a JSON request body of at most 1 MB. */
export async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, "The request body is too large.");
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "The request body is not valid JSON.");
  }
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function bearer(req: IncomingMessage): string | undefined {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined;
}

/** Creates the server. Call `listen` to start it on a random local port. */
export function createServer(options: ServerOptions): Server {
  const routes = options.routes.map(compile);
  const name = options.name ?? "server";
  const uiDir = options.uiDir ? resolve(options.uiDir) : undefined;

  const server = createHttpServer(async (req, res) => {
    options.onRequest?.();
    try {
      const port = (server.address() as AddressInfo).port;
      const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];

      // Another website can make the browser send requests to this port, but
      // not with this Host header (DNS rebinding) or with our Origin.
      if (!hosts.includes(req.headers.host ?? "")) {
        throw new HttpError(403, `Requests must be made to the local ${name}.`);
      }
      const method = req.method ?? "GET";
      const origin = req.headers.origin;
      if (method !== "GET" && method !== "HEAD" && origin !== undefined) {
        if (!hosts.some((host) => origin === `http://${host}`)) {
          throw new HttpError(403, "Requests from other sites are not allowed.");
        }
      }

      const url = new URL(req.url ?? "/", `http://${hosts[0]}`);
      if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
        await handleApi(req, res, url, method);
      } else if (method === "GET" || method === "HEAD") {
        await serveStatic(res, url.pathname, method);
      } else {
        throw new HttpError(405, "Method not allowed.");
      }
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (error instanceof HttpError) {
        sendJson(res, error.status, { error: error.message });
      } else {
        sendJson(res, 500, { error: `Internal error in the ${name}.` });
        console.error(error);
      }
    }
  });

  async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL, method: string) {
    for (const route of routes) {
      if (route.method !== method) continue;
      const match = route.pattern.exec(url.pathname);
      if (!match) continue;

      const given =
        bearer(req) ?? (route.tokenInQuery ? (url.searchParams.get("token") ?? "") : "");
      if (!sameSecret(given, options.token)) {
        throw new HttpError(401, "Missing or wrong token.");
      }

      const params: Record<string, string> = {};
      route.names.forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1] ?? "");
      });
      const result = await route.handler({ req, res, url, params });
      if (!res.headersSent && !res.writableEnded) {
        if (result === undefined) {
          res.writeHead(204, SECURITY_HEADERS);
          res.end();
        } else {
          sendJson(res, 200, result);
        }
      }
      return;
    }
    throw new HttpError(404, `No API route for ${method} ${url.pathname}.`);
  }

  async function serveStatic(res: ServerResponse, pathname: string, method: string) {
    if (!uiDir) throw new HttpError(404, "Not found.");
    let relative: string;
    try {
      relative = decodeURIComponent(pathname);
    } catch {
      throw new HttpError(400, "Bad path.");
    }
    const file = resolve(join(uiDir, relative));
    if (file !== uiDir && !file.startsWith(uiDir + sep)) throw new HttpError(404, "Not found.");

    let target = file;
    const info = await stat(target).catch(() => undefined);
    if (!info?.isFile()) {
      // Paths without a file extension belong to the single-page app.
      if (extname(relative) !== "") throw new HttpError(404, "Not found.");
      target = join(uiDir, "index.html");
      if (!(await stat(target).catch(() => undefined))?.isFile()) {
        throw new HttpError(404, "The UI is not built.");
      }
    }

    const isIndex = target.endsWith(`${sep}index.html`);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": CONTENT_TYPES[extname(target)] ?? "application/octet-stream",
      // Built assets have content hashes in their names; index.html doesn't.
      "Cache-Control": isIndex ? "no-cache" : "public, max-age=31536000, immutable",
    });
    if (method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(target).pipe(res);
  }

  return server;
}

/** Starts the server on 127.0.0.1 and resolves with its port (random unless given). */
export function listen(server: Server, port = 0): Promise<number> {
  return new Promise((resolvePort, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolvePort((server.address() as AddressInfo).port);
    });
  });
}
