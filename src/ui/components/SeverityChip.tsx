import type { RiskSeverity } from "../../shared/review";

const STYLES: Record<RiskSeverity, { label: string; tone: string }> = {
  critical: { label: "Critical", tone: "bg-accent-ember text-on-primary" },
  required: {
    label: "Required",
    tone: "bg-surface text-accent-ember ring-1 ring-accent-peach ring-inset",
  },
  consider: { label: "Consider", tone: "bg-surface-chip text-ink-muted" },
};

/** How much a risk matters: critical (must fix), required (should fix), consider (optional). */
export function SeverityChip({ severity }: { severity: RiskSeverity }) {
  const { label, tone } = STYLES[severity];
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 font-mono text-caption font-medium normal-case tracking-normal ${tone}`}
    >
      {label}
    </span>
  );
}

/** Sorts risks most severe first, keeping the order within a severity. */
export function bySeverity<T extends { severity: RiskSeverity }>(risks: readonly T[]): T[] {
  const rank: Record<RiskSeverity, number> = { critical: 0, required: 1, consider: 2 };
  return [...risks].sort((a, b) => rank[a.severity] - rank[b.severity]);
}
