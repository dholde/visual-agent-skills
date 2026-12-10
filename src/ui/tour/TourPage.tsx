import { useEffect, useState } from "react";
import type { DiffFile } from "../../shared/diff";
import type { Review } from "../../shared/review";
import {
  type BoxId,
  type BoxReview,
  boxReview,
  type ChatEntry,
  type StepReviews,
  stepStatus,
  thread,
} from "../../shared/session";
import { type Spotlight, spotlightOn } from "../components/SpotlightMark";
import type { LabelToneMap } from "../labels";
import { scrollToElement, scrollToTop } from "../scroll";
import { StepCode } from "./StepCode";
import { StepDetails } from "./StepDetails";
import { StepRail } from "./StepRail";

interface TourPageProps {
  review: Review;
  files: readonly DiffFile[];
  tones: LabelToneMap;
  stepId: string | undefined;
  onStepChange: (stepId: string) => void;
  onFinish: () => void;
  /** The reviewer's approvals and comments; kept by the app so they survive tab changes. */
  reviews: StepReviews;
  onBoxReview: (stepId: string, box: BoxId, value: BoxReview) => void;
  /** The conversation with the agent, to count the questions per part. */
  chat: readonly ChatEntry[];
  /** Opens the chat about a part; undefined without a server. */
  onAsk?: (stepId: string, box: BoxId) => void;
}

// Denser on laptop screens (13–14"), the full size from 1536px on.
const BUTTON =
  "inline-flex h-8 2xl:h-[38px] items-center gap-2 rounded-md px-3 2xl:px-4 text-small 2xl:text-button font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** The semantic tour: one step at a time, its explanation next to its code. */
export function TourPage({
  review,
  files,
  tones,
  stepId,
  onStepChange,
  onFinish,
  reviews,
  onBoxReview,
  chat,
  onAsk,
}: TourPageProps) {
  const { steps } = review;
  const found = steps.findIndex((step) => step.id === stepId);
  const index = found === -1 ? 0 : found;
  const step = steps[index];
  const previous = steps[index - 1];
  const next = steps[index + 1];
  const [spotlight, setSpotlight] = useState<(Spotlight & { stepId: string }) | undefined>();

  const openAnchor = (stepId: string, anchorIndex: number) => {
    scrollToElement(`anchor-${anchorIndex}`);
    setSpotlight({ stepId, ...spotlightOn(anchorIndex) });
  };

  const goTo = (id: string) => {
    onStepChange(id);
    scrollToTop();
  };

  // ← and → move between steps, unless focus is in a field or a control
  // (such as the tabs) already used the key.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const { target } = event;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable]")
      ) {
        return;
      }
      const to =
        event.key === "ArrowLeft" ? previous : event.key === "ArrowRight" ? next : undefined;
      if (!to) return;
      event.preventDefault();
      onStepChange(to.id);
      scrollToTop();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previous, next, onStepChange]);

  if (!step) return null;

  const statuses = new Map(steps.map((s) => [s.id, stepStatus(reviews, s.id)]));

  return (
    <div>
      <p className="font-mono text-[11px] tracking-[1.3px] text-ink-muted uppercase">
        Semantic tour
      </p>
      <div className="mt-0.5">
        <StepRail
          steps={steps}
          currentIndex={index}
          statuses={statuses}
          tones={tones}
          onSelect={goTo}
        />
      </div>

      <div
        key={step.id}
        className="mt-3 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      >
        <StepDetails
          step={step}
          index={index}
          total={steps.length}
          tones={tones}
          onOpenAnchor={(anchorIndex) => openAnchor(step.id, anchorIndex)}
          boxReview={(box) => boxReview(reviews, step.id, box)}
          onBoxReview={(box, value) => onBoxReview(step.id, box, value)}
          onAsk={onAsk ? (box) => onAsk(step.id, box) : undefined}
          questions={(box) => thread(chat, step.id, box).length}
          status={stepStatus(reviews, step.id)}
          footer={
            <nav aria-label="Step navigation" className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={!previous}
                aria-keyshortcuts="ArrowLeft"
                onClick={() => previous && goTo(previous.id)}
                className={`${BUTTON} bg-surface text-ink shadow-ring hover:bg-surface-soft disabled:pointer-events-none disabled:opacity-40`}
              >
                <span aria-hidden="true">←</span> Previous step
              </button>
              <button
                type="button"
                aria-keyshortcuts="ArrowRight"
                onClick={() => (next ? goTo(next.id) : onFinish())}
                className={`${BUTTON} group bg-primary text-on-primary hover:bg-primary-deep`}
              >
                {next ? "Next step" : "Back to overview"}
                <span
                  aria-hidden="true"
                  className="transition-transform duration-150 group-hover:translate-x-0.5"
                >
                  →
                </span>
              </button>
            </nav>
          }
        />
        <StepCode
          step={step}
          files={files}
          spotlight={spotlight?.stepId === step.id ? spotlight : undefined}
        />
      </div>
    </div>
  );
}
