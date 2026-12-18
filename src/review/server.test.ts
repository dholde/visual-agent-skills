import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type RunningServer, startServer } from "../runtime/server";
import { rawRequest, tempRepo } from "../runtime/testing";
import { sampleReview } from "../ui/fixtures/sample";
import { reviewFile } from "./layout";
import { visualReview } from "./skill";

/** The review skill on the generic server: the review's actions and agent texts. */

let running: RunningServer | undefined;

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

function startReviewServer({ root, review }: { root: string; review: string }) {
  return startServer(visualReview, {
    context: { root, branch: "feature/x", dir: dirname(review) },
    data: review,
  });
}

describe("the review server", () => {
  it("serves the review", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, review });

    const res = await rawRequest(running.port, {
      path: "/api/data",
      headers: { authorization: `Bearer ${running.token}` },
    });
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body).title).toBe(sampleReview().title);
  });

  it("saves the reviewer's work in session.json next to the review", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, review });
    const headers = {
      authorization: `Bearer ${running.token}`,
      "content-type": "application/json",
    };

    const empty = await rawRequest(running.port, { path: "/api/state", headers });
    expect(JSON.parse(empty.body)).toEqual({
      schemaVersion: 1,
      reviewFingerprint: sampleReview().change.fingerprint,
      steps: {},
      risks: { checked: false, comment: "" },
      chat: [],
    });

    const saved = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/set-box",
      headers,
      body: JSON.stringify({
        stepId: "add-database-config",
        box: "tests",
        checked: false,
        comment: "Test the NaN case.",
      }),
    });
    await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/set-position",
      headers,
      body: JSON.stringify({ stepId: "add-database-config" }),
    });

    expect(saved.status).toBe(200);
    const file = JSON.parse(readFileSync(join(dirname(review), "session.json"), "utf8"));
    expect(file.steps).toEqual({
      "add-database-config": { tests: { checked: false, comment: "Test the NaN case." } },
    });
    expect(file.position).toEqual({ stepId: "add-database-config" });

    const risks = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/set-risks",
      headers,
      body: JSON.stringify({ checked: false, comment: "Document the empty database." }),
    });
    expect(risks.status).toBe(200);
    expect(JSON.parse(risks.body).risks).toEqual({
      checked: false,
      comment: "Document the empty database.",
    });
  });

  it("refuses an unknown part or a malformed body", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, review });
    const headers = { authorization: `Bearer ${running.token}` };

    const unknownBox = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/set-box",
      headers,
      body: JSON.stringify({
        stepId: "add-database-config",
        box: "colour",
        checked: true,
        comment: "",
      }),
    });
    const badBody = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/set-box",
      headers,
      body: JSON.stringify({ stepId: "add-database-config", box: "what", checked: "yes" }),
    });

    expect(unknownBox.status).toBe(400);
    expect(badBody.status).toBe(400);
    expect(JSON.parse(badBody.body).error).toMatch(/checked/);
  });

  it("passes a question to the agent and its answer back to the page", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, review });
    const port = running.port;
    const headers = { authorization: `Bearer ${running.token}` };
    const events = openEvents(port, running.token);

    const waiting = rawRequest(port, {
      path: "/api/agent/next?timeout=5&fresh=1&agent=Claude%20Code",
      headers,
    });
    const asked = await rawRequest(port, {
      method: "POST",
      path: "/api/actions/ask",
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
    expect(question.text).toContain("Question:\nHow do I fix it?");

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

  it("passes a question about the risks of the whole change to the agent", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, review });
    const headers = { authorization: `Bearer ${running.token}` };

    const waiting = rawRequest(running.port, {
      path: "/api/agent/next?timeout=5&fresh=1",
      headers,
    });
    const asked = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/ask",
      headers,
      body: JSON.stringify({ box: "risks", text: "Must existing deployments change?" }),
    });
    expect(asked.status).toBe(200);
    expect(JSON.parse(asked.body).chat.at(-1)).toMatchObject({
      id: "q-1",
      box: "risks",
      question: "Must existing deployments change?",
    });
    expect(JSON.parse(asked.body).chat.at(-1).stepId).toBeUndefined();

    const question = JSON.parse((await waiting).body);
    expect(question).toMatchObject({ kind: "question", id: "q-1" });
    expect(question.text).toContain("Part: Risks of the whole change");
    expect(question.text).toContain("Question:\nMust existing deployments change?");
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
    running = await startReviewServer({ root, review });

    const next = await rawRequest(running.port, {
      path: "/api/agent/next?timeout=1&fresh=1",
      headers: { authorization: `Bearer ${running.token}` },
    });

    expect(JSON.parse(next.body)).toMatchObject({ kind: "question", id: "q-1" });
  });

  it("reports whether the review is current, and the agent", async () => {
    const { root, review } = repoWithReview();
    running = await startReviewServer({ root, review });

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
    running = await startReviewServer({ root, review });
    const headers = { authorization: `Bearer ${running.token}` };
    const setBox = (body: unknown) =>
      rawRequest(running?.port ?? 0, {
        method: "POST",
        path: "/api/actions/set-box",
        headers,
        body: JSON.stringify(body),
      });

    await setBox({
      stepId: "add-database-config",
      box: "tests",
      checked: false,
      comment: "Test the NaN case.",
    });
    const finished = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/finish",
      headers,
    });
    expect(JSON.parse(finished.body).finishedAt).toEqual(expect.any(String));

    const next = JSON.parse(
      (await rawRequest(running.port, { path: "/api/agent/next?timeout=1&fresh=1", headers })).body,
    );
    expect(next.kind).toBe("review");
    expect(next.text).toContain(
      '- Step 2 · Add database config · Test coverage: "Test the NaN case."',
    );

    const reopened = await setBox({
      stepId: "add-database-config",
      box: "tests",
      checked: true,
      comment: "Test the NaN case.",
    });
    expect(JSON.parse(reopened.body).finishedAt).toBeUndefined();

    const finishedAgain = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/finish",
      headers,
    });
    expect(JSON.parse(finishedAgain.body).finishedAt).toEqual(expect.any(String));
    const risksChanged = await rawRequest(running.port, {
      method: "POST",
      path: "/api/actions/set-risks",
      headers,
      body: JSON.stringify({ checked: true, comment: "" }),
    });
    expect(JSON.parse(risksChanged.body).finishedAt).toBeUndefined();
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
