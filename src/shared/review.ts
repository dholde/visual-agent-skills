import { z } from "zod";

/**
 * Review data format, version 1.
 *
 * Two shapes (see docs/decisions.md, "Review format"):
 * - The draft (`draft.json`) holds the meaning of the review and is written
 *   by the agent.
 * - The review (`review.json`) is the draft plus the facts that `vr build`
 *   takes from git: commits, fingerprint, file list and the diff itself. The
 *   UI reads only this one file.
 */

const id = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case, e.g. add-session-timeout");

const text = z.string().min(1);

/** Which agent wrote the review, e.g. `{ agent: "Claude Code", model: "claude-opus-5-5" }`. */
export const AuthorSchema = z.object({
  agent: text,
  model: text.optional(),
});

/**
 * Why the change is needed. The agent takes it from the PR description,
 * commit messages or a linked issue; `inferred` is true when it could only
 * guess from the code.
 */
export const MotivationSchema = z.object({
  text,
  inferred: z.boolean().default(false),
});

export const LabelSchema = z.object({
  /** Stable kebab-case id that changes and steps refer to. */
  id,
  /** Short display name, e.g. "config". */
  name: text,
  /** What this label groups: a component, layer or feature. */
  description: text.optional(),
});

/** One point of the overview's "What changed" list. */
export const ChangeItemSchema = z.object({
  text,
  labels: z.array(id).default([]),
});

/** A risk of the change as a whole. Risks of one step sit on that step. */
/**
 * How much a risk matters:
 * - critical: must be fixed before merging (exploitable security hole, data loss, broken behavior)
 * - required: should be fixed before merging
 * - consider: a worthwhile suggestion, not required
 */
export const RiskSeveritySchema = z.enum(["critical", "required", "consider"]);

export const RiskSchema = z.object({
  severity: RiskSeveritySchema.default("required"),
  text,
});

/**
 * Where a step's code is. The step never copies code: the UI cuts these lines
 * out of the diff. Line numbers are 1-based lines of the new file; without
 * `lines` the anchor means all changes of the file (needed for deleted,
 * binary and fully added files).
 */
export const AnchorSchema = z.object({
  /** Path as the diff names it (the old path for deleted files). */
  file: text,
  lines: z
    .object({
      start: z.number().int().positive(),
      end: z.number().int().positive(),
    })
    .refine((lines) => lines.start <= lines.end, {
      message: "start must not be after end",
      path: ["end"],
    })
    .optional(),
  /** One sentence: what these lines do in this step. */
  note: text,
});

/**
 * A risk of one step that the reviewer should look at closely, such as a
 * security or correctness problem the agent found. `anchor` is the index of
 * the step's anchor that shows the problem.
 */
export const StepRiskSchema = z.object({
  severity: RiskSeveritySchema.default("required"),
  text,
  anchor: z.number().int().nonnegative().optional(),
});

/**
 * The agent's assessment of how well tests cover a step: a verdict, and a
 * text that names the tests, what they check and what is missing.
 */
export const TestCoverageSchema = z.object({
  verdict: z.enum(["sufficient", "insufficient", "not-applicable"]),
  text,
});

export const StepSchema = z.object({
  /** Stable semantic key; session data and diagram nodes refer to it. */
  id,
  title: text,
  /** What this step changes. */
  summary: text,
  /** How the code behaved before this step. */
  before: text.optional(),
  /** How it behaves after. */
  after: text.optional(),
  /** Why the step was done, in one or two sentences. */
  why: text,
  testCoverage: TestCoverageSchema,
  labels: z.array(id).default([]),
  anchors: z.array(AnchorSchema).min(1),
  risks: z.array(StepRiskSchema).default([]),
});

/** A function, module, component or command the change touches or plugs into. */
export const DiagramNodeSchema = z.object({
  id,
  /** The name as written in the code, e.g. `completeTodo()`. */
  label: text,
  change: z.enum(["added", "modified", "removed", "unchanged"]),
  /** The step that adds, changes or removes this node. */
  step: id.optional(),
});

/** One node calls or feeds another. */
export const DiagramEdgeSchema = z.object({
  from: id,
  to: id,
  /** What passes along the edge, in a few words. */
  label: text.optional(),
});

/** How the pieces of the change connect, read left to right. */
export const DiagramSchema = z.object({
  title: text,
  nodes: z.array(DiagramNodeSchema).min(1),
  edges: z.array(DiagramEdgeSchema).default([]),
});

/** A changed file that no step covers on purpose, such as a lockfile. */
export const NotReviewedSchema = z.object({
  file: text,
  reason: text,
});

const draftFields = {
  schemaVersion: z.literal(1),
  author: AuthorSchema,
  /** Title of the change. */
  title: text,
  /** One or two sentences about the whole change. */
  summary: text,
  motivation: MotivationSchema,
  labels: z.array(LabelSchema),
  /** The overview's "What changed" points. */
  changes: z.array(ChangeItemSchema).min(1),
  risks: z.array(RiskSchema).default([]),
  diagram: DiagramSchema.optional(),
  steps: z.array(StepSchema).min(1),
  notReviewed: z.array(NotReviewedSchema).default([]),
};

type DraftFields = z.infer<z.ZodObject<typeof draftFields>>;

/** Checks the references inside a draft: labels, step ids, step risks, diagram. */
function checkReferences(draft: DraftFields, ctx: z.RefinementCtx) {
  const issue = (message: string, path: (string | number)[]) => {
    ctx.addIssue({ code: "custom", message, path });
  };

  const labelIds = new Set(draft.labels.map((label) => label.id));
  const checkLabels = (labels: string[], path: (string | number)[]) => {
    labels.forEach((labelId, index) => {
      if (!labelIds.has(labelId)) issue(`unknown label "${labelId}"`, [...path, index]);
    });
  };

  draft.changes.forEach((item, index) => {
    checkLabels(item.labels, ["changes", index, "labels"]);
  });

  const stepIds = new Set<string>();
  draft.steps.forEach((step, index) => {
    checkLabels(step.labels, ["steps", index, "labels"]);
    step.risks.forEach((risk, riskIndex) => {
      if (risk.anchor !== undefined && risk.anchor >= step.anchors.length) {
        issue(`risk points at anchor ${risk.anchor}, but the step has ${step.anchors.length}`, [
          "steps",
          index,
          "risks",
          riskIndex,
          "anchor",
        ]);
      }
    });
    if (stepIds.has(step.id)) issue(`duplicate step id "${step.id}"`, ["steps", index, "id"]);
    stepIds.add(step.id);
  });

  if (draft.diagram) {
    const nodeIds = new Set<string>();
    draft.diagram.nodes.forEach((node, index) => {
      const path = ["diagram", "nodes", index];
      if (nodeIds.has(node.id)) issue(`duplicate diagram node id "${node.id}"`, [...path, "id"]);
      nodeIds.add(node.id);
      if (node.step !== undefined && !stepIds.has(node.step)) {
        issue(`diagram node "${node.id}" points at unknown step "${node.step}"`, [...path, "step"]);
      }
    });
    draft.diagram.edges.forEach((edge, index) => {
      for (const end of ["from", "to"] as const) {
        if (!nodeIds.has(edge[end])) {
          issue(`diagram edge refers to unknown node "${edge[end]}"`, [
            "diagram",
            "edges",
            index,
            end,
          ]);
        }
      }
    });
  }

  const skipped = new Set<string>();
  draft.notReviewed.forEach((entry, index) => {
    if (skipped.has(entry.file)) {
      issue(`"${entry.file}" is listed twice as not reviewed`, ["notReviewed", index, "file"]);
    }
    skipped.add(entry.file);
  });
}

/** What the agent writes: the meaning of the review. */
export const DraftSchema = z.object(draftFields).superRefine(checkReferences);

/** A changed file of the review, with its counts. */
export const FileEntrySchema = z.object({
  path: text,
  /** The old path of a renamed file. */
  oldPath: text.optional(),
  status: z.enum(["added", "modified", "deleted", "renamed", "binary"]),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  /** The file is in the draft's `notReviewed` list; the diff leaves its content out. */
  notReviewed: z.boolean().optional(),
});

/** The facts about the change that `vr build` takes from git. */
export const ChangeFactsSchema = z.object({
  branch: text,
  base: text,
  baseCommit: text,
  headCommit: text,
  /** SHA-256 of the full diff, to tell whether the review still matches the code. */
  fingerprint: z.string().regex(/^sha256:[0-9a-f]{64}$/, "must be sha256:<64 hex digits>"),
});

/** What the UI reads: the draft plus the facts from git. */
export const ReviewSchema = z
  .object({
    ...draftFields,
    change: ChangeFactsSchema,
    /** When `vr build` wrote the review, as an ISO 8601 time. */
    createdAt: z.iso.datetime(),
    /** Every changed file, including the ones not reviewed. */
    files: z.array(FileEntrySchema),
    /** `git diff` text of the change, without the files not reviewed. */
    diff: z.string(),
  })
  .superRefine(checkReferences);

export type Author = z.infer<typeof AuthorSchema>;
export type Motivation = z.infer<typeof MotivationSchema>;
export type Label = z.infer<typeof LabelSchema>;
export type ChangeItem = z.infer<typeof ChangeItemSchema>;
export type Risk = z.infer<typeof RiskSchema>;
export type Anchor = z.infer<typeof AnchorSchema>;
export type StepRisk = z.infer<typeof StepRiskSchema>;
export type RiskSeverity = z.infer<typeof RiskSeveritySchema>;

/** Most severe first. */
export const SEVERITY_ORDER: readonly RiskSeverity[] = ["critical", "required", "consider"];
export type TestCoverage = z.infer<typeof TestCoverageSchema>;
export type Step = z.infer<typeof StepSchema>;
export type DiagramNode = z.infer<typeof DiagramNodeSchema>;
export type DiagramEdge = z.infer<typeof DiagramEdgeSchema>;
export type Diagram = z.infer<typeof DiagramSchema>;
export type NotReviewed = z.infer<typeof NotReviewedSchema>;
export type FileEntry = z.infer<typeof FileEntrySchema>;
export type ChangeFacts = z.infer<typeof ChangeFactsSchema>;
export type Draft = z.infer<typeof DraftSchema>;
export type Review = z.infer<typeof ReviewSchema>;
