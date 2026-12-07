/**
 * Reads the text of `git diff` and cuts out the lines a tour step points at.
 *
 * Shared by the UI and, later, the local server and the `vr build` check.
 * Expected input: `git diff --no-ext-diff --no-color -M <base>...HEAD`
 * (best with `-c core.quotePath=false`, so paths are not quoted).
 */

export type FileStatus = "added" | "modified" | "deleted" | "renamed" | "binary";

export interface DiffLine {
  kind: "add" | "del" | "context";
  /** Line number in the old file (not set for added lines). */
  oldNo?: number;
  /** Line number in the new file (not set for removed lines). */
  newNo?: number;
  text: string;
  /** The line has no newline at the end of the file. */
  noNewline?: boolean;
}

export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  /** The enclosing function or class that git prints after `@@ … @@`. */
  section?: string;
  lines: DiffLine[];
}

export interface DiffFile {
  /** Path before the change; null for added files. */
  oldPath: string | null;
  /** Path after the change; null for deleted files. */
  newPath: string | null;
  /** The path to show and to point at: the new path, or the old one for deleted files. */
  path: string;
  status: FileStatus;
  additions: number;
  deletions: number;
  hunks: Hunk[];
}

/** A row to render: a hunk header, a code line, or a gap between two parts. */
export type DiffRow =
  | { type: "hunk"; hunk: Hunk }
  | { type: "line"; line: DiffLine }
  | { type: "gap" };

/** What a step points at. Line numbers are 1-based lines of the new file. */
export interface AnchorTarget {
  file: string;
  lines?: { start: number; end: number } | undefined;
}

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;

interface FileDraft {
  headerPaths: { old: string; new: string } | null;
  oldPath?: string | null;
  newPath?: string | null;
  added: boolean;
  deleted: boolean;
  renamed: boolean;
  binary: boolean;
  hunks: Hunk[];
}

export function parseDiff(text: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: FileDraft | null = null;
  let hunk: Hunk | null = null;
  let oldNo = 0;
  let newNo = 0;
  let oldLeft = 0;
  let newLeft = 0;

  const finish = () => {
    if (file) files.push(toDiffFile(file));
  };

  for (const line of text.split("\n")) {
    if (hunk && (oldLeft > 0 || newLeft > 0)) {
      const marker = line[0];
      const content = line.slice(1);
      if (marker === "+") {
        hunk.lines.push({ kind: "add", newNo: newNo++, text: content });
        newLeft--;
        continue;
      }
      if (marker === "-") {
        hunk.lines.push({ kind: "del", oldNo: oldNo++, text: content });
        oldLeft--;
        continue;
      }
      if (marker === " " || line === "") {
        hunk.lines.push({ kind: "context", oldNo: oldNo++, newNo: newNo++, text: content });
        oldLeft--;
        newLeft--;
        continue;
      }
    }

    if (line.startsWith("\\")) {
      const last = hunk?.lines.at(-1);
      if (last) last.noNewline = true;
      continue;
    }

    if (line.startsWith("diff --git ")) {
      finish();
      file = {
        headerPaths: parseHeaderPaths(line.slice("diff --git ".length)),
        added: false,
        deleted: false,
        renamed: false,
        binary: false,
        hunks: [],
      };
      hunk = null;
      continue;
    }
    if (!file) continue;

    const match = HUNK_HEADER.exec(line);
    if (match) {
      const [, oldStart, oldLines, newStart, newLines, section] = match;
      hunk = {
        oldStart: Number(oldStart),
        oldLines: oldLines === undefined ? 1 : Number(oldLines),
        newStart: Number(newStart),
        newLines: newLines === undefined ? 1 : Number(newLines),
        lines: [],
        ...(section ? { section } : {}),
      };
      oldNo = hunk.oldStart;
      newNo = hunk.newStart;
      oldLeft = hunk.oldLines;
      newLeft = hunk.newLines;
      file.hunks.push(hunk);
      continue;
    }

    if (line.startsWith("new file mode")) file.added = true;
    else if (line.startsWith("deleted file mode")) file.deleted = true;
    else if (line.startsWith("rename from ")) {
      file.renamed = true;
      file.oldPath = unquote(line.slice("rename from ".length));
    } else if (line.startsWith("rename to ")) {
      file.renamed = true;
      file.newPath = unquote(line.slice("rename to ".length));
    } else if (line.startsWith("Binary files ") || line === "GIT binary patch") {
      file.binary = true;
    } else if (line.startsWith("--- ")) {
      file.oldPath = stripPrefix(line.slice(4), "a/");
    } else if (line.startsWith("+++ ")) {
      file.newPath = stripPrefix(line.slice(4), "b/");
    }
  }

  finish();
  return files;
}

function toDiffFile(draft: FileDraft): DiffFile {
  const header = draft.headerPaths;
  const oldPath = draft.added ? null : (draft.oldPath ?? header?.old ?? null);
  const newPath = draft.deleted ? null : (draft.newPath ?? header?.new ?? null);
  const status: FileStatus = draft.binary
    ? "binary"
    : draft.added
      ? "added"
      : draft.deleted
        ? "deleted"
        : draft.renamed
          ? "renamed"
          : "modified";

  let additions = 0;
  let deletions = 0;
  for (const hunk of draft.hunks) {
    for (const line of hunk.lines) {
      if (line.kind === "add") additions++;
      if (line.kind === "del") deletions++;
    }
  }

  return {
    oldPath,
    newPath,
    path: newPath ?? oldPath ?? "",
    status,
    additions,
    deletions,
    hunks: draft.hunks,
  };
}

/** `a/x b/x` from the `diff --git` line; used when there are no `---`/`+++` lines. */
function parseHeaderPaths(rest: string): { old: string; new: string } | null {
  // Same path on both sides (the usual case): "a/<p> b/<p>", so the length is 2·len(p) + 5.
  const length = (rest.length - 5) / 2;
  if (Number.isInteger(length) && rest.startsWith("a/")) {
    const path = rest.slice(2, 2 + length);
    if (rest.slice(2 + length) === ` b/${path}`) return { old: path, new: path };
  }
  const match = /^"?a\/(.+?)"? "?b\/(.+?)"?$/.exec(rest);
  return match?.[1] && match[2] ? { old: match[1], new: match[2] } : null;
}

function stripPrefix(raw: string, prefix: string): string | null {
  const path = unquote(raw.replace(/\t.*$/, ""));
  if (path === "/dev/null") return null;
  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

function unquote(path: string): string {
  return path.startsWith('"') && path.endsWith('"') ? path.slice(1, -1) : path;
}

/** Finds a file by its path, before or after the change. */
export function findFile(files: readonly DiffFile[], path: string): DiffFile | undefined {
  return files.find((file) => file.path === path || file.oldPath === path);
}

/**
 * All rows of a file: each hunk's lines, with a hunk header wherever unchanged
 * lines above it are hidden (so not before a hunk that starts at line 1).
 */
export function fileRows(file: DiffFile): DiffRow[] {
  return file.hunks.flatMap((hunk): DiffRow[] => {
    const lines = hunk.lines.map((line): DiffRow => ({ type: "line", line }));
    const hidesLinesAbove = hunk.oldStart > 1 || hunk.newStart > 1;
    return hidesLinesAbove ? [{ type: "hunk", hunk }, ...lines] : lines;
  });
}

/**
 * The rows an anchor points at. Without a line range, that is the whole file.
 *
 * With a range, a line is shown when its new line number is in the range. A
 * removed line has no new number; it sits just before the next kept line and
 * is shown when that spot touches the range, so removals at the edges count.
 * A gap row marks where the range spans two hunks.
 */
export function sliceAnchor(file: DiffFile, anchor: AnchorTarget): DiffRow[] {
  const range = anchor.lines;
  if (!range) return fileRows(file);

  const rows: DiffRow[] = [];
  for (const hunk of file.hunks) {
    const picked: DiffLine[] = [];
    hunk.lines.forEach((line, index) => {
      const position = line.newNo ?? nextNewNo(hunk, index);
      const inRange =
        line.kind === "del"
          ? position >= range.start && position <= range.end + 1
          : position >= range.start && position <= range.end;
      if (inRange) picked.push(line);
    });
    if (picked.length === 0) continue;
    if (rows.length > 0) rows.push({ type: "gap" });
    for (const line of picked) rows.push({ type: "line", line });
  }
  return rows;
}

/** New line number of the next line that exists in the new file. */
function nextNewNo(hunk: Hunk, index: number): number {
  for (let i = index + 1; i < hunk.lines.length; i++) {
    const newNo = hunk.lines[i]?.newNo;
    if (newNo !== undefined) return newNo;
  }
  return hunk.newStart + hunk.newLines;
}

export interface AnchorProblem {
  stepId: string;
  anchorIndex: number;
  message: string;
}

/**
 * Checks that every anchor points at something the diff shows. The UI shows
 * the problems as notices; `vr build` will reject a review that has any.
 */
export function checkAnchors(
  steps: readonly { id: string; anchors: readonly AnchorTarget[] }[],
  files: readonly DiffFile[],
): AnchorProblem[] {
  const problems: AnchorProblem[] = [];
  for (const step of steps) {
    step.anchors.forEach((anchor, anchorIndex) => {
      const problem = anchorProblem(anchor, files);
      if (problem) problems.push({ stepId: step.id, anchorIndex, message: problem });
    });
  }
  return problems;
}

/** Why an anchor can't be shown, or undefined when it can. */
export function anchorProblem(
  anchor: AnchorTarget,
  files: readonly DiffFile[],
): string | undefined {
  const file = findFile(files, anchor.file);
  if (!file) return `"${anchor.file}" is not part of the diff`;
  if (!anchor.lines) return undefined;
  if (file.status === "binary") return `"${anchor.file}" is binary, so it has no lines`;
  if (file.status === "deleted") return `"${anchor.file}" is deleted, so it has no new lines`;
  if (sliceAnchor(file, anchor).length === 0) {
    const { start, end } = anchor.lines;
    return `lines ${start}–${end} of "${anchor.file}" are not part of the diff`;
  }
  return undefined;
}
