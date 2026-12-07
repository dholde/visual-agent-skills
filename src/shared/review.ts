import { z } from "zod";

/**
 * Review data format, version 0 (draft).
 *
 * The shape of `review.json` that an agent writes and the UI reads. It only
 * covers what the overview page needs; code anchors, the diagram and session
 * data come later. See docs/decisions.md.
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

export const StepSchema = z.object({
  /** Stable semantic key; session data refers to it. */
  id,
  title: z.string().min(1),
  summary: z.string().min(1),
  labels: z.array(id).default([]),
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
export type SummaryItem = z.infer<typeof SummaryItemSchema>;
export type Step = z.infer<typeof StepSchema>;
export type Review = z.infer<typeof ReviewSchema>;
