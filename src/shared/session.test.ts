import { describe, expect, it } from "vitest";
import { sampleReview } from "../ui/fixtures/sample";
import {
  type BOX_IDS,
  type BoxReview,
  openPointsText,
  progress,
  reviewSummary,
  type StepReviews,
  stepStatus,
} from "./session";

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

describe("reviewSummary", () => {
  // The sample has one critical risk, on step 6.
  const review = sampleReview();
  const all = (value: BoxReview) => ({ what: value, why: value, risks: value, tests: value });

  it("lists critical risks, open points, notes, unanswered questions and what to do next", () => {
    const steps: Record<string, Partial<Record<(typeof BOX_IDS)[number], BoxReview>>> = {};
    for (const step of review.steps) steps[step.id] = all(approved);
    steps["add-database-config"] = {
      ...all(approved),
      tests: { checked: false, comment: "Test a non-numeric\npool size." },
    };
    steps["add-repositories"] = { ...all(approved), why: { checked: true, comment: "Fine." } };

    const summary = reviewSummary(review, {
      schemaVersion: 1,
      reviewFingerprint: review.change.fingerprint,
      steps,
      chat: [
        {
          id: "q-1",
          stepId: "connect-database",
          box: "why",
          question: "Why check at startup?",
          askedAt: "2026-12-07T10:00:00Z",
        },
      ],
    });

    expect(summary).toBe(
      [
        `The reviewer finished the visual review of "${review.title}".`,
        "",
        "Steps: 6 of 7 reviewed, 1 with open points.",
        "",
        "Critical risks in the review:",
        `- Step 6 · Serve requests from the database: "${review.steps[5]?.risks[0]?.text}" (acknowledged by the reviewer)`,
        "",
        "Open points (the reviewer did not approve these parts):",
        '- Step 2 · Add database config · Test coverage: "Test a non-numeric pool size."',
        "",
        "Notes on approved parts:",
        '- Step 5 · Add user and todo repositories · Why: "Fine."',
        "",
        "Questions still without an answer:",
        '- q-1 · Step 4 · Connect database · Why: "Why check at startup?"',
        "",
        "Next: treat the open points like review comments from the user. Address them, or explain why not, and tell the user what you did.",
      ].join("\n"),
    );
  });

  it("says the review is complete when nothing is open", () => {
    const steps = Object.fromEntries(review.steps.map((step) => [step.id, all(approved)]));

    const summary = reviewSummary(review, {
      schemaVersion: 1,
      reviewFingerprint: review.change.fingerprint,
      steps,
      chat: [],
    });

    expect(summary).toContain("Steps: 7 of 7 reviewed, 0 with open points.");
    expect(summary).toContain(
      "Next: there are no open points. Tell the user the review is complete.",
    );
    expect(progress(review, steps)).toMatchObject({ reviewed: 7, complete: true });
  });
});
