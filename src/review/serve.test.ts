import { execFile } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { build } from "esbuild";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { serverFile } from "../runtime/paths";
import { readServerInfo } from "../runtime/state";
import { git, rawRequest, tempDir, tempRepo } from "../runtime/testing";
import { sampleReview } from "../ui/fixtures/sample";
import { LAYOUT, reviewFile } from "./layout";

/** Runs the bundled `vr` command like an agent would, in a temp repo. */

let vr: string;
const repos: string[] = [];

beforeAll(async () => {
  vr = join(tempDir("vr-bundle-"), "vr.mjs");
  await build({
    entryPoints: ["src/review/bin.ts"],
    outfile: vr,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
});

afterEach(async () => {
  for (const repo of repos.splice(0)) await run(repo, "stop");
});

function run(cwd: string, ...args: string[]) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    execFile(process.execPath, [vr, ...args], { cwd }, (error, stdout, stderr) => {
      resolve({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr });
    });
  });
}

function repoWithReview(): string {
  const root = tempRepo();
  git(root, "checkout", "--quiet", "-b", "feature/x");
  const file = reviewFile(root, "feature/x");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(sampleReview()));
  repos.push(root);
  return root;
}

describe("vr serve and vr stop", () => {
  it("starts the server in the background, replaces it, and stops it", async () => {
    const root = repoWithReview();

    const first = await run(root, "serve", "--no-open");
    expect(first.code).toBe(0);
    expect(first.stdout).toMatch(/Review server running: http:\/\/127\.0\.0\.1:\d+\/#token=\S+/);
    const info = await readServerInfo(LAYOUT, root);
    expect(info).toBeDefined();
    const health = await rawRequest(info?.port ?? 0, {
      path: "/api/health",
      headers: { authorization: `Bearer ${info?.token}` },
    });
    expect(health.status).toBe(200);

    const second = await run(root, "serve", "--no-open");
    expect(second.stdout).toContain("Replaced the review server that was running.");
    expect((await readServerInfo(LAYOUT, root))?.pid).not.toBe(info?.pid);

    const stopped = await run(root, "stop");
    expect(stopped.stdout).toContain("Stopped the review server.");
    expect(existsSync(serverFile(LAYOUT, root))).toBe(false);
    expect((await run(root, "stop")).stdout).toContain("No review server is running.");
  }, 20_000);

  it("explains a missing review", async () => {
    const root = tempRepo();
    git(root, "checkout", "--quiet", "-b", "feature/y");

    const result = await run(root, "serve", "--no-open");

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('There is no review for the branch "feature/y" yet');
    expect(result.stderr).toContain('run "vr build" first');
  });

  it("explains running outside a repository", async () => {
    const result = await run(tempDir(), "serve", "--no-open");

    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/is not inside a git repository/);
  });

  it("waits for a question, answers it and waits again", async () => {
    const root = repoWithReview();
    await run(root, "serve", "--no-open");
    const info = await readServerInfo(LAYOUT, root);
    const headers = { authorization: `Bearer ${info?.token}` };

    const waiting = run(root, "wait", "--timeout", "10", "--agent", "Test agent");
    await new Promise((done) => setTimeout(done, 300));
    await rawRequest(info?.port ?? 0, {
      method: "POST",
      path: "/api/actions/ask",
      headers,
      body: JSON.stringify({ stepId: "add-repositories", box: "why", text: "Why two classes?" }),
    });

    const question = await waiting;
    expect(question.code).toBe(0);
    expect(question.stdout).toMatch(/^question q-1\n\nThe reviewer asked a question/);
    expect(question.stdout).toContain("Why two classes?");

    const answerFile = join(tempDir(), "answer.md");
    writeFileSync(answerFile, "One per table keeps the queries small.");
    const answered = await run(root, "answer", "q-1", answerFile, "--timeout", "1");
    expect(answered.stdout).toContain("Sent the answer to q-1.");
    expect(answered.stdout.trim().endsWith("idle")).toBe(true);

    const session = await rawRequest(info?.port ?? 0, { path: "/api/state", headers });
    expect(JSON.parse(session.body).chat[0].answer).toBe("One per table keeps the queries small.");
  }, 20_000);

  it("explains vr wait without a running server", async () => {
    const result = await run(tempRepo(), "wait", "--timeout", "1");

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("No review server is running for this worktree.");
  });
});
