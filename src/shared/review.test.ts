import { describe, expect, it } from "vitest";
import sample from "../ui/fixtures/sample-draft.json";
import { DraftSchema } from "./review";

/** A fresh copy of the sample draft with its first two steps, for mutating in a test. */
function sampleWithSteps() {
  const draft = structuredClone(sample);
  const [first, second] = draft.steps;
  if (!first || !second) throw new Error("The sample needs at least two steps");
  return { draft, first, second };
}

function firstIssue(draft: unknown) {
  const result = DraftSchema.safeParse(draft);
  expect(result.success).toBe(false);
  return result.error?.issues[0]?.message;
}

describe("DraftSchema", () => {
  it("accepts the sample draft", () => {
    expect(DraftSchema.safeParse(sample).success).toBe(true);
  });

  it("accepts a draft without the optional parts", () => {
    const { diagram: _, risks: __, notReviewed: ___, ...draft } = structuredClone(sample);

    const result = DraftSchema.parse(draft);

    expect(result.risks).toEqual([]);
    expect(result.notReviewed).toEqual([]);
    expect(result.diagram).toBeUndefined();
  });

  it("rejects another schema version", () => {
    expect(DraftSchema.safeParse({ ...sample, schemaVersion: 0 }).success).toBe(false);
  });

  it("rejects a step that refers to an unknown label", () => {
    const { draft, first } = sampleWithSteps();
    first.labels = ["does-not-exist"];

    expect(firstIssue(draft)).toBe('unknown label "does-not-exist"');
  });

  it("rejects a change item that refers to an unknown label", () => {
    const draft = structuredClone(sample);
    draft.changes[0] = { text: "Something", labels: ["nope"] };

    expect(firstIssue(draft)).toBe('unknown label "nope"');
  });

  it("rejects duplicate step ids", () => {
    const { draft, first, second } = sampleWithSteps();
    second.id = first.id;

    expect(firstIssue(draft)).toMatch(/duplicate step id/);
  });

  it("rejects ids that are not kebab-case", () => {
    const { draft, first } = sampleWithSteps();
    first.id = "Add Config";

    expect(DraftSchema.safeParse(draft).success).toBe(false);
  });

  it("rejects a step without anchors", () => {
    const { draft, first } = sampleWithSteps();
    first.anchors = [];

    expect(DraftSchema.safeParse(draft).success).toBe(false);
  });

  it("requires why and test coverage on every step", () => {
    const { draft, first } = sampleWithSteps();
    const { why: _, testCoverage: __, ...rest } = first;
    draft.steps[0] = rest as typeof first;

    const paths = DraftSchema.safeParse(draft).error?.issues.map((issue) => issue.path.join("."));

    expect(paths).toEqual(["steps.0.why", "steps.0.testCoverage"]);
  });

  it("rejects an unknown test coverage verdict", () => {
    const { draft, first } = sampleWithSteps();
    first.testCoverage = { verdict: "great", text: "x" };

    expect(DraftSchema.safeParse(draft).success).toBe(false);
  });

  it("rejects a line range that ends before it starts", () => {
    const { draft, first } = sampleWithSteps();
    first.anchors = [{ file: "a.ts", lines: { start: 5, end: 2 }, note: "x" }];

    expect(firstIssue(draft)).toBe("start must not be after end");
  });

  it("rejects a step risk that points at a missing anchor", () => {
    const { draft, first } = sampleWithSteps();
    Object.assign(first, { risks: [{ text: "Look here", anchor: first.anchors.length }] });

    expect(firstIssue(draft)).toMatch(/risk points at anchor/);
  });

  it("rejects a diagram node that points at an unknown step", () => {
    const draft = structuredClone(sample);
    draft.diagram.nodes[0] = { id: "start", label: "start()", change: "modified", step: "nope" };

    expect(firstIssue(draft)).toBe('diagram node "start" points at unknown step "nope"');
  });

  it("rejects a diagram edge to an unknown node", () => {
    const draft = structuredClone(sample);
    draft.diagram.edges.push({ from: "start", to: "nowhere", label: "x" });

    expect(firstIssue(draft)).toBe('diagram edge refers to unknown node "nowhere"');
  });

  it("rejects duplicate diagram node ids", () => {
    const draft = structuredClone(sample);
    draft.diagram.nodes.push({
      id: "start",
      label: "again",
      change: "added",
      step: "add-database-config",
    });

    expect(firstIssue(draft)).toBe('duplicate diagram node id "start"');
  });

  it("rejects a file listed twice as not reviewed", () => {
    const draft = {
      ...structuredClone(sample),
      notReviewed: [
        { file: "package-lock.json", reason: "Lockfile" },
        { file: "package-lock.json", reason: "Lockfile" },
      ],
    };

    expect(firstIssue(draft)).toBe('"package-lock.json" is listed twice as not reviewed');
  });
});
