/**
 * The reviewer's judgment of a step, part by part: an approval and a comment.
 *
 * - approved ("Looks good", or "Acknowledged" for risks), with or without a note
 * - not approved, with a comment: an open point (objection, question, change request)
 * - neither: not reviewed yet
 *
 * For now this lives only in the page; the local server will save it to
 * session.json (docs/decisions.md).
 */

export type BoxId = "what" | "why" | "risks" | "tests";

export const BOX_IDS: readonly BoxId[] = ["what", "why", "risks", "tests"];

export interface BoxReview {
  checked: boolean;
  comment: string;
}

/** Box reviews by step id, then by box. */
export type StepReviews = Readonly<Record<string, Partial<Record<BoxId, BoxReview>>>>;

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
