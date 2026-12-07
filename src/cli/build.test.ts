import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fingerprintOf } from "../server/change";
import { draftFile, reviewFile } from "../server/paths";
import { git, tempRepo } from "../server/testing";
import { parseArgs } from "./args";
import { buildCommand } from "./build";

/** `vr build` against a small repo: main has config.ts, the branch changes it and adds db.ts. */

let repo: string;
let output: string[];

function write(path: string, content: string) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
}

beforeEach(() => {
  repo = tempRepo();
  write("src/config.ts", "export const port = 3000;\nexport const host = 'localhost';\n");
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "Base");
  git(repo, "checkout", "--quiet", "-b", "feature/db");
  write(
    "src/config.ts",
    "export const port = Number(process.env.PORT ?? 3000);\nexport const host = 'localhost';\n",
  );
  write("src/db.ts", "export const url = process.env.DATABASE_URL;\n");
  // An old review committed on the branch must not become part of the change.
  write(".visual-review/feature/db/review.json", "{}\n");
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "Read config from the environment");

  output = [];
  vi.spyOn(console, "log").mockImplementation((line: string) => {
    output.push(line);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function step(id: string, file: string, lines?: { start: number; end: number }) {
  return {
    id,
    title: `Change ${file}`,
    summary: "Reads a setting from the environment.",
    why: "Settings differ per deployment.",
    testCoverage: { verdict: "insufficient", text: "No test reads the variable." },
    labels: ["config"],
    anchors: [{ file, ...(lines ? { lines } : {}), note: "The changed lines." }],
  };
}

function draft(
  steps = [step("read-port", "src/config.ts", { start: 1, end: 1 }), step("add-db", "src/db.ts")],
) {
  return {
    schemaVersion: 1,
    author: { agent: "Test agent" },
    title: "Read config from the environment",
    summary: "Port and database URL come from the environment.",
    motivation: { text: "Deployments need their own settings.", inferred: true },
    labels: [{ id: "config", name: "config" }],
    changes: [{ text: "Reads settings from the environment.", labels: ["config"] }],
    steps,
  };
}

function writeDraft(value: unknown) {
  write(".visual-review/feature/db/draft.json", JSON.stringify(value));
}

const build = (...argv: string[]) => buildCommand(parseArgs(["build", ...argv]), repo);

describe("vr build", () => {
  it("writes review.json with the facts from git and removes the draft", async () => {
    writeDraft(draft());

    await build();

    const review = JSON.parse(readFileSync(reviewFile(repo, "feature/db"), "utf8"));
    const head = git(repo, "rev-parse", "HEAD").trim();
    const base = git(repo, "rev-parse", "main").trim();
    expect(review.change).toEqual({
      branch: "feature/db",
      base: "main",
      baseCommit: base,
      headCommit: head,
      fingerprint: fingerprintOf(review.diff),
    });
    expect(review.files.map((file: { path: string }) => file.path)).toEqual([
      "src/config.ts",
      "src/db.ts",
    ]);
    expect(review.diff).not.toContain(".visual-review");
    expect(review.steps).toHaveLength(2);
    expect(existsSync(draftFile(repo, "feature/db"))).toBe(false);
    expect(output[0]).toBe("Wrote .visual-review/feature/db/review.json: 2 steps, 2 files.");
  });

  it("lists exactly what to fix when the draft does not match the change", async () => {
    writeDraft(draft([step("read-port", "src/config.ts", { start: 5, end: 9 })]));

    const error = await build().catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe(
      [
        "The draft does not match the change. Fix exactly these problems in .visual-review/feature/db/draft.json and run vr build again:",
        '- step "read-port", anchor 0: lines 5–9 of "src/config.ts" are not part of the diff',
        '- "src/db.ts" changed, but no step points at it and it is not listed as not reviewed',
      ].join("\n"),
    );
    expect(existsSync(draftFile(repo, "feature/db"))).toBe(true);
    expect(existsSync(join(repo, ".visual-review/feature/db/review.json"))).toBe(true);
    expect(readFileSync(reviewFile(repo, "feature/db"), "utf8")).toBe("{}\n");
  });

  it("names the fields of a draft with the wrong shape", async () => {
    const broken = draft();
    (broken.steps[0] as { why?: string }).why = undefined;
    writeDraft(broken);

    await expect(build()).rejects.toThrow(/steps\.0\.why: /);
  });

  it("explains a missing draft and invalid JSON", async () => {
    await expect(build()).rejects.toThrow(
      "There is no draft at .visual-review/feature/db/draft.json. Write the draft there first, then run vr build.",
    );
    write(".visual-review/feature/db/draft.json", "{ nope");
    await expect(build()).rejects.toThrow(/is not valid JSON/);
  });

  it("takes the draft and the base from flags, and notes uncommitted changes", async () => {
    write("elsewhere/my-draft.json", JSON.stringify(draft()));
    write("src/db.ts", "export const url = 'changed but not committed';\n");

    await build("--draft", "elsewhere/my-draft.json", "--base", "main");

    expect(output).toContain(
      "Note: uncommitted changes are not part of the review; only commits are.",
    );
  });
});
