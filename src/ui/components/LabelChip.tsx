import type { LabelToneMap } from "../labels";

interface LabelChipProps {
  labelId: string;
  tones: LabelToneMap;
}

export function LabelChip({ labelId, tones }: LabelChipProps) {
  const entry = tones.get(labelId);
  if (!entry) return null;

  return (
    <span
      title={entry.label.description}
      className={`inline-flex h-6 shrink-0 items-center rounded-sm px-2 font-mono text-caption font-medium ring-1 ring-inset ${entry.tone.chip}`}
    >
      {entry.label.name}
    </span>
  );
}
