// Runs the built skill command on every installed runtime (Node, Bun, Deno)
// the way an agent would: build, status, serve, the page's API, wait, answer,
// finish, stop. Usage: node scripts/smoke-runtimes.mjs [path to vr.mjs]
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const vr = resolve(process.argv[2] ?? "skills/visual-review/vr.mjs");

const RUNTIMES = [
  { name: "node", command: ["node"] },
  { name: "bun", command: ["bun"] },
  { name: "deno", command: ["deno", "run", "-A"] },
];

function installed(command) {
  return spawnSync(command, ["--version"], { stdio: "ignore" }).status === 0;
}

function git(cwd, ...args) {
  execFileSync("git", args, {
    cwd,
    stdio: "ignore",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Smoke",
      GIT_AUTHOR_EMAIL: "smoke@example.com",
      GIT_COMMITTER_NAME: "Smoke",
      GIT_COMMITTER_EMAIL: "smoke@example.com",
    },
  });
}

function write(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

/** A repo whose branch feature/smoke changes one file, with a draft for it. */
function repoWithDraft() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "vr-smoke-")));
  git(root, "init", "--quiet", "--initial-branch=main");
  write(root, "src/config.ts", "export const port = 3000;\n");
  git(root, "add", ".");
  git(root, "commit", "--quiet", "-m", "Base");
  git(root, "checkout", "--quiet", "-b", "feature/smoke");
  write(root, "src/config.ts", "export const port = Number(process.env.PORT ?? 3000);\n");
  git(root, "add", ".");
  git(root, "commit", "--quiet", "-m", "Read the port from the environment");
  const step = {
    id: "read-port",
    title: "Read the port",
    summary: "Reads the port from the environment.",
    why: "Deployments need their own port.",
    testCoverage: { verdict: "insufficient", text: "No test." },
    labels: ["config"],
    anchors: [{ file: "src/config.ts", lines: { start: 1, end: 1 }, note: "The port." }],
  };
  const draft = {
    schemaVersion: 1,
    author: { agent: "Smoke test" },
    title: "Read the port from the environment",
    summary: "The port comes from PORT.",
    motivation: { text: "Deployments need their own port.", inferred: true },
    labels: [{ id: "config", name: "config" }],
    changes: [{ text: "Reads PORT.", labels: ["config"] }],
    steps: [step],
  };
  write(root, ".visual-review/feature/smoke/draft.json", JSON.stringify(draft));
  return root;
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function smoke(runtime) {
  const root = repoWithDraft();
  const run = (...args) => {
    const result = spawnSync(runtime.command[0], [...runtime.command.slice(1), vr, ...args], {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
    });
    const output = `${result.stdout}${result.stderr}`;
    check(result.status === 0, `"${args.join(" ")}" failed (${result.status}):\n${output}`);
    return result.stdout;
  };
  let served = false;
  try {
    check(run("build").includes("review.json"), "build did not write review.json");
    check(run("status").includes("Read the port"), "status does not show the review");

    const url = run("serve", "--no-open").match(/http:\/\/127\.0\.0\.1:(\d+)\/#token=(\S+)/);
    check(url, "serve printed no URL");
    served = true;
    const [, port, token] = url;
    const api = async (method, path, body) => {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      check(res.ok, `${method} ${path} answered ${res.status}: ${text}`);
      return JSON.parse(text);
    };
    const page = await fetch(`http://127.0.0.1:${port}/`);
    check(page.ok, `the page answered ${page.status}`);
    check(
      (await api("GET", "/api/data")).title === "Read the port from the environment",
      "wrong data",
    );
    check(run("wait", "--timeout", "1").trim() === "idle", "wait did not report idle");

    await api("POST", "/api/actions/ask", { stepId: "read-port", box: "what", text: "Why?" });
    const question = run("wait", "--timeout", "5");
    const id = question.match(/^question (\S+)/)?.[1];
    check(id, `wait did not hand out the question:\n${question}`);
    write(root, "answer.md", "Because.");
    // answer waits for the next event, like wait.
    check(run("answer", id, "answer.md", "--timeout", "1").includes("idle"), "answer did not wait");
    const state = await api("GET", "/api/state");
    check(JSON.stringify(state).includes("Because."), "the answer is not in the state");

    await api("POST", "/api/actions/finish", {});
    check(run("wait", "--timeout", "5").startsWith("review"), "wait did not hand out the review");
    check(run("stop").includes("Stopped"), "stop did not stop the server");
    served = false;
  } finally {
    if (served)
      spawnSync(runtime.command[0], [...runtime.command.slice(1), vr, "stop"], { cwd: root });
    rmSync(root, { recursive: true, force: true });
  }
}

let failed = false;
for (const runtime of RUNTIMES) {
  if (!installed(runtime.command[0])) {
    console.log(`${runtime.name}: not installed, skipped`);
    continue;
  }
  try {
    await smoke(runtime);
    console.log(`${runtime.name}: ok`);
  } catch (error) {
    failed = true;
    console.log(`${runtime.name}: FAILED\n${error instanceof Error ? error.message : error}`);
  }
}
process.exit(failed ? 1 : 0);
