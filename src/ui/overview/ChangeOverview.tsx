import type { ReactNode } from "react";
import type { Review } from "../../shared/review";
import type { BoxReview } from "../../shared/session";
import { LabelChip } from "../components/LabelChip";
import type { LabelToneMap } from "../labels";
import { RiskList } from "./RiskList";

interface ChangeOverviewProps {
  review: Review;
  tones: LabelToneMap;
  onOpenStep: (stepId: string) => void;
  risks: BoxReview;
  onRisks: (value: BoxReview) => void;
  onAskRisks?: () => void;
  riskQuestions?: number;
}

/**
 * The top of the overview: the title, then a 2×2 grid of tiles: Summary,
 * Motivation; What changed with Affected areas, Risks.
 */
export function ChangeOverview({
  review,
  tones,
  onOpenStep,
  risks,
  onRisks,
  onAskRisks,
  riskQuestions,
}: ChangeOverviewProps) {
  const additions = review.files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = review.files.reduce((sum, file) => sum + file.deletions, 0);
  const stepCount = (labelId: string) =>
    review.steps.filter((step) => step.labels.includes(labelId)).length;

  return (
    <div>
      <div className="animate-rise">
        <p className="font-mono text-eyebrow text-ink-muted uppercase">
          {review.files.length} {review.files.length === 1 ? "file" : "files"} ·{" "}
          <span className="text-diff-add-ink">+{additions}</span>{" "}
          <span className="text-diff-del-ink">−{deletions}</span>
        </p>
        <h1 className="mt-1.5 text-heading text-ink-display">{review.title}</h1>
      </div>

      <div className="mt-3 grid gap-2 lg:grid-cols-2">
        <Card>
          <Row id="summary-title" title="Summary" delay={60}>
            <p className="text-body text-ink-heading">{review.summary}</p>
          </Row>
        </Card>

        <Card>
          <Row id="motivation-title" title="Motivation" delay={120}>
            <p className="text-body text-ink-soft">{review.motivation.text}</p>
            {review.motivation.inferred && (
              <p className="mt-1.5 inline-flex rounded-sm bg-surface-soft px-2 py-0.5 font-mono text-caption text-ink-muted">
                Inferred from the code, not stated in the PR or commits
              </p>
            )}
          </Row>
        </Card>

        <Card>
          <Row id="what-changed-title" title="What changed" delay={180}>
            <ol className="space-y-1">
              {review.changes.map((item, index) => (
                <li
                  // Change items have no id; their order is their identity.
                  // biome-ignore lint/suspicious/noArrayIndexKey: static list
                  key={index}
                  className="flex gap-2"
                >
                  <span className="w-5 shrink-0 pt-[3px] font-mono text-eyebrow text-ink-faint">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <p className="text-body text-ink-heading">
                    {item.text}
                    {item.labels.map((labelId) => (
                      <span key={labelId} className="ml-2 inline-block align-[1px]">
                        <LabelChip labelId={labelId} tones={tones} size="sm" />
                      </span>
                    ))}
                  </p>
                </li>
              ))}
            </ol>
          </Row>

          {review.labels.length > 0 && (
            <Row id="areas-title" title="Affected areas" delay={240}>
              <ul className="space-y-1">
                {review.labels.map((label) => (
                  <li key={label.id} className="flex items-start gap-2">
                    {/* As tall as one line of text-small, so the chip centres on the first line. */}
                    <span className="flex h-[17px] shrink-0 items-center">
                      <LabelChip labelId={label.id} tones={tones} size="sm" />
                    </span>
                    <span className="min-w-0 text-small text-ink-muted">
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
        </Card>

        <Card>
          <Row id="risks-title" title="Risks" delay={300}>
            <RiskList
              review={review}
              onOpenStep={onOpenStep}
              risks={risks}
              onRisks={onRisks}
              onAsk={onAskRisks}
              questions={riskQuestions}
            />
          </Row>
        </Card>
      </div>
    </div>
  );
}

/** One tile of the overview's grid. */
function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`space-y-3 rounded-xl border border-hairline bg-surface px-4 py-2.5 ${className}`}
    >
      {children}
    </div>
  );
}

interface RowProps {
  id: string;
  title: string;
  delay: number;
  children: ReactNode;
}

/** One labeled part of a tile: its name, the content below. */
function Row({ id, title, delay, children }: RowProps) {
  return (
    <section aria-labelledby={id} className="animate-rise" style={{ animationDelay: `${delay}ms` }}>
      <h2 id={id} className="font-mono text-eyebrow text-ink-muted uppercase">
        {title}
      </h2>
      <div className="mt-1.5 min-w-0">{children}</div>
    </section>
  );
}
