import { join, relative } from "node:path";
import { z } from "zod";
import { action, defineSkill } from "../runtime/skill";
import { type Review, ReviewSchema } from "../shared/review";
import {
  BoxIdSchema,
  BoxReviewSchema,
  changeRisksHandled,
  emptySession,
  openPointsText,
  PositionSchema,
  partLabel,
  progress,
  QuestionSchema,
  reviewSummary,
  type Session,
  SessionSchema,
  withBoxReview,
} from "../shared/session";
import { buildCommand } from "./build";
import { type Freshness, FreshnessCache, reviewFreshness } from "./freshness";
import { LAYOUT, REVIEW_FILE, SESSION_FILE } from "./layout";
import { questionPrompt } from "./prompt";

/**
 * The visual review as a skill of the generic runtime (docs/decisions.md,
 * "Runtime and SDK"): the review is the data, the reviewer's session is the
 * state, and the page's actions are approving or commenting a part, moving to
 * a step, asking the agent and finishing the review.
 */

const HELP = `Usage: vr <command> [options]

Commands:
  build [--draft <file>] [--base <branch>]
      Check the draft (.visual-review/<branch>/draft.json) against the change
      from the base branch to HEAD, add the facts from git and write
      .visual-review/<branch>/review.json. Prints what to fix if the draft
      does not fit.
  serve [--data <file>] [--no-open]
      Start the review server in the background for the checked-out branch
      (.visual-review/<branch>/review.json) and open the review in the browser.
      Replaces a review server that is already running for this worktree.
  serve --foreground [--data <file>] [--root <dir>] [--port <n>]
      Run the review server in this terminal until it is stopped.
  status
      Show the branch's review: whether it is current, the reviewer's
      progress, the chat and whether the server and an agent are running.
  stop
      Stop the review server of this worktree.
  wait [--timeout <seconds>] [--agent <name>]
      Wait for the reviewer: prints "question <id>" with a prompt to answer,
      "review" with the finished review, "replaced" if another vr wait took
      over, or "idle" after --timeout seconds without anything.
  answer <id> <file> [--timeout <seconds>] [--agent <name>]
      Send the answer in <file> to question <id>, then wait like vr wait.
  help
      Show this text.
`;

const FRESHNESS: Record<Freshness, string> = {
  current: "yes, it matches the committed code",
  outdated:
    "no, the branch has changed since it was written. Write a new draft and run vr build to update it.",
  unknown: "cannot tell (its commits are not in this repository)",
};

/** One freshness cache per worktree, kept while the server runs. */
const freshnessCaches = new Map<string, FreshnessCache>();

function freshnessCache(root: string): FreshnessCache {
  let cache = freshnessCaches.get(root);
  if (!cache) {
    cache = new FreshnessCache(root);
    freshnessCaches.set(root, cache);
  }
  return cache;
}

const SetBoxSchema = BoxReviewSchema.extend({ stepId: z.string().min(1), box: BoxIdSchema });

export const visualReview = defineSkill<Review, Session>({
  ...LAYOUT,
  serverName: "review server",
  help: HELP,

  data: {
    file: REVIEW_FILE,
    schema: ReviewSchema,
    missing: (context, path) =>
      `There is no review for the branch "${context.branch}" yet (expected ${path}). Write a draft and run "vr build" first.`,
  },

  state: {
    file: SESSION_FILE,
    schema: SessionSchema,
    empty: (review) => emptySession(review.change.fingerprint),
    // Notes belong to step ids, which stay when a review is regenerated (#14).
    open: (saved, review) => ({ ...saved, reviewFingerprint: review.change.fingerprint }),
  },

  actions: {
    // A change after finishing reopens the review.
    "set-box": action({
      schema: SetBoxSchema,
      run: (session: Session, { stepId, box, checked, comment }) => ({
        state: {
          ...session,
          steps: withBoxReview(session.steps, stepId, box, { checked, comment }),
          finishedAt: undefined,
        },
      }),
    }),
    "set-risks": action({
      schema: BoxReviewSchema,
      run: (session: Session, risks) => ({
        state: { ...session, risks, finishedAt: undefined },
      }),
    }),
    "set-position": action({
      schema: PositionSchema,
      run: (session: Session, position) => ({ state: { ...session, position } }),
    }),
    ask: action({
      schema: QuestionSchema,
      run: (session: Session, question) => {
        const id = `q-${session.chat.length + 1}`;
        const entry = {
          id,
          ...("stepId" in question ? { stepId: question.stepId } : {}),
          box: question.box,
          question: question.text,
          askedAt: new Date().toISOString(),
        };
        return {
          state: { ...session, chat: [...session.chat, entry] },
          agent: { kind: "question", id, needsAnswer: true },
        };
      },
    }),
    finish: action({
      schema: z.object({}),
      run: (session: Session) => ({
        state: { ...session, finishedAt: new Date().toISOString() },
        agent: { kind: "review" },
      }),
    }),
  },

  agent: {
    text: (event, review, session) => {
      if (event.kind === "review") return reviewSummary(review, session);
      const entry = session.chat.find((other) => other.id === event.id);
      return entry ? questionPrompt(review, session.chat, entry) : undefined;
    },
    answer: (session, id, text) => {
      if (!session.chat.some((entry) => entry.id === id)) return undefined;
      const answeredAt = new Date().toISOString();
      return {
        ...session,
        chat: session.chat.map((entry) =>
          entry.id === id ? { ...entry, answer: text, answeredAt } : entry,
        ),
      };
    },
    // Questions nobody answered before the server stopped are still open.
    pending: (session) =>
      session.chat
        .filter((entry) => entry.answer === undefined)
        .map((entry) => ({ kind: "question", id: entry.id, needsAnswer: true })),
  },

  status: {
    api: async ({ context, data, state }) => ({
      freshness: await freshnessCache(context.root).get(data),
      finishedAt: state.finishedAt,
    }),

    serveNotes: async (context, review) =>
      (await reviewFreshness(context.root, review)) === "outdated"
        ? [
            "Note: the branch has changed since this review was written. Write a new draft and run vr build to update it.",
          ]
        : [],

    lines: async (context, review, session, cwd) => {
      const path = join(context.dir, REVIEW_FILE);
      const shown = relative(cwd, path) || path;
      if (!review || !session) {
        return [`There is no review for the branch "${context.branch}" yet (expected ${shown}).`];
      }
      const done = progress(review, session.steps, session.risks);
      const author = [review.author.agent, review.author.model].filter(Boolean).join(", ");
      const unfinished = [
        done.inProgress > 0 ? `${done.inProgress} not finished` : "",
        changeRisksHandled(review, session.risks) ? "" : "risks of the whole change not finished",
      ].filter(Boolean);
      const lines = [
        `Review: ${shown}`,
        `  "${review.title}"`,
        `  ${review.change.branch} → ${review.change.base}, written by ${author} at ${review.createdAt}`,
        `  Current: ${FRESHNESS[await reviewFreshness(context.root, review)]}`,
        `Progress: ${done.reviewed} of ${done.total} steps reviewed, ${openPointsText(done.openPoints)}${
          unfinished.length > 0 ? `, ${unfinished.join(", ")}` : ""
        }`,
        `  Finished: ${session.finishedAt ? `sent to the agent at ${session.finishedAt}` : "not yet"}`,
      ];
      const unanswered = session.chat.filter((entry) => entry.answer === undefined);
      lines.push(
        `Chat: ${session.chat.length} ${session.chat.length === 1 ? "question" : "questions"}, ${unanswered.length} without an answer`,
      );
      for (const entry of session.chat.slice(-5)) {
        lines.push(
          `  ${entry.id} · ${partLabel(review, entry.stepId, entry.box)}: "${entry.question}"${
            entry.answer === undefined ? " (no answer yet)" : ""
          }`,
        );
      }
      return lines;
    },
  },

  commands: {
    build: { run: (args, cwd) => buildCommand(args, cwd) },
  },
});
