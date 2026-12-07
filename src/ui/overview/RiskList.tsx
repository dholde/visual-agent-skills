import type { ReactNode } from "react";
import type { Review } from "../../shared/review";

interface RiskListProps {
  review: Review;
  onOpenStep: (stepId: string) => void;
}

/**
 * Every risk of the review: first the ones of the whole change, then the
 * risks of the steps, each with a link to its step.
 */
export function RiskList({ review, onOpenStep }: RiskListProps) {
  const stepRisks = review.steps.flatMap((step, index) =>
    step.risks.map((risk) => ({ step, number: index + 1, text: risk.text })),
  );

  if (review.risks.length === 0 && stepRisks.length === 0) {
    return <p className="pt-0.5 text-body text-ink-muted">The agent noted no risks.</p>;
  }

  return (
    <ul className="space-y-3">
      {review.risks.map((risk) => (
        <RiskItem key={risk.text} source="Whole change" text={risk.text} />
      ))}
      {stepRisks.map(({ step, number, text }) => (
        <RiskItem
          key={`${step.id}:${text}`}
          source={`Step ${String(number).padStart(2, "0")} · ${step.title}`}
          text={text}
        >
          <button
            type="button"
            onClick={() => onOpenStep(step.id)}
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
        </RiskItem>
      ))}
    </ul>
  );
}

interface RiskItemProps {
  source: string;
  text: string;
  children?: ReactNode;
}

/** One risk, in the same warm box as the risks of a step in the tour. */
function RiskItem({ source, text, children }: RiskItemProps) {
  return (
    <li className="rounded-lg border-l-2 border-accent-ember bg-badge-blush px-4 py-3">
      <p className="flex items-center gap-2 font-mono text-eyebrow text-accent-ember uppercase">
        <span aria-hidden="true">⚠</span>
        {source}
      </p>
      <p className="mt-2 text-small text-ink-plan-core">{text}</p>
      {children}
    </li>
  );
}
