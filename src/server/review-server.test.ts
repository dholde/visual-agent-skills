import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sampleReview } from "../ui/fixtures/sample";
import { reviewFile, serverFile } from "./paths";
import { type ReviewServer, startReviewServer } from "./review-server";
import { readServerInfo } from "./state";
import { git, rawRequest, tempRepo } from "./testing";

let running: ReviewServer | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
});

function repoWithReview(content: string = JSON.stringify(sampleReview())) {
  const root = tempRepo();
  const review = reviewFile(root, "feature/x");
  mkdirSync(dirname(review), { recursive: true });
  writeFileSync(review, content);
  return { root, review };
}

describe("the review server", () => {
  it("records itself in server.json and serves the review", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });

    expect(git(root, "status", "--porcelain", "--untracked-files=all")).not.toContain(
      "server.json",
    );
    const info = await readServerInfo(root);
    expect(info).toMatchObject({ port: running.port, pid: process.pid, branch: "feature/x" });
    expect(running.url).toBe(`http://127.0.0.1:${running.port}/#token=${running.token}`);

    const res = await rawRequest(running.port, {
      path: "/api/review",
      headers: { authorization: `Bearer ${running.token}` },
    });
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body).title).toBe(sampleReview().title);
  });

  it("refuses to start with a broken review, and explains one that breaks later", async () => {
    const broken = repoWithReview('{"schemaVersion": 1}');
    await expect(
      startReviewServer({ root: broken.root, branch: "feature/x", review: broken.review }),
    ).rejects.toThrow(/does not have the expected shape/);

    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });
    writeFileSync(review, '{"schemaVersion": 1}');

    const res = await rawRequest(running.port, {
      path: "/api/review",
      headers: { authorization: `Bearer ${running.token}` },
    });
    expect(res.status).toBe(500);
    expect(JSON.parse(res.body).error).toMatch(/does not have the expected shape/);
  });

  it("stops when asked and removes server.json", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });

    const res = await rawRequest(running.port, {
      method: "POST",
      path: "/api/shutdown",
      headers: { authorization: `Bearer ${running.token}` },
    });
    await running.closed;

    expect(res.status).toBe(204);
    expect(existsSync(serverFile(root))).toBe(false);
  });

  it("stops by itself after the idle time", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review, idleMs: 150 });

    await expect(running.closed).resolves.toBeUndefined();
    expect(existsSync(serverFile(root))).toBe(false);
  });

  it("saves the reviewer's work in session.json next to the review", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });
    const headers = {
      authorization: `Bearer ${running.token}`,
      "content-type": "application/json",
    };

    const empty = await rawRequest(running.port, { path: "/api/session", headers });
    expect(JSON.parse(empty.body)).toEqual({
      schemaVersion: 1,
      reviewFingerprint: sampleReview().change.fingerprint,
      steps: {},
      chat: [],
    });

    const saved = await rawRequest(running.port, {
      method: "PUT",
      path: "/api/session/steps/add-database-config/tests",
      headers,
      body: JSON.stringify({ checked: false, comment: "Test the NaN case." }),
    });
    await rawRequest(running.port, {
      method: "PUT",
      path: "/api/session/position",
      headers,
      body: JSON.stringify({ stepId: "add-database-config" }),
    });

    expect(saved.status).toBe(200);
    const file = JSON.parse(readFileSync(join(dirname(review), "session.json"), "utf8"));
    expect(file.steps).toEqual({
      "add-database-config": { tests: { checked: false, comment: "Test the NaN case." } },
    });
    expect(file.position).toEqual({ stepId: "add-database-config" });
  });

  it("refuses an unknown part or a malformed body", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });
    const headers = { authorization: `Bearer ${running.token}` };

    const unknownBox = await rawRequest(running.port, {
      method: "PUT",
      path: "/api/session/steps/add-database-config/colour",
      headers,
      body: JSON.stringify({ checked: true, comment: "" }),
    });
    const badBody = await rawRequest(running.port, {
      method: "PUT",
      path: "/api/session/steps/add-database-config/what",
      headers,
      body: JSON.stringify({ checked: "yes" }),
    });

    expect(unknownBox.status).toBe(400);
    expect(badBody.status).toBe(400);
    expect(JSON.parse(badBody.body).error).toMatch(/checked/);
  });

  it("passes a question to the agent and its answer back to the page", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });
    const port = running.port;
    const headers = { authorization: `Bearer ${running.token}` };
    const events = openEvents(port, running.token);

    const waiting = rawRequest(port, {
      path: "/api/agent/next?timeout=5&fresh=1&agent=Claude%20Code",
      headers,
    });
    const asked = await rawRequest(port, {
      method: "POST",
      path: "/api/questions",
      headers,
      body: JSON.stringify({
        stepId: "serve-requests-from-database",
        box: "risks",
        text: "How do I fix it?",
      }),
    });
    expect(asked.status).toBe(200);

    const question = JSON.parse((await waiting).body);
    expect(question).toMatchObject({ kind: "question", id: "q-1" });
    expect(question.prompt).toContain("Question:\nHow do I fix it?");

    const answered = await rawRequest(port, {
      method: "POST",
      path: "/api/agent/answers/q-1",
      headers,
      body: JSON.stringify({ text: "Check the owner in the update." }),
    });
    expect(answered.status).toBe(200);

    const session = JSON.parse(readFileSync(join(dirname(review), "session.json"), "utf8"));
    expect(session.chat).toEqual([
      expect.objectContaining({ id: "q-1", answer: "Check the owner in the update." }),
    ]);
    await expect.poll(() => events.text()).toContain('"answer":"Check the owner in the update."');
    expect(events.text()).toContain('event: agent\ndata: {"listening":true,"name":"Claude Code"}');
    events.close();

    const unknown = await rawRequest(port, {
      method: "POST",
      path: "/api/agent/answers/q-9",
      headers,
      body: JSON.stringify({ text: "x" }),
    });
    expect(unknown.status).toBe(404);
  });

  it("hands questions that were never answered to the agent after a restart", async () => {
    const { root, review } = repoWithReview();
    writeFileSync(
      join(dirname(review), "session.json"),
      JSON.stringify({
        schemaVersion: 1,
        reviewFingerprint: "sha256:old",
        steps: {},
        chat: [
          {
            id: "q-1",
            stepId: "add-repositories",
            box: "why",
            question: "Why classes?",
            askedAt: "2026-12-07T10:00:00Z",
          },
        ],
      }),
    );
    running = await startReviewServer({ root, branch: "feature/x", review });

    const next = await rawRequest(running.port, {
      path: "/api/agent/next?timeout=1&fresh=1",
      headers: { authorization: `Bearer ${running.token}` },
    });

    expect(JSON.parse(next.body)).toMatchObject({ kind: "question", id: "q-1" });
  });

  it("reports whether the review is current, and the agent", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });

    const res = await rawRequest(running.port, {
      path: "/api/status",
      headers: { authorization: `Bearer ${running.token}` },
    });

    // The sample's commits are not in this temp repo, so this can't be told.
    expect(JSON.parse(res.body)).toEqual({
      freshness: "unknown",
      agent: { listening: false },
    });
  });

  it("sends the finished review to the agent and reopens it on a later change", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, branch: "feature/x", review });
    const headers = { authorization: `Bearer ${running.token}` };
    const put = (path: string, body: unknown) =>
      rawRequest(running?.port ?? 0, { method: "PUT", path, headers, body: JSON.stringify(body) });

    await put("/api/session/steps/add-database-config/tests", {
      checked: false,
      comment: "Test the NaN case.",
    });
    const finished = await rawRequest(running.port, {
      method: "POST",
      path: "/api/finish",
      headers,
    });
    expect(JSON.parse(finished.body).finishedAt).toEqual(expect.any(String));

    const next = JSON.parse(
      (await rawRequest(running.port, { path: "/api/agent/next?timeout=1&fresh=1", headers })).body,
    );
    expect(next.kind).toBe("review");
    expect(next.summary).toContain(
      '- Step 2 · Add database config · Test coverage: "Test the NaN case."',
    );

    const reopened = await put("/api/session/steps/add-database-config/tests", {
      checked: true,
      comment: "Test the NaN case.",
    });
    expect(JSON.parse(reopened.body).finishedAt).toBeUndefined();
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
