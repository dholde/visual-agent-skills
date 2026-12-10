import { useEffect, useRef, useState } from "react";
import type { Step } from "../../shared/review";
import { openPointsText, type StepState, type StepStatus } from "../../shared/session";
import { Checkmark } from "../components/Checkmark";
import { LabelChip } from "../components/LabelChip";
import { type LabelToneMap, stepDot } from "../labels";

interface StepRailProps {
  steps: readonly Step[];
  currentIndex: number;
  /** Where the reviewer stands with each step, by step id. */
  statuses: ReadonlyMap<string, StepStatus>;
  tones: LabelToneMap;
  onSelect: (stepId: string) => void;
}

/** The current step's card by state: raised, green when reviewed, peach with open points. */
const CURRENT: Record<StepState, string> = {
  "in-progress": "bg-surface shadow-ring",
  reviewed: "bg-diff-add shadow-[inset_0_0_0_1px_--alpha(var(--color-diff-add-ink)/50%)]",
  open: "bg-badge-blush shadow-[inset_0_0_0_1px_var(--color-accent-peach)]",
};

const RING_OFFSET: Record<StepState, string> = {
  "in-progress": "ring-offset-surface",
  reviewed: "ring-offset-diff-add",
  open: "ring-offset-badge-blush",
};

/**
 * All steps as a compact horizontal timeline: per step one line with the dot,
 * number, marks, labels and the line to the next step, then the title (at
 * most two lines). The current step is raised.
 */
export function StepRail({ steps, currentIndex, statuses, tones, onSelect }: StepRailProps) {
  const current = useRef<HTMLButtonElement>(null);
  const edges = useScrollEdges<HTMLElement>();
  // The state of each step when the rail appeared. A marker for that state is
  // shown without animating it again; a state reached later animates.
  const initial = useRef(new Map([...statuses].map(([id, status]) => [id, status.state])));
  useEffect(() => {
    for (const [id, state] of initial.current) {
      if (statuses.get(id)?.state !== state) initial.current.delete(id);
    }
  }, [statuses]);

  // Keep the current step visible when the rail scrolls sideways.
  useEffect(() => {
    if (currentIndex < 0) return;
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [currentIndex]);

  return (
    <nav
      ref={edges.ref}
      aria-label="Tour steps"
      className="-mx-2 overflow-x-auto px-2 pt-0.5 pb-1"
      style={{ maskImage: fadeMask(edges.left, edges.right) }}
    >
      <ol className="flex gap-1">
        {steps.map((step, index) => {
          const isCurrent = index === currentIndex;
          const isLast = index === steps.length - 1;
          const status = statuses.get(step.id) ?? { state: "in-progress", openPoints: 0 };
          const animate = initial.current.get(step.id) !== status.state;
          const surface = isCurrent ? CURRENT[status.state] : "hover:bg-surface-soft";

          return (
            <li key={step.id} className="min-w-min flex-1">
              <button
                ref={isCurrent ? current : undefined}
                type="button"
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => onSelect(step.id)}
                className={`group flex h-full w-full flex-col items-start rounded-md px-1.5 py-1 text-left transition-[background-color,box-shadow] duration-500 ease-out focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none ${surface}`}
              >
                <span className="flex w-full items-center gap-1">
                  <span
                    className={`size-2 shrink-0 rounded-full transition-transform duration-150 group-hover:scale-125 ${stepDot(step.labels, tones)} ${
                      isCurrent
                        ? `ring-2 ring-primary ring-offset-[1.5px] ${RING_OFFSET[status.state]}`
                        : ""
                    } ${index > currentIndex ? "opacity-50" : ""}`}
                  />
                  <span className="font-mono text-[11px] leading-none text-ink-faint">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {status.state === "reviewed" && (
                    <>
                      <Checkmark animate={animate} small />
                      <span className="sr-only">Reviewed</span>
                    </>
                  )}
                  {status.state === "open" && (
                    <OpenPointsMark count={status.openPoints} animate={animate} />
                  )}
                  {step.risks.length > 0 && (
                    <span title="Risks" className="font-mono text-[11px] text-accent-ember">
                      <span aria-hidden="true">⚠</span>
                      <span className="sr-only">Risks</span>
                    </span>
                  )}
                  {step.labels.map((labelId) => (
                    <LabelChip key={labelId} labelId={labelId} tones={tones} size="sm" />
                  ))}
                  {/* The line to the next step fills what the marks leave free. */}
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="-mr-3 ml-0.5 h-px min-w-2 flex-1 bg-hairline-card"
                    />
                  )}
                </span>
                <span
                  className={`mt-1 line-clamp-2 text-[11px] leading-snug ${isCurrent ? "font-medium text-ink-heading" : "text-ink-muted"}`}
                  title={step.title}
                >
                  {step.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The number of open points in a small ember circle, next to the step number. */
function OpenPointsMark({ count, animate }: { count: number; animate: boolean }) {
  return (
    <span
      title={openPointsText(count)}
      className={`grid size-[14px] place-items-center rounded-full bg-accent-ember font-mono text-[9px] leading-none font-medium text-on-primary ${
        animate ? "animate-check-pop" : ""
      }`}
    >
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{openPointsText(count)}</span>
    </span>
  );
}

const FADE = "48px";

/** A mask that fades out the edges where more steps are hidden. */
function fadeMask(left: boolean, right: boolean): string | undefined {
  if (!left && !right) return undefined;
  const start = left ? `transparent 0, black ${FADE}` : "black 0";
  const end = right ? `black calc(100% - ${FADE}), transparent 100%` : "black 100%";
  return `linear-gradient(to right, ${start}, ${end})`;
}

/** Whether an element can scroll further left or right; follows scrolling and resizing. */
function useScrollEdges<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges((old) => (old.left === left && old.right === right ? old : { left, right }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);
  return { ref, ...edges };
}
