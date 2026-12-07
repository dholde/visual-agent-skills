import { type Review, ReviewSchema } from "../shared/review";
import sample from "./fixtures/sample-review.json";

/**
 * Loads the review to show. For now this is the bundled sample; later the
 * local server will provide the real review.json.
 */
export function loadReview(): Review {
  return ReviewSchema.parse(sample);
}
