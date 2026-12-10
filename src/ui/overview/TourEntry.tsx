import type { Review } from "../../shared/review";
import { LabelChip } from "../components/LabelChip";
import { RiskBadge } from "../components/RiskBadge";
import { type LabelToneMap, stepDot } from "../labels";

interface TourEntryProps {
  review: Review;
  tones: LabelToneMap;
  onOpenStep: (stepId: string) => void;
}

/** Entry to the semantic tour: the planned steps as a vertical timeline. */
export function TourEntry({ review, tones, onOpenStep }: TourEntryProps) {
  const { steps } = review;
  const firstStep = steps[0];

  return (
    <section
      aria-labelledby="tour-title"
      className="animate-rise rounded-xxl border border-hairline bg-surface p-4 sm:p-5"
      style={{ animationDelay: "160ms" }}
    >
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-eyebrow text-ink-muted uppercase">
            Semantic tour · {steps.length} {steps.length === 1 ? "step" : "steps"}
          </p>
          <h2 id="tour-title" className="mt-1 text-heading-sm text-ink-heading">
            Start the semantic tour
          </h2>
        </div>
        {firstStep && (
          <button
            type="button"
            onClick={() => onOpenStep(firstStep.id)}
            className="group inline-flex h-[38px] items-center gap-2 rounded-md bg-primary px-4 text-button font-medium text-on-primary transition-colors duration-150 hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Start tour
            <span
              aria-hidden="true"
              className="transition-transform duration-150 group-hover:translate-x-0.5"
            >
              →
            </span>
          </button>
        )}
      </div>

      <ol className="mt-3">
        {steps.map((step, index) => {
          const dot = stepDot(step.labels, tones);
          const isLast = index === steps.length - 1;

          return (
            <li
              key={step.id}
              className="relative animate-rise"
              style={{ animationDelay: `${240 + index * 70}ms` }}
            >
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="absolute top-7 left-6 h-[calc(100%-16px)] w-px -translate-x-1/2 bg-hairline"
                />
              )}
              <button
                type="button"
                onClick={() => onOpenStep(step.id)}
                className="group grid w-full grid-cols-[24px_1fr_auto] gap-x-3 rounded-lg px-3 py-1.5 text-left transition-colors duration-150 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="flex justify-center pt-1.5">
                  <span
                    className={`size-3 rounded-full ring-4 ring-surface transition-transform duration-150 group-hover:scale-125 group-hover:ring-surface-soft ${dot}`}
                  />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-caption text-ink-faint">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {step.labels.map((labelId) => (
                      <LabelChip key={labelId} labelId={labelId} tones={tones} />
                    ))}
                    <span className="text-body font-medium text-ink-heading">{step.title}</span>
                    {step.risks.length > 0 && (
                      <RiskBadge
                        count={step.risks.length}
                        critical={step.risks.some((risk) => risk.severity === "critical")}
                      />
                    )}
                  </span>
                  <span className="mt-0.5 block max-w-2xl text-small text-ink-muted">
                    {step.summary}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="self-center pr-1 text-primary opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                >
                  →
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
