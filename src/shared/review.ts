import { z } from "zod";

/**
 * Review data format, version 0 (draft).
 *
 * The shape of `review.json` that an agent writes and the UI reads. It only
 * covers the overview and the semantic tour; the diagram and session data come
 * later. See docs/decisions.md.
 */

const id = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case, e.g. add-session-timeout");

export const LabelSchema = z.object({
  /** Stable kebab-case id that steps and summary items refer to. */
  id,
  /** Short display name, e.g. "config". */
  name: z.string().min(1),
  /** What this label groups: a component, layer or feature. */
  description: z.string().optional(),
});

export const SummaryItemSchema = z.object({
  text: z.string().min(1),
  labels: z.array(id).default([]),
});

/**
 * Where a step's code is. The step never copies code: the UI cuts these lines
 * out of the diff. Line numbers are 1-based lines of the new file; without
 * `lines` the anchor means all changes of the file (needed for deleted,
 * binary and fully added files).
 */
export const AnchorSchema = z.object({
  /** Path as the diff names it (the old path for deleted files). */
  file: z.string().min(1),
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
  note: z.string().min(1),
});

/**
 * Something the reviewer should look at closely, such as a security or
 * correctness risk the agent found. `anchor` is the index of the step's
 * anchor that shows the problem.
 */
export const ConcernSchema = z.object({
  text: z.string().min(1),
  anchor: z.number().int().nonnegative().optional(),
});

export const StepSchema = z.object({
  /** Stable semantic key; session data refers to it. */
  id,
  title: z.string().min(1),
  summary: z.string().min(1),
  /** How the code behaved before this step. */
  before: z.string().min(1).optional(),
  /** How it behaves after. */
  after: z.string().min(1).optional(),
  labels: z.array(id).default([]),
  anchors: z.array(AnchorSchema).min(1),
  concerns: z.array(ConcernSchema).default([]),
});

export const ReviewSchema = z
  .object({
    schemaVersion: z.literal(0),
    change: z.object({
      title: z.string().min(1),
      branch: z.string().min(1),
      base: z.string().min(1),
    }),
    labels: z.array(LabelSchema),
    summary: z.array(SummaryItemSchema).min(1),
    steps: z.array(StepSchema).min(1),
  })
  .superRefine((review, ctx) => {
    const labelIds = new Set(review.labels.map((label) => label.id));
    const checkLabels = (labels: string[], path: (string | number)[]) => {
      labels.forEach((labelId, index) => {
        if (!labelIds.has(labelId)) {
          ctx.addIssue({
            code: "custom",
            message: `unknown label "${labelId}"`,
            path: [...path, index],
          });
        }
      });
    };

    review.summary.forEach((item, index) => {
      checkLabels(item.labels, ["summary", index, "labels"]);
    });

    const stepIds = new Set<string>();
    review.steps.forEach((step, index) => {
      checkLabels(step.labels, ["steps", index, "labels"]);
      step.concerns.forEach((concern, concernIndex) => {
        if (concern.anchor !== undefined && concern.anchor >= step.anchors.length) {
          ctx.addIssue({
            code: "custom",
            message: `concern points at anchor ${concern.anchor}, but the step has ${step.anchors.length}`,
            path: ["steps", index, "concerns", concernIndex, "anchor"],
          });
        }
      });
      if (stepIds.has(step.id)) {
        ctx.addIssue({
          code: "custom",
          message: `duplicate step id "${step.id}"`,
          path: ["steps", index, "id"],
        });
      }
      stepIds.add(step.id);
    });
  });

export type Label = z.infer<typeof LabelSchema>;
export type Anchor = z.infer<typeof AnchorSchema>;
export type Concern = z.infer<typeof ConcernSchema>;
export type SummaryItem = z.infer<typeof SummaryItemSchema>;
export type Step = z.infer<typeof StepSchema>;
export type Review = z.infer<typeof ReviewSchema>;
