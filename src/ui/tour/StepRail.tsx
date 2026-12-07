import { useEffect, useRef } from "react";
import type { Step } from "../../shared/review";
import { LabelChip } from "../components/LabelChip";
import { type LabelToneMap, stepDot } from "../labels";

interface StepRailProps {
  steps: readonly Step[];
  currentIndex: number;
  tones: LabelToneMap;
  onSelect: (stepId: string) => void;
}

/** All steps as a horizontal timeline; the current one is raised. */
export function StepRail({ steps, currentIndex, tones, onSelect }: StepRailProps) {
  const current = useRef<HTMLButtonElement>(null);

  // Keep the current step visible when the rail scrolls sideways.
  useEffect(() => {
    if (currentIndex < 0) return;
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [currentIndex]);

  return (
    <nav aria-label="Tour steps" className="-mx-2 overflow-x-auto px-2 pt-1 pb-3">
      <ol className="flex gap-2">
        {steps.map((step, index) => {
          const isCurrent = index === currentIndex;
          const isLast = index === steps.length - 1;

          return (
            <li key={step.id} className="relative min-w-48 flex-1">
              <button
                ref={isCurrent ? current : undefined}
                type="button"
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => onSelect(step.id)}
                className={`group flex h-full w-full flex-col items-start rounded-lg p-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary ${
                  isCurrent ? "bg-surface shadow-ring" : "hover:bg-surface-soft"
                }`}
              >
                <span
                  className={`size-3 rounded-full transition-transform duration-150 group-hover:scale-125 ${stepDot(step.labels, tones)} ${
                    isCurrent ? "ring-2 ring-primary ring-offset-2 ring-offset-surface" : ""
                  } ${index > currentIndex ? "opacity-50" : ""}`}
                />
                <span className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-caption text-ink-faint">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {step.labels.map((labelId) => (
                    <LabelChip key={labelId} labelId={labelId} tones={tones} />
                  ))}
                  {step.concerns.length > 0 && (
                    <span
                      title="Review closely"
                      className="font-mono text-caption text-accent-ember"
                    >
                      <span aria-hidden="true">⚠</span>
                      <span className="sr-only">Review closely</span>
                    </span>
                  )}
                </span>
                <span
                  className={`mt-2 text-small ${isCurrent ? "font-medium text-ink-heading" : "text-ink-muted"}`}
                >
                  {step.title}
                </span>
              </button>
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[17px] right-[-14px] left-8 h-px bg-hairline-card"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
