import { createHash } from "node:crypto";
import { runGit } from "../runtime/git";

/**
 * The change a review is about: everything the branch adds on top of its
 * base, without the review files themselves (docs/decisions.md #13, #34).
 */

export interface Change {
  /** `git diff` text of base...HEAD, without `.visual-review/`. */
  diff: string;
  /** `sha256:` + the SHA-256 of the diff text. */
  fingerprint: string;
  /** The commit the branch forked from (where the diff starts). */
  baseCommit: string;
  headCommit: string;
}

export function diffArgs(base: string): string[] {
  return [
    "-c",
    "core.quotePath=false",
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "-M",
    `${base}...HEAD`,
    "--",
    ".",
    ":(exclude).visual-review",
  ];
}

export function fingerprintOf(diff: string): string {
  return `sha256:${createHash("sha256").update(diff).digest("hex")}`;
}

export async function readChange(root: string, base: string): Promise<Change> {
  const [diff, baseCommit, headCommit] = await Promise.all([
    runGit(diffArgs(base), root),
    runGit(["merge-base", base, "HEAD"], root).then((out) => out.trim()),
    runGit(["rev-parse", "HEAD"], root).then((out) => out.trim()),
  ]);
  return { diff, fingerprint: fingerprintOf(diff), baseCommit, headCommit };
}

/** True when the worktree has changes that are not committed (outside `.visual-review/`). */
export async function hasUncommittedChanges(root: string): Promise<boolean> {
  const status = await runGit(
    ["status", "--porcelain", "--", ".", ":(exclude).visual-review"],
    root,
  );
  return status.trim() !== "";
}
