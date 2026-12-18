import type { ReactNode } from "react";
import type { Review, RiskSeverity } from "../../shared/review";
import type { BoxReview } from "../../shared/session";
import { ReviewSection } from "../components/ReviewSection";
import { bySeverity, moreSevere, SeverityChip } from "../components/SeverityChip";

interface RiskListProps {
  review: Review;
  onOpenStep: (stepId: string) => void;
  /** The reviewer's judgement of the change-wide risks. */
  risks: BoxReview;
  onRisks: (value: BoxReview) => void;
  /** Opens the chat about the change-wide risks; without it (no server) the option is off. */
  onAsk?: () => void;
  /** Questions asked about the change-wide risks so far. */
  questions?: number;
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
 * (judged here as one group, like a step's risks) and those of the steps,
 * each step risk with a link to its step.
 */
export function RiskList({
  review,
  onOpenStep,
  risks,
  onRisks,
  onAsk,
  questions = 0,
}: RiskListProps) {
  const changeRisks = bySeverity(review.risks);
  const stepEntries: Entry[] = bySeverity(
    review.steps.flatMap((step, index) =>
      step.risks.map((risk) => ({
        key: `${step.id}:${risk.text}`,
        severity: risk.severity,
        text: risk.text,
        source: `Step ${String(index + 1).padStart(2, "0")} · ${step.title}`,
        stepId: step.id,
      })),
    ),
  );
  const entries = [...changeRisks, ...stepEntries];
  // The change-wide risks are one judged group, placed by its most severe risk:
  // step risks more severe than that come before it, so critical risks stay on top.
  const groupSeverity = changeRisks[0]?.severity;
  const stepsBefore = groupSeverity
    ? stepEntries.filter((entry) => moreSevere(entry.severity, groupSeverity))
    : [];
  const stepsAfter = stepEntries.slice(stepsBefore.length);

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

  const stepList = (list: Entry[], border: string) =>
    list.length > 0 && (
      <ul className={`divide-y divide-hairline ${changeRisks.length > 0 ? border : ""}`}>
        {list.map((entry) => (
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
                className="group ml-auto inline-flex shrink-0 items-center gap-1 rounded-sm font-sans text-small font-medium text-accent-ember normal-case tracking-normal hover:text-ink-warm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
    );

  return (
    <div>
      <p className="mb-1 font-mono text-caption text-ink-muted">{counts}</p>
      {stepList(stepsBefore, "border-b border-hairline")}
      {changeRisks.length > 0 && (
        <ReviewSection
          box="risks"
          title="Whole change"
          approveLabel="Acknowledged"
          warm
          headingLevel={3}
          value={risks}
          onChange={onRisks}
          onAsk={onAsk}
          questions={questions}
        >
          <ul className="divide-y divide-hairline">
            {changeRisks.map((risk) => (
              <RiskItem key={risk.text} severity={risk.severity} text={risk.text} />
            ))}
          </ul>
        </ReviewSection>
      )}
      {stepList(stepsAfter, "border-t border-hairline")}
    </div>
  );
}

interface RiskItemProps {
  severity: RiskSeverity;
  source?: string;
  text: string;
  children?: ReactNode;
}

/** One risk as a compact row: severity, where it is and a link to it, then the text. */
function RiskItem({ severity, source, text, children }: RiskItemProps) {
  return (
    <li className="py-1">
      <p
        className={`flex items-center gap-2 font-mono text-eyebrow uppercase ${
          severity === "consider" ? "text-ink-muted" : "text-accent-ember"
        }`}
      >
        <SeverityChip severity={severity} />
        {source && <span className="min-w-0 truncate">{source}</span>}
        {children}
      </p>
      <p
        className={`mt-1 text-small ${severity === "consider" ? "text-ink-soft" : "text-ink-warm"}`}
      >
        {text}
      </p>
    </li>
  );
}
