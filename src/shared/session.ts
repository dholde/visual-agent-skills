import { z } from "zod";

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

export const SessionSchema = z.object({
  schemaVersion: z.literal(1),
  /** The fingerprint of the review this session was last used with. */
  reviewFingerprint: z.string(),
  /** The step the reviewer had open last. */
  position: PositionSchema.optional(),
  steps: StepReviewsSchema.default({}),
});

export type Session = z.infer<typeof SessionSchema>;

export function emptySession(reviewFingerprint: string): Session {
  return { schemaVersion: 1, reviewFingerprint, steps: {} };
}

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
