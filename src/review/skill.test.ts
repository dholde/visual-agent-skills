import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readServerInfo } from "../runtime/state";
import { git, rawRequest, tempRepo } from "../runtime/testing";
import { DraftSchema } from "../shared/review";
import { LAYOUT } from "./layout";

/**
 * A smoke test of the skill folder as `npx skills add` installs it: the
 * committed skills/visual-review/vr.mjs and ui/, used the way SKILL.md says.
 * (`npm run check:skill` makes sure the folder matches the sources.)
 */

const skill = resolve("skills/visual-review");

function vr(cwd: string, ...args: string[]) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((done) => {
    execFile(process.execPath, [join(skill, "vr.mjs"), ...args], { cwd }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }),
    );
  });
}

describe("the skill folder", () => {
  it("has SKILL.md with a name and a description", () => {
    const text = readFileSync(join(skill, "SKILL.md"), "utf8");

    expect(text).toMatch(/^---\nname: visual-review\ndescription: .{40,}\n---\n/);
    expect(readFileSync(join(skill, "review-format.md"), "utf8")).toContain("## The shape");
  });

  it("shows an example draft in review-format.md that is valid", () => {
    const text = readFileSync(join(skill, "review-format.md"), "utf8");
    const example = /```json\n([\s\S]*?)\n```/.exec(text)?.[1] ?? "";

    expect(DraftSchema.safeParse(JSON.parse(example)).error?.issues).toBeUndefined();
  });

  it("names only files that ship with the skill", () => {
    const text = readFileSync(join(skill, "SKILL.md"), "utf8");
    for (const file of text.match(/\$skill\/[\w.-]+/g) ?? []) {
      expect(existsSync(join(skill, file.slice("$skill/".length)))).toBe(true);
    }
  });

  it("builds, serves and listens in a fresh repository", async () => {
    const repo = tempRepo();
    const write = (path: string, content: string) => {
      mkdirSync(dirname(join(repo, path)), { recursive: true });
      writeFileSync(join(repo, path), content);
    };
    write("app.ts", "export const a = 1;\n");
    git(repo, "add", ".");
    git(repo, "commit", "--quiet", "-m", "Base");
    git(repo, "checkout", "--quiet", "-b", "feature/a");
    write("app.ts", "export const a = 2;\n");
    git(repo, "commit", "--quiet", "-am", "Change a");
    write(
      ".visual-review/feature/a/draft.json",
      JSON.stringify({
        schemaVersion: 1,
        author: { agent: "Smoke test" },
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
            testCoverage: { verdict: "not-applicable", text: "A constant." },
            anchors: [{ file: "app.ts", lines: { start: 1, end: 1 }, note: "The new value." }],
          },
        ],
      }),
    );

    const built = await vr(repo, "build");
    expect(built.stdout).toContain("Wrote .visual-review/feature/a/review.json: 1 steps, 1 files.");

    const served = await vr(repo, "serve", "--no-open");
    expect(served.code).toBe(0);
    try {
      const info = await readServerInfo(LAYOUT, repo);
      const port = info?.port ?? 0;
      const page = await rawRequest(port, { path: "/" });
      expect(page.status).toBe(200);
      expect(page.body).toContain('<div id="root">');
      const review = await rawRequest(port, {
        path: "/api/data",
        headers: { authorization: `Bearer ${info?.token}` },
      });
      expect(JSON.parse(review.body).title).toBe("Change a");

      expect((await vr(repo, "wait", "--timeout", "1")).stdout.trim()).toBe("idle");
      expect((await vr(repo, "status")).stdout).toContain("Current: yes");
    } finally {
      await vr(repo, "stop");
    }
  }, 20_000);
});
