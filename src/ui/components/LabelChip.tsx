import type { LabelToneMap } from "../labels";

interface LabelChipProps {
  labelId: string;
  tones: LabelToneMap;
  /** "sm" for dense places such as the tour's step timeline. */
  size?: "md" | "sm";
}

const SIZES = {
  md: "h-6 px-2 text-caption",
  sm: "h-[18px] px-1.5 text-caption leading-none",
};

export function LabelChip({ labelId, tones, size = "md" }: LabelChipProps) {
  const entry = tones.get(labelId);
  if (!entry) return null;

  return (
    <span
      title={entry.label.description}
      className={`inline-flex shrink-0 items-center rounded-sm font-mono font-medium ring-1 ring-inset ${SIZES[size]} ${entry.tone.chip}`}
    >
      {entry.label.name}
    </span>
  );
}
