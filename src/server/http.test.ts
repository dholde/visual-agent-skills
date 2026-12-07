import { mkdirSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer, HttpError, listen, readJson } from "./http";
import { rawRequest, tempDir } from "./testing";

const TOKEN = "test-token-0123456789";
const auth = { authorization: `Bearer ${TOKEN}` };

let server: Server;
let port: number;
let requests = 0;

beforeEach(async () => {
  // A secret file right next to the UI folder, which must never be served.
  const parent = tempDir("vr-ui-");
  const ui = join(parent, "ui");
  mkdirSync(join(ui, "assets"), { recursive: true });
  writeFileSync(join(ui, "index.html"), "<!doctype html><title>UI</title>");
  writeFileSync(join(ui, "assets", "app.js"), "console.log('app');");
  writeFileSync(join(parent, "secret.txt"), "secret");

  requests = 0;
  server = createServer({
    token: TOKEN,
    uiDir: ui,
    onRequest: () => {
      requests++;
    },
    routes: [
      { method: "GET", path: "/api/health", handler: () => ({ ok: true }) },
      {
        method: "GET",
        path: "/api/items/:id",
        handler: ({ params }) => ({ id: params.id }),
      },
      { method: "PUT", path: "/api/items/:id", handler: async ({ req }) => readJson(req) },
      { method: "GET", path: "/api/events", tokenInQuery: true, handler: () => ({ events: [] }) },
      {
        method: "GET",
        path: "/api/teapot",
        handler: () => {
          throw new HttpError(418, "I am a teapot.");
        },
      },
    ],
  });
  port = await listen(server);
});

afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("the review server", () => {
  it("listens on 127.0.0.1 only", () => {
    expect((server.address() as AddressInfo).address).toBe("127.0.0.1");
  });

  it("answers API calls that carry the token", async () => {
    const res = await rawRequest(port, { path: "/api/health", headers: auth });

    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(requests).toBe(1);
  });

  it("passes path parameters", async () => {
    const res = await rawRequest(port, { path: "/api/items/add-config", headers: auth });

    expect(JSON.parse(res.body)).toEqual({ id: "add-config" });
  });

  it("rejects API calls without the right token", async () => {
    expect((await rawRequest(port, { path: "/api/health" })).status).toBe(401);
    const wrong = await rawRequest(port, {
      path: "/api/health",
      headers: { authorization: "Bearer nope" },
    });
    expect(wrong.status).toBe(401);
    expect(JSON.parse(wrong.body)).toEqual({ error: "Missing or wrong token." });
  });

  it("accepts the token in the query only where a route allows it", async () => {
    const events = await rawRequest(port, { path: `/api/events?token=${TOKEN}` });
    const health = await rawRequest(port, { path: `/api/health?token=${TOKEN}` });

    expect(events.status).toBe(200);
    expect(health.status).toBe(401);
  });

  it("rejects requests for another host name (DNS rebinding)", async () => {
    const res = await rawRequest(port, {
      path: "/api/health",
      headers: { ...auth, host: `evil.example:${port}` },
    });

    expect(res.status).toBe(403);
  });

  it("accepts localhost as the host name", async () => {
    const res = await rawRequest(port, {
      path: "/api/health",
      headers: { ...auth, host: `localhost:${port}` },
    });

    expect(res.status).toBe(200);
  });

  it("rejects writes from another origin and accepts its own", async () => {
    const body = JSON.stringify({ title: "x" });
    const foreign = await rawRequest(port, {
      method: "PUT",
      path: "/api/items/1",
      headers: { ...auth, origin: "https://evil.example", "content-type": "application/json" },
      body,
    });
    const own = await rawRequest(port, {
      method: "PUT",
      path: "/api/items/1",
      headers: { ...auth, origin: `http://127.0.0.1:${port}`, "content-type": "application/json" },
      body,
    });

    expect(foreign.status).toBe(403);
    expect(own.status).toBe(200);
    expect(JSON.parse(own.body)).toEqual({ title: "x" });
  });

  it("reports bad JSON and handler errors as JSON", async () => {
    const bad = await rawRequest(port, {
      method: "PUT",
      path: "/api/items/1",
      headers: auth,
      body: "{nope",
    });
    const teapot = await rawRequest(port, { path: "/api/teapot", headers: auth });

    expect(bad.status).toBe(400);
    expect(teapot.status).toBe(418);
    expect(JSON.parse(teapot.body)).toEqual({ error: "I am a teapot." });
  });

  it("answers unknown API routes with 404", async () => {
    expect((await rawRequest(port, { path: "/api/nope", headers: auth })).status).toBe(404);
  });

  it("serves the UI without a token, with security headers", async () => {
    const index = await rawRequest(port, { path: "/" });
    const asset = await rawRequest(port, { path: "/assets/app.js" });

    expect(index.status).toBe(200);
    expect(index.body).toContain("<title>UI</title>");
    expect(index.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(index.headers["x-frame-options"]).toBe("DENY");
    expect(asset.headers["content-type"]).toBe("text/javascript; charset=utf-8");
    expect(asset.headers["cache-control"]).toContain("immutable");
  });

  it("falls back to index.html for app paths, but not for missing files", async () => {
    expect((await rawRequest(port, { path: "/tour/step-1" })).body).toContain("<title>UI</title>");
    expect((await rawRequest(port, { path: "/assets/missing.js" })).status).toBe(404);
  });

  it("does not serve files outside the UI folder", async () => {
    for (const path of [
      "/../secret.txt",
      "/%2e%2e/secret.txt",
      "/..%2fsecret.txt",
      "/assets/..%2f..%2fsecret.txt",
    ]) {
      const res = await rawRequest(port, { path });
      expect(res.body).not.toContain("secret");
      expect(res.body).not.toContain("root:");
    }
  });
});
