import { assembleReview } from "../shared/build";
import { type DiffFile, parseDiff } from "../shared/diff";
import { DraftSchema, type Review, ReviewSchema } from "../shared/review";
import sampleDiff from "./fixtures/sample.diff?raw";
import sampleDraft from "./fixtures/sample-draft.json";

/**
 * The facts `vr build` would take from git for the sample: the throwaway repo
 * the sample diff was made in, and the SHA-256 of `sample.diff`.
 */
export const sampleFacts = {
  branch: "feature/db-config",
  base: "main",
  baseCommit: "a693e9dc8b95f7dd465ac2e4bc9e340d38bbbbf3",
  headCommit: "895253736d065f8b74e785bbb9c15caa8694733e",
  fingerprint: "sha256:c4af5f4abec40521806d87802d44deec469682739c41702723c7b40d93e6e2c6",
};

/**
 * Loads the review to show. For now this is the sample draft, assembled the
 * way `vr build` will do it; later the local server provides review.json.
 */
export function loadReview(): Review {
  const draft = DraftSchema.parse(sampleDraft);
  return ReviewSchema.parse(assembleReview(draft, sampleDiff, sampleFacts, "2026-12-07T12:00:00Z"));
}

/** The files of the review's diff, parsed for the code views. */
export function reviewFiles(review: Review): DiffFile[] {
  return parseDiff(review.diff);
}
