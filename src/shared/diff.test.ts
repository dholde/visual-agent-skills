import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  anchorProblem,
  checkAnchors,
  type DiffFile,
  type DiffRow,
  parseDiff,
  sliceAnchor,
} from "./diff";

const sample = readFileSync(new URL("../ui/fixtures/sample.diff", import.meta.url), "utf8");
const files = parseDiff(sample);

function file(path: string): DiffFile {
  const found = files.find((f) => f.path === path);
  if (!found) throw new Error(`missing ${path}`);
  return found;
}

/** Rows as short strings, e.g. "+3", "-2", " 4", "gap". */
function describeRows(rows: DiffRow[]): string[] {
  return rows.map((row) => {
    if (row.type === "gap") return "gap";
    if (row.type === "hunk") return "hunk";
    const { kind, oldNo, newNo } = row.line;
    return kind === "add" ? `+${newNo}` : kind === "del" ? `-${oldNo}` : ` ${newNo}`;
  });
}

describe("parseDiff", () => {
  it("reads every file of the sample with its status and counts", () => {
    expect(files.map((f) => [f.path, f.status, f.additions, f.deletions])).toEqual([
      [".env.example", "added", 8, 0],
      ["AGENTS.md", "modified", 4, 1],
      ["src/config.ts", "added", 31, 0],
      ["src/db.ts", "added", 13, 0],
      ["src/defaults.ts", "deleted", 0, 2],
      ["src/repositories.ts", "added", 126, 0],
      ["src/routes.ts", "modified", 54, 55],
      ["src/server.ts", "modified", 8, 5],
      ["test/config.test.ts", "added", 52, 0],
    ]);
  });

  it("sets paths to null on the missing side", () => {
    expect(file(".env.example").oldPath).toBeNull();
    expect(file("src/defaults.ts").newPath).toBeNull();
    expect(file("src/defaults.ts").oldPath).toBe("src/defaults.ts");
  });

  it("numbers lines and keeps the section name of a hunk", () => {
    const [first, second] = file("src/server.ts").hunks;
    expect(first?.lines[0]).toEqual({
      kind: "context",
      oldNo: 1,
      newNo: 1,
      text: 'import { createServer } from "node:http";',
    });
    expect(second?.section).toBe("function handleShutdown(signal: string): void {");
    expect(second?.newStart).toBe(15);
    expect(second?.lines.at(-1)).toMatchObject({ kind: "add", newNo: 25, text: "await start();" });
  });

  it("reads an empty context line that lost its leading space", () => {
    const diff = [
      "diff --git a/x b/x",
      "--- a/x",
      "+++ b/x",
      "@@ -1,3 +1,3 @@",
      " a",
      "",
      "-b",
      "+c",
    ].join("\n");
    expect(parseDiff(diff)[0]?.hunks[0]?.lines.map((l) => l.kind)).toEqual([
      "context",
      "context",
      "del",
      "add",
    ]);
  });

  it("marks lines without a newline at the end of the file", () => {
    const diff = [
      "diff --git a/x.txt b/x.txt",
      "--- a/x.txt",
      "+++ b/x.txt",
      "@@ -1 +1 @@",
      "-old",
      "\\ No newline at end of file",
      "+new",
      "\\ No newline at end of file",
    ].join("\n");
    const lines = parseDiff(diff)[0]?.hunks[0]?.lines;
    expect(lines).toEqual([
      { kind: "del", oldNo: 1, text: "old", noNewline: true },
      { kind: "add", newNo: 1, text: "new", noNewline: true },
    ]);
  });

  it("reads renames and binary files", () => {
    const diff = [
      "diff --git a/old name.ts b/new name.ts",
      "similarity index 90%",
      "rename from old name.ts",
      "rename to new name.ts",
      "--- a/old name.ts",
      "+++ b/new name.ts",
      "@@ -1 +1 @@",
      "-a",
      "+b",
      "diff --git a/logo.png b/logo.png",
      "new file mode 100644",
      "index 0000000..1111111",
      "Binary files /dev/null and b/logo.png differ",
      "diff --git a/moved.ts b/folder/moved.ts",
      "similarity index 100%",
      "rename from moved.ts",
      "rename to folder/moved.ts",
    ].join("\n");
    const [renamed, binary, moved] = parseDiff(diff);
    expect(renamed).toMatchObject({
      status: "renamed",
      oldPath: "old name.ts",
      newPath: "new name.ts",
      additions: 1,
      deletions: 1,
    });
    expect(binary).toMatchObject({ status: "binary", path: "logo.png", hunks: [] });
    expect(moved).toMatchObject({
      status: "renamed",
      oldPath: "moved.ts",
      path: "folder/moved.ts",
    });
  });

  it("returns nothing for empty input", () => {
    expect(parseDiff("")).toEqual([]);
  });
});

describe("sliceAnchor", () => {
  const server = file("src/server.ts");

  it("returns the whole file when there is no line range", () => {
    const rows = sliceAnchor(server, { file: "src/server.ts" });
    expect(rows).toHaveLength(7 + 1 + 15);
    // Only the second hunk hides lines above it, so only it gets a header.
    expect(rows.filter((row) => row.type === "hunk")).toHaveLength(1);
    expect(rows[7]).toMatchObject({ type: "hunk", hunk: { newStart: 15 } });
  });

  it("cuts lines from one hunk and keeps removals inside the range", () => {
    expect(
      describeRows(sliceAnchor(server, { file: "src/server.ts", lines: { start: 2, end: 3 } })),
    ).toEqual(["-2", "+2", "+3"]);
  });

  it("keeps removals right after the range", () => {
    expect(
      describeRows(sliceAnchor(server, { file: "src/server.ts", lines: { start: 24, end: 24 } })),
    ).toEqual([" 24", "-22"]);
  });

  it("puts a gap between two hunks", () => {
    const rows = describeRows(
      sliceAnchor(server, { file: "src/server.ts", lines: { start: 3, end: 16 } }),
    );
    expect(rows).toEqual(["+3", " 4", " 5", " 6", "gap", " 15", " 16"]);
  });

  it("returns nothing when the range has no lines in the diff", () => {
    expect(sliceAnchor(server, { file: "src/server.ts", lines: { start: 9, end: 12 } })).toEqual(
      [],
    );
  });
});

describe("checkAnchors", () => {
  it("accepts anchors that point at the diff", () => {
    expect(
      checkAnchors(
        [
          { id: "a", anchors: [{ file: "src/server.ts", lines: { start: 18, end: 22 } }] },
          { id: "b", anchors: [{ file: "src/defaults.ts" }] },
        ],
        files,
      ),
    ).toEqual([]);
  });

  it("reports unknown files, deleted files with lines and ranges outside the diff", () => {
    expect(
      checkAnchors(
        [
          {
            id: "a",
            anchors: [
              { file: "src/missing.ts" },
              { file: "src/defaults.ts", lines: { start: 1, end: 2 } },
              { file: "src/server.ts", lines: { start: 9, end: 12 } },
            ],
          },
        ],
        files,
      ),
    ).toEqual([
      { stepId: "a", anchorIndex: 0, message: '"src/missing.ts" is not part of the diff' },
      {
        stepId: "a",
        anchorIndex: 1,
        message: '"src/defaults.ts" is deleted, so it has no new lines',
      },
      {
        stepId: "a",
        anchorIndex: 2,
        message: 'lines 9–12 of "src/server.ts" are not part of the diff',
      },
    ]);
  });

  it("finds a file by its old path", () => {
    expect(anchorProblem({ file: "src/defaults.ts" }, files)).toBeUndefined();
  });
});
