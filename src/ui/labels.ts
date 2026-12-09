import type { Label } from "../shared/review";

/**
 * Label colors. The agent only names labels; the UI assigns each one a tone
 * from this fixed palette (warm and slate tints, see docs/design.md), in order of appearance.
 * Class names are written out in full so Tailwind can find them.
 */
export interface LabelTone {
  chip: string;
  dot: string;
}

const TONES: readonly LabelTone[] = [
  { chip: "bg-badge-blush text-ink-warm ring-accent-peach", dot: "bg-accent-coral" },
  { chip: "bg-tint-slate text-ink-slate ring-hairline-cool", dot: "bg-ink-slate" },
  { chip: "bg-surface-stone text-ink-heading ring-hairline-card", dot: "bg-graphite" },
  { chip: "bg-accent-peach text-ink-warm ring-accent-apricot", dot: "bg-accent-ember" },
  { chip: "bg-surface-mist text-ink-soft ring-hairline-filter", dot: "bg-ink-faint" },
];

export type LabelToneMap = ReadonlyMap<string, { label: Label; tone: LabelTone }>;

export function assignLabelTones(labels: readonly Label[]): LabelToneMap {
  return new Map(
    labels.map((label, index) => [
      label.id,
      { label, tone: TONES[index % TONES.length] as LabelTone },
    ]),
  );
}

/** The dot color of a step: the tone of its first label. */
export function stepDot(labelIds: readonly string[], tones: LabelToneMap): string {
  const first = labelIds[0];
  return (first && tones.get(first)?.tone.dot) || "bg-ink-faint";
}
