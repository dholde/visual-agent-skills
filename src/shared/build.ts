import { checkAnchors, type DiffFile, parseDiff } from "./diff";
import type { ChangeFacts, Draft, FileEntry, Review } from "./review";

/**
 * The pure part of `vr build`: check a draft against the diff, then combine
 * both with the facts from git into a review. Running git, hashing and file
 * access stay with the caller.
 */

/** True when `path` names this file (its new path, or its old path for renames and deletions). */
function names(file: DiffFile, path: string): boolean {
  return file.path === path || file.oldPath === path || file.newPath === path;
}

/**
 * Problems that make a draft unusable for this diff, as messages the agent
 * can act on: anchors that miss the diff, changed files that no step covers,
 * and wrong entries in the not-reviewed list. Empty means the draft is good.
 */
export function checkDraft(draft: Draft, files: readonly DiffFile[]): string[] {
  const problems = checkAnchors(draft.steps, files).map(
    (problem) => `step "${problem.stepId}", anchor ${problem.anchorIndex}: ${problem.message}`,
  );

  for (const entry of draft.notReviewed) {
    if (!files.some((file) => names(file, entry.file))) {
      problems.push(`"${entry.file}" is listed as not reviewed, but it is not part of the diff`);
    }
    for (const step of draft.steps) {
      if (step.anchors.some((anchor) => anchor.file === entry.file)) {
        problems.push(
          `"${entry.file}" is listed as not reviewed, but step "${step.id}" points at it`,
        );
      }
    }
  }

  for (const file of files) {
    const anchored = draft.steps.some((step) =>
      step.anchors.some((anchor) => names(file, anchor.file)),
    );
    const skipped = draft.notReviewed.some((entry) => names(file, entry.file));
    if (!anchored && !skipped) {
      problems.push(
        `"${file.path}" changed, but no step points at it and it is not listed as not reviewed`,
      );
    }
  }

  return problems;
}

/** Splits `git diff` text into one piece per file, each starting with `diff --git`. */
export function splitDiff(text: string): string[] {
  const starts = [...text.matchAll(/^diff --git /gm)].map((match) => match.index);
  return starts.map((start, index) => text.slice(start, starts[index + 1] ?? text.length));
}

/**
 * Combines a checked draft, the full diff and the facts from git into the
 * review the UI reads. Files in the not-reviewed list keep their counts but
 * their content is left out of the stored diff.
 */
export function assembleReview(
  draft: Draft,
  diffText: string,
  change: ChangeFacts,
  createdAt: string,
): Review {
  const skipped = (file: DiffFile) => draft.notReviewed.some((entry) => names(file, entry.file));

  const files: FileEntry[] = parseDiff(diffText).map((file) => ({
    path: file.path,
    ...(file.status === "renamed" && file.oldPath ? { oldPath: file.oldPath } : {}),
    status: file.status,
    additions: file.additions,
    deletions: file.deletions,
    ...(skipped(file) ? { notReviewed: true } : {}),
  }));

  const diff = splitDiff(diffText)
    .filter((piece) => {
      const [file] = parseDiff(piece);
      return file !== undefined && !skipped(file);
    })
    .join("");

  return { ...draft, change, createdAt, files, diff };
}
