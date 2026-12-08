import type { ReactNode } from "react";
import type { Review } from "../../shared/review";
import { LabelChip } from "../components/LabelChip";
import type { LabelToneMap } from "../labels";
import { RiskList } from "./RiskList";

interface ChangeOverviewProps {
  review: Review;
  tones: LabelToneMap;
  onOpenStep: (stepId: string) => void;
}

/** The top of the overview: title, then Summary, Motivation, What changed, Risks and Affected areas. */
export function ChangeOverview({ review, tones, onOpenStep }: ChangeOverviewProps) {
  const additions = review.files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = review.files.reduce((sum, file) => sum + file.deletions, 0);
  const stepCount = (labelId: string) =>
    review.steps.filter((step) => step.labels.includes(labelId)).length;

  return (
    <div>
      <div className="animate-rise">
        <p className="font-mono text-eyebrow text-ink-muted uppercase">
          Review by {review.author.agent} · {review.files.length}{" "}
          {review.files.length === 1 ? "file" : "files"} ·{" "}
          <span className="text-diff-add-ink">+{additions}</span>{" "}
          <span className="text-diff-del-ink">−{deletions}</span>
        </p>
        <h1 className="mt-3 text-heading text-ink-display">{review.title}</h1>
      </div>

      <div className="mt-10 space-y-8">
        <Row id="summary-title" title="Summary" delay={60}>
          <p className="text-lead text-ink-heading">{review.summary}</p>
        </Row>

        <Row id="motivation-title" title="Motivation" delay={120}>
          <p className="text-lead text-ink-soft">{review.motivation.text}</p>
          {review.motivation.inferred && (
            <p className="mt-3 inline-flex rounded-sm bg-surface-soft px-2 py-0.5 font-mono text-caption text-ink-muted">
              Inferred from the code, not stated in the PR or commits
            </p>
          )}
        </Row>

        <Row id="what-changed-title" title="What changed" delay={180}>
          <ol className="space-y-4">
            {review.changes.map((item, index) => (
              <li
                // Change items have no id; their order is their identity.
                // biome-ignore lint/suspicious/noArrayIndexKey: static list
                key={index}
                className="flex gap-4"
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
        </Row>

        <Row id="risks-title" title="Risks" delay={240}>
          <RiskList review={review} onOpenStep={onOpenStep} />
        </Row>

        {review.labels.length > 0 && (
          <Row id="areas-title" title="Affected areas" delay={300}>
            <ul className="flex flex-wrap gap-x-8 gap-y-3">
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
          </Row>
        )}
      </div>
    </div>
  );
}

interface RowProps {
  id: string;
  title: string;
  delay: number;
  children: ReactNode;
}

/** One labeled part of the overview: its name on a separator line, the content below. */
function Row({ id, title, delay, children }: RowProps) {
  return (
    <section aria-labelledby={id} className="animate-rise" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-4">
        <h2 id={id} className="shrink-0 font-mono text-eyebrow text-ink-muted uppercase">
          {title}
        </h2>
        <span aria-hidden="true" className="h-px flex-1 bg-hairline" />
      </div>
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}
