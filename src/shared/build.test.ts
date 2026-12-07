import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sampleFacts } from "../ui/fixtures/sample";
import sample from "../ui/fixtures/sample-draft.json";
import { assembleReview, checkDraft, splitDiff } from "./build";
import { parseDiff } from "./diff";
import { type Draft, DraftSchema, ReviewSchema } from "./review";

const sampleDiff = readFileSync(new URL("../ui/fixtures/sample.diff", import.meta.url), "utf8");
const files = parseDiff(sampleDiff);

function draftWith(change: (draft: Draft) => void): Draft {
  const draft = DraftSchema.parse(structuredClone(sample));
  change(draft);
  return draft;
}

/** A lockfile change to add to the sample diff. */
const lockfileDiff = `diff --git a/package-lock.json b/package-lock.json
index 1111111..2222222 100644
--- a/package-lock.json
+++ b/package-lock.json
@@ -1,3 +1,4 @@
 {
+  "lockfileVersion": 3,
   "name": "app"
 }
`;

describe("checkDraft", () => {
  it("finds no problems in the sample", () => {
    expect(checkDraft(DraftSchema.parse(sample), files)).toEqual([]);
  });

  it("reports an anchor outside the diff, with its step", () => {
    const draft = draftWith((d) => {
      d.steps[0]?.anchors.push({ file: "src/nope.ts", note: "x" });
    });

    expect(checkDraft(draft, files)).toEqual([
      'step "add-server-connection-config", anchor 4: "src/nope.ts" is not part of the diff',
    ]);
  });

  it("reports a changed file that no step covers", () => {
    const draft = draftWith((d) => {
      d.steps = d.steps.filter((step) => step.id !== "test-config-loading");
    });

    expect(checkDraft(draft, files)).toEqual([
      '"test/config.test.ts" changed, but no step points at it and it is not listed as not reviewed',
    ]);
  });

  it("accepts a file that is listed as not reviewed instead", () => {
    const draft = draftWith((d) => {
      d.notReviewed.push({ file: "package-lock.json", reason: "Lockfile" });
    });

    expect(checkDraft(draft, parseDiff(sampleDiff + lockfileDiff))).toEqual([]);
    expect(checkDraft(DraftSchema.parse(sample), parseDiff(sampleDiff + lockfileDiff))).toEqual([
      '"package-lock.json" changed, but no step points at it and it is not listed as not reviewed',
    ]);
  });

  it("reports a not-reviewed file that is not in the diff or that a step points at", () => {
    const draft = draftWith((d) => {
      d.notReviewed.push(
        { file: "yarn.lock", reason: "Lockfile" },
        { file: "src/db.ts", reason: "Generated" },
      );
    });

    expect(checkDraft(draft, files)).toEqual([
      '"yarn.lock" is listed as not reviewed, but it is not part of the diff',
      '"src/db.ts" is listed as not reviewed, but step "connect-database" points at it',
    ]);
  });
});

describe("splitDiff", () => {
  it("splits the diff into one piece per file and keeps every character", () => {
    const pieces = splitDiff(sampleDiff);

    expect(pieces).toHaveLength(9);
    expect(pieces.every((piece) => piece.startsWith("diff --git "))).toBe(true);
    expect(pieces.join("")).toBe(sampleDiff);
  });
});

describe("assembleReview", () => {
  it("builds a valid review from the sample", () => {
    const review = assembleReview(
      DraftSchema.parse(sample),
      sampleDiff,
      sampleFacts,
      "2026-12-07T12:00:00Z",
    );

    expect(ReviewSchema.safeParse(review).success).toBe(true);
    expect(review.diff).toBe(sampleDiff);
    expect(review.files).toHaveLength(9);
    expect(review.files.find((file) => file.path === "src/routes.ts")).toEqual({
      path: "src/routes.ts",
      status: "modified",
      additions: 54,
      deletions: 55,
    });
  });

  it("keeps counts but leaves the content of not-reviewed files out of the diff", () => {
    const draft = draftWith((d) => {
      d.notReviewed.push({ file: "package-lock.json", reason: "Lockfile" });
    });

    const review = assembleReview(
      draft,
      sampleDiff + lockfileDiff,
      sampleFacts,
      "2026-12-07T12:00:00Z",
    );

    expect(review.diff).toBe(sampleDiff);
    expect(review.files.at(-1)).toEqual({
      path: "package-lock.json",
      status: "modified",
      additions: 1,
      deletions: 0,
      notReviewed: true,
    });
  });
});

describe("sample facts", () => {
  it("have the fingerprint of the sample diff", () => {
    const hash = createHash("sha256").update(sampleDiff).digest("hex");

    expect(sampleFacts.fingerprint).toBe(`sha256:${hash}`);
  });
});
