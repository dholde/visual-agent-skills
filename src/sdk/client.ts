import type { z } from "zod";

/**
 * The browser side of the generic runtime (docs/decisions.md #39, #40): the
 * token, the skill's data and state, its actions, its status and the event
 * stream. Framework-free; `react.ts` adds hooks on top.
 *
 * The server puts its access token into the address (`#token=…`, never sent
 * over the network); the client keeps it for this tab and removes it from the
 * address bar (#32).
 */

const STORAGE_KEY = "runtime-token";

export interface AgentStatus {
  listening: boolean;
  name?: string;
}

export type Method = "GET" | "PUT" | "POST";

export interface RuntimeClient {
  /** The token, if this page was opened by the skill's `serve`. */
  token: string | undefined;
  /** Calls the server and returns the JSON answer; throws with the server's message. */
  request<T>(method: Method, path: string, body?: unknown, keepalive?: boolean): Promise<T>;
  loadData<T>(schema: z.ZodType<T>): Promise<T>;
  loadState<T>(schema: z.ZodType<T>): Promise<T>;
  /** Runs an action and returns the new state. `keepalive` lets it finish when the page closes. */
  action(name: string, payload?: unknown, keepalive?: boolean): Promise<unknown>;
  status<T>(): Promise<T>;
  /** Listens to the server's events; returns a function that stops listening. */
  subscribe(handlers: {
    state?: (state: unknown) => void;
    agent?: (status: AgentStatus) => void;
  }): () => void;
}

export interface ClientOptions {
  /** What the user calls the server in error messages. Default: "server". */
  serverName?: string;
  /** The message when the page was opened without the token. */
  noToken?: string;
}

function readToken(): string | undefined {
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (fromHash) {
    sessionStorage.setItem(STORAGE_KEY, fromHash);
    history.replaceState(null, "", window.location.pathname + window.location.search);
    return fromHash;
  }
  return sessionStorage.getItem(STORAGE_KEY) ?? undefined;
}

export function createRuntimeClient(options: ClientOptions = {}): RuntimeClient {
  const serverName = options.serverName ?? "server";
  const token = readToken();

  async function request<T>(
    method: Method,
    path: string,
    body?: unknown,
    keepalive = false,
  ): Promise<T> {
    if (!token) throw new Error(options.noToken ?? "This page was opened without its token.");
    const response = await fetch(path, {
      method,
      keepalive,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const message = await response
        .json()
        .then((data: { error?: string }) => data.error)
        .catch(() => undefined);
      throw new Error(message ?? `The ${serverName} answered ${response.status}.`);
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  return {
    token,
    request,
    loadData: async (schema) => schema.parse(await request("GET", "/api/data")),
    loadState: async (schema) => schema.parse(await request("GET", "/api/state")),
    action: (name, payload = {}, keepalive = false) =>
      request("POST", `/api/actions/${encodeURIComponent(name)}`, payload, keepalive),
    status: () => request("GET", "/api/status"),
    subscribe(handlers) {
      if (!token) return () => {};
      const source = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      const parse = (event: Event) => JSON.parse((event as MessageEvent<string>).data) as unknown;
      source.addEventListener("state", (event) => handlers.state?.(parse(event)));
      source.addEventListener("agent", (event) => handlers.agent?.(parse(event) as AgentStatus));
      return () => source.close();
    },
  };
}
