import { type DiffFile, parseDiff } from "../shared/diff";
import { type Review, ReviewSchema } from "../shared/review";
import { api, token } from "./api";

/**
 * Loads the review to show: from the local server when the page was opened
 * by `vr serve`, otherwise (only in `npm run dev`) the bundled sample
 * (docs/decisions.md #35).
 */
export async function loadReview(): Promise<Review> {
  if (token) return ReviewSchema.parse(await api("GET", "/api/review"));
  if (import.meta.env.DEV) {
    const { sampleReview } = await import("./fixtures/sample");
    return sampleReview();
  }
  throw new Error(
    'This page needs the address that "vr serve" printed: it carries the access token.',
  );
}

/** The files of the review's diff, parsed for the code views. */
export function reviewFiles(review: Review): DiffFile[] {
  return parseDiff(review.diff);
}
