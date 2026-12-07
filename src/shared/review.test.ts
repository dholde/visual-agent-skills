import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sample from "../ui/fixtures/sample-review.json";
import { checkAnchors, parseDiff } from "./diff";
import { ReviewSchema } from "./review";

/** A fresh copy of the sample with its first two steps, for mutating in a test. */
function sampleWithSteps() {
  const review = structuredClone(sample);
  const [first, second] = review.steps;
  if (!first || !second) throw new Error("The sample needs at least two steps");
  return { review, first, second };
}

describe("ReviewSchema", () => {
  it("accepts the sample review", () => {
    expect(ReviewSchema.safeParse(sample).success).toBe(true);
  });

  it("rejects a step that refers to an unknown label", () => {
    const { review, first } = sampleWithSteps();
    first.labels = ["does-not-exist"];

    const result = ReviewSchema.safeParse(review);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('unknown label "does-not-exist"');
  });

  it("rejects duplicate step ids", () => {
    const { review, first, second } = sampleWithSteps();
    second.id = first.id;

    const result = ReviewSchema.safeParse(review);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/duplicate step id/);
  });

  it("rejects ids that are not kebab-case", () => {
    const { review, first } = sampleWithSteps();
    first.id = "Add Config";

    expect(ReviewSchema.safeParse(review).success).toBe(false);
  });

  it("rejects a step without anchors", () => {
    const { review, first } = sampleWithSteps();
    first.anchors = [];

    expect(ReviewSchema.safeParse(review).success).toBe(false);
  });

  it("rejects a line range that ends before it starts", () => {
    const { review, first } = sampleWithSteps();
    first.anchors = [{ file: "a.ts", lines: { start: 5, end: 2 }, note: "x" }];

    const result = ReviewSchema.safeParse(review);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("start must not be after end");
  });

  it("rejects a concern that points at a missing anchor", () => {
    const { review, first } = sampleWithSteps();
    first.concerns = [{ text: "Look here", anchor: first.anchors.length }];

    const result = ReviewSchema.safeParse(review);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/concern points at anchor/);
  });
});

describe("sample data", () => {
  it("has anchors that all point at the sample diff", () => {
    const diff = readFileSync(new URL("../ui/fixtures/sample.diff", import.meta.url), "utf8");
    const review = ReviewSchema.parse(sample);

    expect(checkAnchors(review.steps, parseDiff(diff))).toEqual([]);
  });
});
