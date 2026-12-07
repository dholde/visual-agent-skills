import { z } from "zod";
import type { Review } from "./review";

/**
 * The reviewer's work on a review: `.visual-review/<branch>/session.json`,
 * local only and written by the server alone (docs/decisions.md #7, #12).
 *
 * Each part of a step gets an approval and a comment:
 * - approved ("Looks good", or "Acknowledged" for risks), with or without a note
 * - not approved, with a comment: an open point (objection, question, change request)
 * - neither: not reviewed yet
 */

export const BOX_IDS = ["what", "why", "risks", "tests"] as const;

export const BoxIdSchema = z.enum(BOX_IDS);

export type BoxId = z.infer<typeof BoxIdSchema>;

export const BoxReviewSchema = z.object({
  checked: z.boolean(),
  comment: z.string().max(20_000),
});

export type BoxReview = z.infer<typeof BoxReviewSchema>;

/** Box reviews by step id, then by box. Step ids are the review's stable ids (#14). */
export const StepReviewsSchema = z.record(
  z.string(),
  z.partialRecord(BoxIdSchema, BoxReviewSchema),
);

export type StepReviews = Readonly<Record<string, Partial<Record<BoxId, BoxReview>>>>;

export const PositionSchema = z.object({ stepId: z.string().min(1) });

/** A question the reviewer asked the agent about one part of a step, and its answer. */
export const ChatEntrySchema = z.object({
  id: z.string().min(1),
  stepId: z.string().min(1),
  box: BoxIdSchema,
  question: z.string().min(1),
  askedAt: z.string(),
  answer: z.string().optional(),
  answeredAt: z.string().optional(),
});

export type ChatEntry = z.infer<typeof ChatEntrySchema>;

/** What the page sends to ask a question. */
export const QuestionSchema = z.object({
  stepId: z.string().min(1),
  box: BoxIdSchema,
  text: z.string().trim().min(1, "The question is empty.").max(20_000),
});

export const SessionSchema = z.object({
  schemaVersion: z.literal(1),
  /** The fingerprint of the review this session was last used with. */
  reviewFingerprint: z.string(),
  /** The step the reviewer had open last. */
  position: PositionSchema.optional(),
  steps: StepReviewsSchema.default({}),
  /** The conversation with the agent, oldest first (docs/decisions.md #4, #8). */
  chat: z.array(ChatEntrySchema).default([]),
  /** When the reviewer sent the finished review to the agent; cleared by any later change. */
  finishedAt: z.string().optional(),
});

export type Session = z.infer<typeof SessionSchema>;

export function emptySession(reviewFingerprint: string): Session {
  return { schemaVersion: 1, reviewFingerprint, steps: {}, chat: [] };
}

/** The questions and answers about one part of a step. */
export function thread(chat: readonly ChatEntry[], stepId: string, box: BoxId): ChatEntry[] {
  return chat.filter((entry) => entry.stepId === stepId && entry.box === box);
}

/** The display name of a part. */
export const BOX_TITLES: Record<BoxId, string> = {
  what: "What",
  why: "Why",
  risks: "Risks",
  tests: "Test coverage",
};

export const EMPTY_BOX: BoxReview = { checked: false, comment: "" };

export function boxReview(reviews: StepReviews, stepId: string, box: BoxId): BoxReview {
  return reviews[stepId]?.[box] ?? EMPTY_BOX;
}

export function withBoxReview(
  reviews: StepReviews,
  stepId: string,
  box: BoxId,
  value: BoxReview,
): StepReviews {
  return { ...reviews, [stepId]: { ...reviews[stepId], [box]: value } };
}

/** Commented but not approved: the reviewer has a problem or a question here. */
export function isOpenPoint(value: BoxReview): boolean {
  return !value.checked && value.comment.trim() !== "";
}

/**
 * Where the reviewer stands with a step:
 * - "reviewed": every part is approved
 * - "open": every part is handled (approved or commented), and at least one
 *   has an open point
 * - "in-progress": anything else
 */
export type StepState = "in-progress" | "reviewed" | "open";

export interface StepStatus {
  state: StepState;
  /** Parts with an open point. */
  openPoints: number;
}

export function stepStatus(reviews: StepReviews, stepId: string): StepStatus {
  const values = BOX_IDS.map((box) => boxReview(reviews, stepId, box));
  const openPoints = values.filter(isOpenPoint).length;
  const handled = values.every((value) => value.checked || isOpenPoint(value));
  const state = values.every((value) => value.checked)
    ? "reviewed"
    : handled
      ? "open"
      : "in-progress";
  return { state, openPoints };
}

/** "1 open point", "2 open points". */
export function openPointsText(count: number): string {
  return `${count} open ${count === 1 ? "point" : "points"}`;
}

/** Where the reviewer stands with the whole review. */
export interface Progress {
  reviewed: number;
  open: number;
  inProgress: number;
  openPoints: number;
  total: number;
  /** Every step is reviewed or has open points: the review can be sent. */
  complete: boolean;
}

export function progress(review: Review, reviews: StepReviews): Progress {
  const statuses = review.steps.map((step) => stepStatus(reviews, step.id));
  const count = (state: StepState) => statuses.filter((status) => status.state === state).length;
  return {
    reviewed: count("reviewed"),
    open: count("open"),
    inProgress: count("in-progress"),
    openPoints: statuses.reduce((sum, status) => sum + status.openPoints, 0),
    total: statuses.length,
    complete: count("in-progress") === 0,
  };
}

/**
 * The finished review as text for the agent (what `vr wait` prints after
 * `review`): the open points with their comments, notes on approved parts,
 * questions still open, and what to do next.
 */
export function reviewSummary(review: Review, session: Session): string {
  const { steps: reviews, chat } = session;
  const done = progress(review, reviews);
  const label = (stepId: string, box: BoxId) => {
    const index = review.steps.findIndex((step) => step.id === stepId);
    const title = review.steps[index]?.title ?? stepId;
    return `Step ${index + 1} · ${title} · ${BOX_TITLES[box]}`;
  };
  const quote = (text: string) => `"${text.trim().replace(/\s*\n\s*/g, " ")}"`;

  const openPoints: string[] = [];
  const notes: string[] = [];
  for (const step of review.steps) {
    for (const box of BOX_IDS) {
      const value = boxReview(reviews, step.id, box);
      if (isOpenPoint(value)) openPoints.push(`- ${label(step.id, box)}: ${quote(value.comment)}`);
      else if (value.checked && value.comment.trim()) {
        notes.push(`- ${label(step.id, box)}: ${quote(value.comment)}`);
      }
    }
  }
  const notReviewed = review.steps
    .filter((step) => stepStatus(reviews, step.id).state === "in-progress")
    .map((step) => `- Step ${review.steps.indexOf(step) + 1} · ${step.title}`);
  // Critical risks the agent raised, and whether the reviewer acknowledged them.
  const critical = [
    ...review.risks
      .filter((risk) => risk.severity === "critical")
      .map((risk) => `- Whole change: ${quote(risk.text)}`),
    ...review.steps.flatMap((step, index) =>
      step.risks
        .filter((risk) => risk.severity === "critical")
        .map((risk) => {
          const acknowledged = boxReview(reviews, step.id, "risks").checked;
          return `- Step ${index + 1} · ${step.title}: ${quote(risk.text)} (${acknowledged ? "acknowledged by the reviewer" : "not acknowledged"})`;
        }),
    ),
  ];
  const unanswered = chat
    .filter((entry) => entry.answer === undefined)
    .map((entry) => `- ${entry.id} · ${label(entry.stepId, entry.box)}: ${quote(entry.question)}`);

  const lines = [
    `The reviewer finished the visual review of "${review.title}".`,
    "",
    `Steps: ${done.reviewed} of ${done.total} reviewed, ${done.open} with open points.`,
  ];
  const section = (title: string, items: string[]) => {
    if (items.length > 0) lines.push("", title, ...items);
  };
  section("Critical risks in the review:", critical);
  section("Open points (the reviewer did not approve these parts):", openPoints);
  section("Notes on approved parts:", notes);
  section("Not reviewed yet:", notReviewed);
  section("Questions still without an answer:", unanswered);
  lines.push(
    "",
    openPoints.length > 0
      ? "Next: treat the open points like review comments from the user. Address them, or explain why not, and tell the user what you did."
      : "Next: there are no open points. Tell the user the review is complete.",
  );
  return lines.join("\n");
}
