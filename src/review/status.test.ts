import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseArgs } from "../runtime/args";
import { readJsonFile } from "../runtime/files";
import { statusCommand } from "../runtime/status";
import { git, tempRepo } from "../runtime/testing";
import { ReviewSchema } from "../shared/review";
import { sampleReview } from "../ui/fixtures/sample";
import { buildCommand } from "./build";
import { reviewFreshness } from "./freshness";
import { reviewFile } from "./layout";
import { visualReview } from "./skill";

/** A repo whose branch has a built review, to check freshness and vr status. */

let repo: string;
let output: string[];

function write(path: string, content: string) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
}

function commit(message: string) {
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", message);
}

beforeEach(async () => {
  repo = tempRepo();
  write("app.ts", "export const a = 1;\n");
  commit("Base");
  git(repo, "checkout", "--quiet", "-b", "feature/b");
  write("app.ts", "export const a = 2;\n");
  commit("Change a");
  write(
    ".visual-review/feature/b/draft.json",
    JSON.stringify({
      schemaVersion: 1,
      author: { agent: "Test agent", model: "test-model" },
      title: "Change a",
      summary: "Sets a to 2.",
      motivation: { text: "a must be 2.", inferred: true },
      labels: [],
      changes: [{ text: "a becomes 2." }],
      steps: [
        {
          id: "change-a",
          title: "Change a",
          summary: "Sets a to 2.",
          why: "Needed.",
          testCoverage: { verdict: "not-applicable", text: "Nothing to test." },
          anchors: [{ file: "app.ts", note: "The new value." }],
        },
      ],
    }),
  );
  output = [];
  vi.spyOn(console, "log").mockImplementation((line: string) => {
    output.push(line);
  });
  await buildCommand(parseArgs(["build"]), repo);
  output = [];
});

afterEach(() => {
  vi.restoreAllMocks();
});

const review = async () => {
  const parsed = await readJsonFile(reviewFile(repo, "feature/b"), ReviewSchema);
  if (!parsed) throw new Error("no review");
  return parsed;
};

describe("review freshness", () => {
  it("is current until the branch gets a new commit", async () => {
    expect(await reviewFreshness(repo, await review())).toBe("current");

    // Uncommitted work and commits to the review files don't count.
    write("app.ts", "export const a = 3;\n");
    expect(await reviewFreshness(repo, await review())).toBe("current");
    git(repo, "checkout", "--quiet", "app.ts");
    commit("Add the review");
    expect(await reviewFreshness(repo, await review())).toBe("current");

    write("app.ts", "export const a = 4;\n");
    commit("Change a again");
    expect(await reviewFreshness(repo, await review())).toBe("outdated");
  });

  it("cannot tell for a review from another repository", async () => {
    expect(await reviewFreshness(repo, sampleReview())).toBe("unknown");
  });
});

describe("vr status", () => {
  it("summarizes the review, the progress and the server", async () => {
    await statusCommand(visualReview, parseArgs(["status"]), repo);

    const text = output.join("\n");
    expect(text).toContain("Review: .visual-review/feature/b/review.json");
    expect(text).toContain("feature/b → main, written by Test agent, test-model at ");
    expect(text).toContain("Current: yes, it matches the committed code");
    expect(text).toContain("Progress: 0 of 1 steps reviewed, 0 open points, 1 not finished");
    expect(text).toContain("Finished: not yet");
    expect(text).toContain("Chat: 0 questions, 0 without an answer");
    expect(text).toContain("Server: not running (start it with vr serve)");
  });

  it("says when the branch has no review yet", async () => {
    git(repo, "checkout", "--quiet", "-b", "feature/other");

    await statusCommand(visualReview, parseArgs(["status"]), repo);

    expect(output[0]).toContain('There is no review for the branch "feature/other" yet');
  });
});
