import { type DiffFile, parseDiff } from "../shared/diff";
import { type Review, ReviewSchema } from "../shared/review";
import sampleDiff from "./fixtures/sample.diff?raw";
import sample from "./fixtures/sample-review.json";

/**
 * Loads the review to show. For now this is the bundled sample; later the
 * local server will provide the real review.json.
 */
export function loadReview(): Review {
  return ReviewSchema.parse(sample);
}

/**
 * Loads the diff the review points at. For now this is the bundled sample;
 * later the local server runs `git diff` and provides its output.
 */
export function loadDiff(): DiffFile[] {
  return parseDiff(sampleDiff);
}
