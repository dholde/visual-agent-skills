import type { Anchor, Step } from "../../shared/review";
import { splitPath } from "../code/FileHeader";
import { LabelChip } from "../components/LabelChip";
import type { LabelToneMap } from "../labels";

interface StepDetailsProps {
  step: Step;
  index: number;
  total: number;
  tones: LabelToneMap;
  onOpenAnchor: (anchorIndex: number) => void;
}

/** "lines 4–25", "line 4", or "all changes" when the anchor has no range. */
export function rangeText(anchor: Anchor): string {
  if (!anchor.lines) return "all changes";
  const { start, end } = anchor.lines;
  return start === end ? `line ${start}` : `lines ${start}–${end}`;
}

/** The explanation of a step: summary, before and after, and where its code is. */
export function StepDetails({ step, index, total, tones, onOpenAnchor }: StepDetailsProps) {
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <section
      aria-labelledby="step-title"
      className="animate-rise rounded-xxl border border-hairline bg-surface p-6 sm:p-8 lg:sticky lg:top-[calc(var(--header-height)+1.5rem)] lg:max-h-[calc(100vh-var(--header-height)-4.5rem-3rem)] lg:overflow-y-auto"
    >
      <p className="font-mono text-eyebrow text-ink-muted uppercase">
        Step {pad(index + 1)} / {pad(total)}
      </p>
      <h1 id="step-title" className="mt-3 text-heading-sm text-ink-heading">
        {step.title}
      </h1>
      {step.labels.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {step.labels.map((labelId) => (
            <LabelChip key={labelId} labelId={labelId} tones={tones} />
          ))}
        </div>
      )}

      <h2 className="mt-8 font-mono text-eyebrow text-ink-muted uppercase">Summary</h2>
      <p className="mt-2 text-body text-ink-soft">{step.summary}</p>

      {step.concerns.map((concern) => (
        <aside
          key={concern.text}
          aria-label="Review closely"
          className="mt-6 rounded-lg border-l-2 border-accent-ember bg-badge-blush px-4 py-3"
        >
          <p className="flex items-center gap-2 font-mono text-eyebrow text-accent-ember uppercase">
            <span aria-hidden="true">⚠</span>
            Review closely
          </p>
          <p className="mt-2 text-small text-ink-plan-core">{concern.text}</p>
          {concern.anchor !== undefined && (
            <button
              type="button"
              onClick={() => concern.anchor !== undefined && onOpenAnchor(concern.anchor)}
              className="group mt-3 inline-flex items-center gap-1.5 rounded-sm text-small font-medium text-accent-ember hover:text-ink-plan-core focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
        </aside>
      ))}

      {(step.before || step.after) && (
        <dl className="mt-8 space-y-5">
          {step.before && (
            <div className="relative pl-7">
              <span
                aria-hidden="true"
                className="absolute top-1.5 left-0 size-[11px] rounded-full border-2 border-diff-del-ink bg-surface"
              />
              <dt className="font-mono text-eyebrow text-diff-del-ink uppercase">Before</dt>
              <dd className="mt-1 text-body text-ink-muted">{step.before}</dd>
            </div>
          )}
          {step.after && (
            <div className="relative pl-7">
              <span
                aria-hidden="true"
                className="absolute top-1.5 left-0 size-[11px] rounded-full bg-diff-add-ink"
              />
              <dt className="font-mono text-eyebrow text-diff-add-ink uppercase">After</dt>
              <dd className="mt-1 text-body text-ink">{step.after}</dd>
            </div>
          )}
        </dl>
      )}

      <h2 className="mt-8 font-mono text-eyebrow text-ink-muted uppercase">Affected files</h2>
      <ul className="mt-3 space-y-1">
        {step.anchors.map((anchor, anchorIndex) => {
          const { dir, name } = splitPath(anchor.file);
          return (
            // Anchors have no id and two can point at the same file; the list is fixed per step.
            // biome-ignore lint/suspicious/noArrayIndexKey: see the line above
            <li key={`${anchor.file}-${anchorIndex}`}>
              <button
                type="button"
                onClick={() => onOpenAnchor(anchorIndex)}
                className="group flex w-full items-baseline gap-3 rounded-md bg-surface-soft px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-chip focus-visible:outline-2 focus-visible:outline-primary"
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
    </section>
  );
}
