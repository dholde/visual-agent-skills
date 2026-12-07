import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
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

  it("explains a review file that is broken", async () => {
    const { root, review } = repoWithReview('{"schemaVersion": 1}');
    running = await startReviewServer({ root, branch: "feature/x", review });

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
});
