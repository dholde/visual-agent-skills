import type { Review } from "../../shared/review";
import { LabelChip } from "../components/LabelChip";
import type { LabelToneMap } from "../labels";

interface WhatChangedProps {
  review: Review;
  tones: LabelToneMap;
}

export function WhatChanged({ review, tones }: WhatChangedProps) {
  const stepCount = (labelId: string) =>
    review.steps.filter((step) => step.labels.includes(labelId)).length;

  return (
    <section aria-labelledby="what-changed-title">
      <p className="animate-rise font-mono text-eyebrow text-ink-muted uppercase">
        {review.change.title}
      </p>
      <h1 id="what-changed-title" className="mt-3 animate-rise text-heading text-ink-display">
        What changed
      </h1>

      <ol className="mt-8 space-y-4">
        {review.summary.map((item, index) => (
          <li
            // Summary items have no id; their order is their identity.
            // biome-ignore lint/suspicious/noArrayIndexKey: static list
            key={index}
            className="flex animate-rise gap-4"
            style={{ animationDelay: `${80 + index * 60}ms` }}
          >
            <span className="w-7 shrink-0 pt-[5px] font-mono text-eyebrow text-ink-faint">
              {String(index + 1).padStart(2, "0")}
            </span>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lead text-ink-heading">
              <span>{item.text}</span>
              {item.labels.map((labelId) => (
                <LabelChip key={labelId} labelId={labelId} tones={tones} />
              ))}
            </p>
          </li>
        ))}
      </ol>

      {review.labels.length > 0 && (
        <div
          className="mt-10 animate-rise border-t border-hairline pt-6"
          style={{ animationDelay: `${120 + review.summary.length * 60}ms` }}
        >
          <h2 className="font-mono text-eyebrow text-ink-muted uppercase">Affected areas</h2>
          <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            {review.labels.map((label) => (
              <li key={label.id} className="flex items-center gap-3">
                <LabelChip labelId={label.id} tones={tones} />
                <span className="text-body text-ink-muted">
                  {label.description ?? label.name}
                  <span className="text-ink-faint">
                    {" "}
                    · {stepCount(label.id)} {stepCount(label.id) === 1 ? "step" : "steps"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
