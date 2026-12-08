import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { echoSkill } from "./echo-skill";
import { branchDir, serverFile } from "./paths";
import { type RunningServer, startServer } from "./server";
import { readServerInfo } from "./state";
import { git, rawRequest, tempRepo } from "./testing";

/** The generic server, run with the test-only echo skill. */

let running: RunningServer | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
});

function repoWithData(content = JSON.stringify({ title: "Echo" })) {
  const root = tempRepo();
  const dir = branchDir(echoSkill, root, "feature/x");
  const data = join(dir, "data.json");
  mkdirSync(dir, { recursive: true });
  writeFileSync(data, content);
  return { root, data, context: { root, branch: "feature/x", dir } };
}

async function start(idleMs?: number) {
  const repo = repoWithData();
  running = await startServer(echoSkill, { context: repo.context, data: repo.data, idleMs });
  const server = running;
  const headers = { authorization: `Bearer ${server.token}`, "content-type": "application/json" };
  const call = (method: string, path: string, body?: unknown) =>
    rawRequest(server.port, {
      method,
      path,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { ...repo, server, call };
}

describe("the generic server", () => {
  it("records itself in server.json, ignored by git, and serves the data", async () => {
    const { root, server, call } = await start();

    expect(git(root, "status", "--porcelain", "--untracked-files=all")).not.toContain(
      "server.json",
    );
    expect(readFileSync(join(root, ".echo", ".gitignore"), "utf8")).toContain("**/state.json");
    expect(await readServerInfo(echoSkill, root)).toMatchObject({
      port: server.port,
      pid: process.pid,
      branch: "feature/x",
    });
    expect(server.url).toBe(`http://127.0.0.1:${server.port}/#token=${server.token}`);
    expect(JSON.parse((await call("GET", "/api/data")).body)).toEqual({ title: "Echo" });
  });

  it("refuses to start with broken data, and explains data that breaks later", async () => {
    const broken = repoWithData('{"title": 1}');
    await expect(
      startServer(echoSkill, { context: broken.context, data: broken.data }),
    ).rejects.toThrow(/does not have the expected shape/);

    const { data, call } = await start();
    writeFileSync(data, '{"title": 1}');

    const res = await call("GET", "/api/data");
    expect(res.status).toBe(500);
    expect(JSON.parse(res.body).error).toMatch(/does not have the expected shape/);
  });

  it("runs actions, saves the state next to the data and tells the pages", async () => {
    const { data, server, call } = await start();
    const events = openEvents(server.port, server.token);

    const res = await call("POST", "/api/actions/note", { text: "first" });

    expect(res.status).toBe(200);
    expect(JSON.parse(res.body).notes).toEqual(["first"]);
    expect(JSON.parse(readFileSync(join(dirname(data), "state.json"), "utf8")).notes).toEqual([
      "first",
    ]);
    await expect.poll(() => events.text()).toContain('event: state\ndata: {"notes":["first"]');
    events.close();
  });

  it("refuses unknown actions and invalid payloads", async () => {
    const { call } = await start();

    expect((await call("POST", "/api/actions/nope", {})).status).toBe(404);
    expect((await call("POST", "/api/actions/toString", {})).status).toBe(404);
    const bad = await call("POST", "/api/actions/note", { text: 5 });
    expect(bad.status).toBe(400);
    expect(JSON.parse(bad.body).error).toMatch(/text/);
  });

  it("passes an event to the agent and its answer back", async () => {
    const { call } = await start();

    const waiting = call("GET", "/api/agent/next?timeout=5&fresh=1&agent=Tester");
    await call("POST", "/api/actions/ask", { text: "Why?" });

    expect(JSON.parse((await waiting).body)).toEqual({ kind: "ask", id: "a-1", text: "Why?" });
    expect((await call("POST", "/api/agent/answers/a-1", { text: "Because." })).status).toBe(200);
    expect(JSON.parse((await call("GET", "/api/state")).body).asks[0].answer).toBe("Because.");
    expect((await call("POST", "/api/agent/answers/a-9", { text: "x" })).status).toBe(404);
    expect(JSON.parse((await call("GET", "/api/agent/next?timeout=1&fresh=1")).body)).toEqual({
      kind: "idle",
    });
  });

  it("hands events without an answer out once", async () => {
    const { call } = await start();
    await call("POST", "/api/actions/done", {});

    expect(JSON.parse((await call("GET", "/api/agent/next?timeout=1")).body)).toEqual({
      kind: "done",
      text: "Done with Echo.",
    });
    expect(JSON.parse((await call("GET", "/api/agent/next?timeout=1&fresh=1")).body).kind).toBe(
      "idle",
    );
  });

  it("hands open events to the agent again after a restart", async () => {
    const repo = repoWithData();
    writeFileSync(
      join(repo.context.dir, "state.json"),
      JSON.stringify({ notes: [], asks: [{ id: "a-1", text: "Still open?" }], done: false }),
    );
    running = await startServer(echoSkill, { context: repo.context, data: repo.data });

    const next = await rawRequest(running.port, {
      path: "/api/agent/next?timeout=1&fresh=1",
      headers: { authorization: `Bearer ${running.token}` },
    });

    expect(JSON.parse(next.body)).toEqual({ kind: "ask", id: "a-1", text: "Still open?" });
  });

  it("adds the skill's fields to the status", async () => {
    const { call } = await start();
    await call("POST", "/api/actions/note", { text: "first" });

    expect(JSON.parse((await call("GET", "/api/status")).body)).toEqual({
      notes: 1,
      agent: { listening: false },
    });
  });

  it("stops when asked, or by itself when idle, and removes server.json", async () => {
    const asked = await start();
    const res = await asked.call("POST", "/api/shutdown");
    await asked.server.closed;
    expect(res.status).toBe(204);
    expect(existsSync(serverFile(echoSkill, asked.root))).toBe(false);

    const idle = await start(150);
    await expect(idle.server.closed).resolves.toBeUndefined();
    expect(existsSync(serverFile(echoSkill, idle.root))).toBe(false);
  });
});

/** Reads the server's event stream in the background. */
function openEvents(port: number, token: string) {
  let received = "";
  const req = httpRequest(
    {
      host: "127.0.0.1",
      port,
      path: `/api/events?token=${token}`,
      headers: { host: `127.0.0.1:${port}` },
    },
    (res) =>
      res.on("data", (chunk: Buffer) => {
        received += chunk.toString("utf8");
      }),
  );
  req.on("error", () => {});
  req.end();
  return { text: () => received, close: () => req.destroy() };
}
