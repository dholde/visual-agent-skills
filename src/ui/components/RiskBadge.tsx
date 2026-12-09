/**
 * Marks a step or code block with a risk the agent found. Warm colors
 * from the palette (docs/design.md); a critical risk is shown solid so it stands out.
 */
export function RiskBadge({ count, critical = false }: { count?: number; critical?: boolean }) {
  const noun = count && count > 1 ? `Risks · ${count}` : "Risk";
  const label = critical ? `Critical ${noun.toLowerCase()}` : noun;
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-sm px-2 font-mono text-caption font-medium ${
        critical
          ? "bg-accent-ember text-on-primary"
          : "bg-badge-blush text-accent-ember ring-1 ring-accent-peach ring-inset"
      }`}
    >
      <span aria-hidden="true">⚠</span>
      {label}
    </span>
  );
}
