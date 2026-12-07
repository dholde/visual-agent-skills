import { describe, expect, it } from "vitest";
import type { ChatEntry } from "../shared/session";
import { sampleReview } from "../ui/fixtures/sample";
import { questionPrompt } from "./prompt";

const review = sampleReview();

function entry(id: string, question: string, answer?: string): ChatEntry {
  return {
    id,
    stepId: "serve-requests-from-database",
    box: "risks",
    question,
    askedAt: `2026-12-07T10:00:0${id.slice(-1)}Z`,
    ...(answer ? { answer, answeredAt: "2026-12-07T10:05:00Z" } : {}),
  };
}

describe("questionPrompt", () => {
  it("gives the step, the part, its code, earlier answers and the question", () => {
    const earlier = entry("q-1", "Is this new?", "Yes, the old code checked the owner.");
    const asked = entry("q-2", "How do I fix it?");

    const prompt = questionPrompt(review, [earlier, asked], asked);

    expect(prompt).toContain("Step 6 of 7: Serve requests from the database");
    expect(prompt).toContain("Part: Risks");
    expect(prompt).toContain("- [critical] Any logged-in user can complete any other user's todo");
    expect(prompt).toContain("- src/routes.ts, lines 60–67: ");
    expect(prompt).toContain("Q: Is this new?\nA: Yes, the old code checked the owner.");
    expect(prompt).toContain("Question:\nHow do I fix it?");
    expect(prompt).toContain("Do not change any files.");
    expect(prompt).toContain("vr answer q-2 <file>");
  });

  it("still works when the step is gone from a regenerated review", () => {
    const asked = { ...entry("q-1", "Why?"), stepId: "removed-step" };

    expect(questionPrompt(review, [asked], asked)).toContain(
      'The step "removed-step" is no longer',
    );
  });
});
