import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createRuntimeClient } from "./client";

/** The client against a fake browser: address, session storage and fetch. */

let storage: Map<string, string>;
let address: { hash: string; pathname: string; search: string };
let calls: { url: string; init: RequestInit }[];
let reply: { status: number; body: unknown };

beforeEach(() => {
  storage = new Map();
  address = { hash: "", pathname: "/", search: "" };
  calls = [];
  reply = { status: 200, body: {} };
  vi.stubGlobal("window", { location: address });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  vi.stubGlobal("history", {
    replaceState: (_state: unknown, _title: string, url: string) => {
      address.hash = url.includes("#") ? url.slice(url.indexOf("#")) : "";
    },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(reply.status === 204 ? null : JSON.stringify(reply.body), {
        status: reply.status,
      });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createRuntimeClient", () => {
  it("takes the token from the address, keeps it for the tab and removes it", () => {
    address.hash = "#token=secret";

    const client = createRuntimeClient();

    expect(client.token).toBe("secret");
    expect(address.hash).toBe("");
    expect(createRuntimeClient().token).toBe("secret");
  });

  it("loads data and state with the token and checks them", async () => {
    address.hash = "#token=secret";
    const client = createRuntimeClient();
    reply.body = { title: "A" };

    await expect(client.loadData(z.object({ title: z.string() }))).resolves.toEqual({ title: "A" });
    expect(calls[0]?.url).toBe("/api/data");
    expect(new Headers(calls[0]?.init.headers).get("authorization")).toBe("Bearer secret");

    reply.body = { title: 1 };
    await expect(client.loadState(z.object({ title: z.string() }))).rejects.toThrow();
    expect(calls[1]?.url).toBe("/api/state");
  });

  it("runs actions as POST /api/actions/<name>", async () => {
    address.hash = "#token=secret";
    const client = createRuntimeClient();

    await client.action("set-box", { checked: true });

    expect(calls[0]?.url).toBe("/api/actions/set-box");
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBe('{"checked":true}');
  });

  it("throws the server's message, or names the server", async () => {
    address.hash = "#token=secret";
    const client = createRuntimeClient({ serverName: "review server" });

    reply = { status: 400, body: { error: "Invalid request" } };
    await expect(client.action("x")).rejects.toThrow("Invalid request");
    reply = { status: 502, body: "nope" };
    await expect(client.status()).rejects.toThrow("The review server answered 502.");
  });

  it("refuses to call the server without a token", async () => {
    const client = createRuntimeClient({ noToken: "Open the address serve printed." });

    expect(client.token).toBeUndefined();
    await expect(client.status()).rejects.toThrow("Open the address serve printed.");
    expect(calls).toEqual([]);
  });
});
