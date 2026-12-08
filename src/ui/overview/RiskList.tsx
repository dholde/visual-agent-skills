import type { ReactNode } from "react";
import type { Review, RiskSeverity } from "../../shared/review";
import { bySeverity, SeverityChip } from "../components/SeverityChip";

interface RiskListProps {
  review: Review;
  onOpenStep: (stepId: string) => void;
}

interface Entry {
  key: string;
  severity: RiskSeverity;
  text: string;
  source: string;
  stepId?: string;
}

/**
 * Every risk of the review, most severe first: the risks of the whole change
 * and those of the steps, each step risk with a link to its step.
 */
export function RiskList({ review, onOpenStep }: RiskListProps) {
  const entries: Entry[] = bySeverity([
    ...review.risks.map((risk) => ({
      key: `change:${risk.text}`,
      severity: risk.severity,
      text: risk.text,
      source: "Whole change",
    })),
    ...review.steps.flatMap((step, index) =>
      step.risks.map((risk) => ({
        key: `${step.id}:${risk.text}`,
        severity: risk.severity,
        text: risk.text,
        source: `Step ${String(index + 1).padStart(2, "0")} · ${step.title}`,
        stepId: step.id,
      })),
    ),
  ]);

  if (entries.length === 0) {
    return <p className="pt-0.5 text-body text-ink-muted">The agent noted no risks.</p>;
  }

  const count = (severity: RiskSeverity) => entries.filter((e) => e.severity === severity).length;
  const counts = (
    [
      ["critical", "critical"],
      ["required", "required"],
      ["consider", "to consider"],
    ] as const
  )
    .filter(([severity]) => count(severity) > 0)
    .map(([severity, word]) => `${count(severity)} ${word}`)
    .join(" · ");

  return (
    <div>
      <p className="mb-3 pt-0.5 font-mono text-caption text-ink-muted">{counts}</p>
      <ul className="space-y-3">
        {entries.map((entry) => (
          <RiskItem
            key={entry.key}
            severity={entry.severity}
            source={entry.source}
            text={entry.text}
          >
            {entry.stepId && (
              <button
                type="button"
                onClick={() => entry.stepId && onOpenStep(entry.stepId)}
                className="group mt-3 inline-flex items-center gap-1.5 rounded-sm text-small font-medium text-accent-ember hover:text-ink-plan-core focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Open the step
                <span
                  aria-hidden="true"
                  className="transition-transform duration-150 group-hover:translate-x-0.5"
                >
                  →
                </span>
              </button>
            )}
          </RiskItem>
        ))}
      </ul>
    </div>
  );
}

interface RiskItemProps {
  severity: RiskSeverity;
  source: string;
  text: string;
  children?: ReactNode;
}

/** One risk, in the same warm box as the risks of a step in the tour. */
function RiskItem({ severity, source, text, children }: RiskItemProps) {
  return (
    <li
      className={`rounded-lg border-l-2 px-4 py-3 ${
        severity === "consider"
          ? "border-y border-r border-hairline border-l-hairline-card bg-surface"
          : "border-accent-ember bg-badge-blush"
      }`}
    >
      <p
        className={`flex flex-wrap items-center gap-2 font-mono text-eyebrow uppercase ${
          severity === "consider" ? "text-ink-muted" : "text-accent-ember"
        }`}
      >
        <SeverityChip severity={severity} />
        {source}
      </p>
      <p className="mt-2 text-small text-ink-plan-core">{text}</p>
      {children}
    </li>
  );
}
