import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import type { Anchor, Step, TestCoverage } from "../../shared/review";
import { type BoxId, type BoxReview, openPointsText, type StepStatus } from "../../shared/session";
import { splitPath } from "../code/FileHeader";
import { LabelChip } from "../components/LabelChip";
import { ReviewSection } from "../components/ReviewSection";
import { bySeverity, SeverityChip } from "../components/SeverityChip";
import type { LabelToneMap } from "../labels";

interface StepDetailsProps {
  step: Step;
  index: number;
  total: number;
  tones: LabelToneMap;
  onOpenAnchor: (anchorIndex: number) => void;
  /** The reviewer's approval and comment for one part of this step. */
  boxReview: (box: BoxId) => BoxReview;
  onBoxReview: (box: BoxId, value: BoxReview) => void;
  /** Reviewed (green), open points (peach) or still in progress. */
  status: StepStatus;
  /** Opens the chat about a part; undefined without a server. */
  onAsk?: (box: BoxId) => void;
  /** How many questions were asked about each part. */
  questions: (box: BoxId) => number;
  /** The step navigation, kept at the bottom of the panel. */
  footer: ReactNode;
}

/** "lines 4–25", "line 4", or "all changes" when the anchor has no range. */
export function rangeText(anchor: Anchor): string {
  if (!anchor.lines) return "all changes";
  const { start, end } = anchor.lines;
  return start === end ? `line ${start}` : `lines ${start}–${end}`;
}

/** Panel colors by step state: neutral, green when reviewed, peach with open points. */
const PANEL: Record<StepStatus["state"], string> = {
  "in-progress": "border-hairline bg-surface",
  reviewed: "border-diff-add-ink/50 bg-diff-add",
  open: "border-accent-peach bg-badge-blush",
};

const FOOTER: Record<StepStatus["state"], string> = {
  "in-progress": "border-hairline bg-surface/90",
  reviewed: "border-diff-add-ink/25 bg-diff-add/90",
  open: "border-accent-peach/50 bg-badge-blush/90",
};

const VERDICTS: Record<TestCoverage["verdict"], { text: string; tone: string }> = {
  sufficient: { text: "Sufficient", tone: "bg-diff-add text-diff-add-ink" },
  insufficient: {
    text: "Insufficient",
    tone: "bg-badge-blush text-accent-ember ring-1 ring-accent-peach ring-inset",
  },
  "not-applicable": { text: "Not applicable", tone: "bg-surface-chip text-ink-muted" },
};

function VerdictBadge({ verdict }: { verdict: TestCoverage["verdict"] }) {
  const { text, tone } = VERDICTS[verdict];
  return (
    <span
      className={`inline-flex h-5 items-center rounded-sm px-1.5 font-mono text-caption font-medium ${tone}`}
    >
      {text}
    </span>
  );
}

/**
 * A step in four parts the reviewer judges one by one (What, Why, Risks,
 * Test coverage), then where its code is.
 */
export function StepDetails({
  step,
  index,
  total,
  tones,
  onOpenAnchor,
  boxReview,
  onBoxReview,
  status,
  footer,
  onAsk,
  questions,
}: StepDetailsProps) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const panel = useRef<HTMLElement>(null);
  useFitToViewport(panel);
  const boxProps = (box: BoxId) => ({
    value: boxReview(box),
    onChange: (value: BoxReview) => onBoxReview(box, value),
    onAsk: onAsk ? () => onAsk(box) : undefined,
    questions: questions(box),
  });

  return (
    <section
      ref={panel}
      aria-labelledby="step-title"
      data-state={status.state}
      className={`animate-rise rounded-xl border px-4 pt-3 transition-colors duration-500 ease-out motion-reduce:transition-none lg:sticky lg:top-[calc(var(--header-height)+1.5rem)] lg:max-h-[calc(100vh-var(--panel-top,calc(var(--header-height)+1.5rem))-1.5rem)] lg:overflow-y-auto ${
        PANEL[status.state]
      }`}
    >
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-eyebrow text-ink-muted uppercase">
        Step {pad(index + 1)} / {pad(total)}
        {status.state === "reviewed" && (
          <span className="animate-fade text-diff-add-ink">
            <span aria-hidden="true">✓ </span>Reviewed
          </span>
        )}
        {status.state === "open" && (
          <span className="animate-fade text-accent-ember">
            {openPointsText(status.openPoints)}
          </span>
        )}
        {step.labels.length > 0 && (
          <span className="flex flex-wrap gap-1 normal-case tracking-normal">
            {step.labels.map((labelId) => (
              <LabelChip key={labelId} labelId={labelId} tones={tones} size="sm" />
            ))}
          </span>
        )}
      </p>
      <h1 id="step-title" className="mt-1 text-heading-sm text-ink-heading">
        {step.title}
      </h1>

      <div className="mt-2 divide-y divide-hairline border-y border-hairline">
        <ReviewSection box="what" title="What" approveLabel="Looks good" {...boxProps("what")}>
          <p className="text-body text-ink-soft">{step.summary}</p>
          {(step.before || step.after) && (
            <dl className="mt-1.5 space-y-1">
              {step.before && (
                <div className="flex gap-2">
                  <dt className="flex w-16 shrink-0 items-center gap-1.5 self-start pt-[3px] font-mono text-eyebrow text-diff-del-ink uppercase">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full border-[1.5px] border-diff-del-ink"
                    />
                    Before
                  </dt>
                  <dd className="text-small text-ink-muted">{step.before}</dd>
                </div>
              )}
              {step.after && (
                <div className="flex gap-2">
                  <dt className="flex w-16 shrink-0 items-center gap-1.5 self-start pt-[3px] font-mono text-eyebrow text-diff-add-ink uppercase">
                    <span aria-hidden="true" className="size-2 rounded-full bg-diff-add-ink" />
                    After
                  </dt>
                  <dd className="text-small text-ink">{step.after}</dd>
                </div>
              )}
            </dl>
          )}
        </ReviewSection>

        <ReviewSection box="why" title="Why" approveLabel="Looks good" {...boxProps("why")}>
          <p className="text-body text-ink-soft">{step.why}</p>
        </ReviewSection>

        <ReviewSection
          box="risks"
          title="Risks"
          approveLabel={step.risks.length > 0 ? "Acknowledged" : "Looks good"}
          warm={step.risks.length > 0}
          {...boxProps("risks")}
        >
          {step.risks.length === 0 ? (
            <p className="text-small text-ink-muted">No risks noted.</p>
          ) : (
            <ul className="divide-y divide-accent-peach/40 rounded-lg border-l-2 border-accent-ember bg-badge-blush px-3">
              {bySeverity(step.risks).map((risk) => (
                <li key={risk.text} className="py-2">
                  <SeverityChip severity={risk.severity} />
                  <p className="mt-1 text-small text-ink-warm">{risk.text}</p>
                  {risk.anchor !== undefined && (
                    <button
                      type="button"
                      onClick={() => risk.anchor !== undefined && onOpenAnchor(risk.anchor)}
                      className="group mt-2 inline-flex items-center gap-1.5 rounded-sm text-small font-medium text-accent-ember hover:text-ink-warm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      Show the code
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-150 group-hover:translate-x-0.5"
                      >
                        →
                      </span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </ReviewSection>

        <ReviewSection
          box="tests"
          title="Test coverage"
          approveLabel="Looks good"
          badge={<VerdictBadge verdict={step.testCoverage.verdict} />}
          {...boxProps("tests")}
        >
          <p className="text-body text-ink-soft">{step.testCoverage.text}</p>
        </ReviewSection>
      </div>

      <h2 className="mt-3 font-mono text-eyebrow text-ink-muted uppercase">Affected files</h2>
      <ul className="mt-1.5 space-y-1">
        {step.anchors.map((anchor, anchorIndex) => {
          const { dir, name } = splitPath(anchor.file);
          return (
            // Anchors have no id and two can point at the same file; the list is fixed per step.
            // biome-ignore lint/suspicious/noArrayIndexKey: see the line above
            <li key={`${anchor.file}-${anchorIndex}`}>
              <button
                type="button"
                onClick={() => onOpenAnchor(anchorIndex)}
                className="group flex w-full items-baseline gap-3 rounded-md bg-surface-soft px-3 py-1.5 text-left transition-colors duration-150 hover:bg-surface-chip focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="min-w-0 flex-1 truncate font-mono text-small" title={anchor.file}>
                  <span className="text-ink-faint">{dir}</span>
                  <span className="text-ink">{name}</span>
                </span>
                <span className="shrink-0 font-mono text-caption text-ink-muted">
                  {rangeText(anchor)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* Sticks to the bottom of the panel (or of the screen, when the panel is taller). */}
      <div
        className={`sticky bottom-0 -mx-4 mt-3 rounded-b-xl border-t px-4 py-2 backdrop-blur-md transition-colors duration-500 ease-out motion-reduce:transition-none ${
          FOOTER[status.state]
        }`}
      >
        {footer}
      </div>
    </section>
  );
}

/**
 * Keeps `--panel-top` equal to the panel's distance from the top of the
 * window. The panel's height uses it, so its bottom (with the step buttons)
 * is on screen before the panel sticks below the header, too.
 */
function useFitToViewport(panel: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      element.style.setProperty("--panel-top", `${element.getBoundingClientRect().top}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [panel]);
}
