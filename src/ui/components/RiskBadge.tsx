/**
 * Marks a step or code block with a risk the agent found. Warm colors
 * from DESIGN.md: noticeable without looking like an error.
 */
export function RiskBadge({ count }: { count?: number }) {
  const label = count && count > 1 ? `Risks · ${count}` : "Risk";
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-sm bg-badge-blush px-2 font-mono text-caption font-medium text-accent-ember ring-1 ring-accent-peach ring-inset">
      <span aria-hidden="true">⚠</span>
      {label}
    </span>
  );
}
