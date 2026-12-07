import { describe, expect, it } from "vitest";
import {
  type BOX_IDS,
  type BoxReview,
  openPointsText,
  type StepReviews,
  stepStatus,
} from "./stepReview";

const approved: BoxReview = { checked: true, comment: "" };
const openPoint: BoxReview = { checked: false, comment: "Please add a test." };

function step(boxes: Partial<Record<(typeof BOX_IDS)[number], BoxReview>>): StepReviews {
  return { s: boxes };
}

describe("stepStatus", () => {
  it("is in progress while a part is untouched", () => {
    expect(stepStatus({}, "s")).toEqual({ state: "in-progress", openPoints: 0 });
    expect(stepStatus(step({ what: approved, why: openPoint }), "s")).toEqual({
      state: "in-progress",
      openPoints: 1,
    });
  });

  it("is reviewed when every part is approved, even with notes", () => {
    const withNote = { checked: true, comment: "Fine, but rename it." };
    const reviews = step({ what: approved, why: withNote, risks: approved, tests: approved });

    expect(stepStatus(reviews, "s")).toEqual({ state: "reviewed", openPoints: 0 });
  });

  it("has open points when every part is handled and some are commented without approval", () => {
    const reviews = step({ what: approved, why: openPoint, risks: approved, tests: openPoint });

    expect(stepStatus(reviews, "s")).toEqual({ state: "open", openPoints: 2 });
  });

  it("does not count a blank comment as handled", () => {
    const blank = { checked: false, comment: "   " };
    const reviews = step({ what: approved, why: blank, risks: approved, tests: openPoint });

    expect(stepStatus(reviews, "s").state).toBe("in-progress");
  });
});

describe("openPointsText", () => {
  it("uses the singular for one", () => {
    expect(openPointsText(1)).toBe("1 open point");
    expect(openPointsText(3)).toBe("3 open points");
  });
});
