import { relative } from "node:path";
import { FileError, readJsonFile } from "../server/files";
import { type Freshness, reviewFreshness } from "../server/freshness";
import { currentBranch, repoRoot } from "../server/git";
import { reviewFile } from "../server/paths";
import { sessionFileFor } from "../server/review-server";
import { callServer, isRunning, readServerInfo } from "../server/state";
import { ReviewSchema } from "../shared/review";
import {
  BOX_TITLES,
  emptySession,
  openPointsText,
  progress,
  SessionSchema,
} from "../shared/session";
import { type ParsedArgs, UsageError } from "./args";
import { CommandError } from "./errors";

/**
 * `vr status`: everything about the branch's review in one place, for the
 * agent that started it or another one taking over (docs/decisions.md #8).
 */

const FRESHNESS: Record<Freshness, string> = {
  current: "yes, it matches the committed code",
  outdated:
    "no, the branch has changed since it was written. Write a new draft and run vr build to update it.",
  unknown: "cannot tell (its commits are not in this repository)",
};

export async function statusCommand(args: ParsedArgs, cwd = process.cwd()): Promise<void> {
  if (args.positional.length > 0) throw new UsageError("vr status takes no arguments.");
  const root = await repoRoot(cwd);
  const branch = await currentBranch(root);
  const path = reviewFile(root, branch);
  const shown = relative(cwd, path) || path;
  const lines: string[] = [];

  let review: ReturnType<typeof ReviewSchema.parse> | undefined;
  try {
    review = await readJsonFile(path, ReviewSchema);
  } catch (error) {
    if (error instanceof FileError) throw new CommandError(error.message);
    throw error;
  }

  if (!review) {
    lines.push(`There is no review for the branch "${branch}" yet (expected ${shown}).`);
  } else {
    const session =
      (await readJsonFile(sessionFileFor(path), SessionSchema).catch(() => undefined)) ??
      emptySession(review.change.fingerprint);
    const done = progress(review, session.steps);
    const author = [review.author.agent, review.author.model].filter(Boolean).join(", ");
    lines.push(
      `Review: ${shown}`,
      `  "${review.title}"`,
      `  ${review.change.branch} → ${review.change.base}, written by ${author} at ${review.createdAt}`,
      `  Current: ${FRESHNESS[await reviewFreshness(root, review)]}`,
      `Progress: ${done.reviewed} of ${done.total} steps reviewed, ${openPointsText(done.openPoints)}${
        done.inProgress > 0 ? `, ${done.inProgress} not finished` : ""
      }`,
      `  Finished: ${session.finishedAt ? `sent to the agent at ${session.finishedAt}` : "not yet"}`,
    );

    const unanswered = session.chat.filter((entry) => entry.answer === undefined);
    lines.push(
      `Chat: ${session.chat.length} ${session.chat.length === 1 ? "question" : "questions"}, ${unanswered.length} without an answer`,
    );
    for (const entry of session.chat.slice(-5)) {
      const step = review.steps.findIndex((s) => s.id === entry.stepId) + 1;
      lines.push(
        `  ${entry.id} · Step ${step} · ${BOX_TITLES[entry.box]}: "${entry.question}"${
          entry.answer === undefined ? " (no answer yet)" : ""
        }`,
      );
    }
  }

  const info = await readServerInfo(root);
  if (info && (await isRunning(info))) {
    const status = await callServer(info, "GET", "/api/status");
    const agent =
      status.status === 200
        ? (JSON.parse(status.body) as { agent: { listening: boolean; name?: string } }).agent
        : { listening: false };
    lines.push(
      `Server: running at http://127.0.0.1:${info.port}/#token=${info.token}`,
      `  Agent: ${agent.listening ? `${agent.name ?? "an agent"} is listening` : "no agent is listening (run vr wait)"}`,
    );
  } else {
    lines.push("Server: not running (start it with vr serve)");
  }

  console.log(lines.join("\n"));
}
