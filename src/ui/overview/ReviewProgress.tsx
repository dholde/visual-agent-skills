import { useState } from "react";
import type { Review } from "../../shared/review";
import {
  BOX_IDS,
  type BoxReview,
  boxReview,
  type ChatEntry,
  openPointsText,
  progress,
  type StepReviews,
  stepStatus,
} from "../../shared/session";

interface ReviewProgressProps {
  review: Review;
  reviews: StepReviews;
  risks: BoxReview;
  chat: readonly ChatEntry[];
  /** When the review was sent to the agent, if it was and nothing changed since. */
  finishedAt: string | undefined;
  /** Sends the review to the agent; undefined without a server. */
  onFinish?: () => Promise<void>;
}

const SEGMENT = {
  reviewed: "bg-diff-add-ink",
  open: "bg-accent-ember",
  "in-progress": "bg-hairline-card",
} as const;

/**
 * Where the reviewer stands, and the final action: sending the review back
 * to the agent (docs/decisions.md #37).
 */
export function ReviewProgress({
  review,
  reviews,
  risks,
  chat,
  finishedAt,
  onFinish,
}: ReviewProgressProps) {
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const done = progress(review, reviews, risks);

  const notes =
    review.steps.reduce(
      (sum, step) =>
        sum +
        BOX_IDS.filter((box) => {
          const value = boxReview(reviews, step.id, box);
          return value.checked && value.comment.trim() !== "";
        }).length,
      0,
    ) + (review.risks.length > 0 && risks.checked && risks.comment.trim() !== "" ? 1 : 0);
  const unanswered = chat.filter((entry) => entry.answer === undefined).length;

  const finish = async () => {
    if (!onFinish) return;
    setSending(true);
    setError(undefined);
    try {
      await onFinish();
      setConfirming(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSending(false);
    }
  };

  const blocked = !onFinish
    ? "Finishing needs the review server (vr serve)."
    : !done.complete
      ? review.risks.length > 0
        ? "Review every step and the risks of the whole change first: approve each part or leave a comment."
        : "Review every step first: approve each part or leave a comment."
      : undefined;

  return (
    <section
      aria-labelledby="progress-title"
      className="animate-rise rounded-xl border border-hairline bg-surface px-4 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="progress-title" className="font-mono text-eyebrow text-ink-muted uppercase">
          Your review
        </h2>
        <p className="text-body text-ink-heading">
          {done.reviewed} of {done.total} steps reviewed
          {done.openPoints > 0 && (
            <span className="text-accent-ember"> · {openPointsText(done.openPoints)}</span>
          )}
        </p>
        <ol aria-hidden="true" className="flex w-48 gap-1">
          {review.steps.map((step) => (
            <li
              key={step.id}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${SEGMENT[stepStatus(reviews, step.id).state]}`}
            />
          ))}
        </ol>
        {blocked && !finishedAt && done.total > 0 && (
          <p className="min-w-0 flex-1 text-small text-ink-faint">{blocked}</p>
        )}

        {finishedAt ? (
          <p className="ml-auto animate-fade font-medium text-diff-add-ink text-small">
            <span aria-hidden="true">✓ </span>Review sent to the agent
          </p>
        ) : (
          <button
            type="button"
            disabled={blocked !== undefined || confirming}
            title={blocked}
            onClick={() => setConfirming(true)}
            className="ml-auto inline-flex h-8 items-center rounded-md bg-primary px-3 text-button font-medium text-on-primary transition-colors duration-150 hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            Finish review
          </button>
        )}
      </div>

      {confirming && !finishedAt && (
        <fieldset
          aria-label="Send the review"
          className="mt-4 animate-fade border-t border-hairline pt-4"
        >
          <p className="text-small text-ink-soft">
            The agent gets {openPointsText(done.openPoints)}, {notes}{" "}
            {notes === 1 ? "note" : "notes"} on approved parts and {unanswered} unanswered{" "}
            {unanswered === 1 ? "question" : "questions"}, and then deals with them.
          </p>
          {error && (
            <p role="alert" className="mt-2 text-small text-accent-ember">
              {error}
            </p>
          )}
          <div className="mt-3 flex gap-3">
            <button
              type="button"
              disabled={sending}
              onClick={() => void finish()}
              className="inline-flex h-[34px] items-center rounded-md bg-primary px-4 text-button font-medium text-on-primary hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
            >
              Send to the agent
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="inline-flex h-[34px] items-center rounded-md bg-surface px-4 text-button font-medium text-ink shadow-ring hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Cancel
            </button>
          </div>
        </fieldset>
      )}
    </section>
  );
}
