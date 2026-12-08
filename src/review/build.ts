import { readFile, rm } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { type ParsedArgs, stringFlag, UsageError } from "../runtime/args";
import { CommandError } from "../runtime/errors";
import { formatIssues, writeJsonAtomic } from "../runtime/files";
import { currentBranch, defaultBase, repoRoot } from "../runtime/git";
import { ensureLocalIgnore } from "../runtime/state";
import { assembleReview, checkDraft } from "../shared/build";
import { parseDiff } from "../shared/diff";
import { DraftSchema, ReviewSchema } from "../shared/review";
import { hasUncommittedChanges, readChange } from "./change";
import { draftFile, LAYOUT, reviewFile } from "./layout";

/**
 * `vr build`: turns the agent's draft into review.json. It reads the change
 * from git, checks the draft against it, adds the facts and writes the review
 * (docs/decisions.md #22–24).
 */
export async function buildCommand(args: ParsedArgs, cwd = process.cwd()): Promise<void> {
  if (args.positional.length > 0) throw new UsageError("vr build takes no arguments.");
  const root = await repoRoot(cwd);
  const branch = await currentBranch(root);
  const base = stringFlag(args, "base") ?? (await defaultBase(root));
  const draftFlag = stringFlag(args, "draft");
  const draftPath = draftFlag ? resolve(cwd, draftFlag) : draftFile(root, branch);
  const shown = (path: string) => relative(cwd, path) || path;

  let text: string;
  try {
    text = await readFile(draftPath, "utf8");
  } catch {
    throw new CommandError(
      `There is no draft at ${shown(draftPath)}. Write the draft there first, then run vr build.`,
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new CommandError(
      `${shown(draftPath)} is not valid JSON (${(error as Error).message}). Fix it and run vr build again.`,
    );
  }
  const parsed = DraftSchema.safeParse(json);
  if (!parsed.success) {
    throw new CommandError(
      `The draft does not have the expected shape. Fix exactly these problems in ${shown(draftPath)} and run vr build again:\n${formatIssues(parsed.error)}`,
    );
  }
  const draft = parsed.data;

  const change = await readChange(root, base);
  if (change.diff.trim() === "") {
    throw new CommandError(`There are no committed changes between ${base} and HEAD to review.`);
  }
  const problems = checkDraft(draft, parseDiff(change.diff));
  if (problems.length > 0) {
    throw new CommandError(
      `The draft does not match the change. Fix exactly these problems in ${shown(draftPath)} and run vr build again:\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
  }

  const review = ReviewSchema.parse(
    assembleReview(
      draft,
      change.diff,
      {
        branch,
        base,
        baseCommit: change.baseCommit,
        headCommit: change.headCommit,
        fingerprint: change.fingerprint,
      },
      new Date().toISOString(),
    ),
  );
  const target = reviewFile(root, branch);
  await ensureLocalIgnore(LAYOUT, root);
  await writeJsonAtomic(target, review);
  await rm(draftPath, { force: true });

  const skipped = review.files.filter((file) => file.notReviewed).length;
  console.log(
    `Wrote ${shown(target)}: ${review.steps.length} steps, ${review.files.length} files${
      skipped > 0 ? ` (${skipped} not reviewed)` : ""
    }.`,
  );
  if (await hasUncommittedChanges(root)) {
    console.log("Note: uncommitted changes are not part of the review; only commits are.");
  }
}
