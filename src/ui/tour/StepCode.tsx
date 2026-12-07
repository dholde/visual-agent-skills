import { anchorProblem, type DiffFile, findFile, sliceAnchor } from "../../shared/diff";
import type { Anchor, Step } from "../../shared/review";
import { DiffLines } from "../code/DiffLines";
import { FileHeader } from "../code/FileHeader";
import { useHighlight } from "../code/useHighlight";
import { RiskBadge } from "../components/RiskBadge";
import { type Spotlight, SpotlightMark } from "../components/SpotlightMark";
import { rangeText } from "./StepDetails";

interface StepCodeProps {
  step: Step;
  files: readonly DiffFile[];
  spotlight: Spotlight | undefined;
}

/** The code of a step: one block per anchor, each with its note. */
export function StepCode({ step, files, spotlight }: StepCodeProps) {
  return (
    <div className="space-y-6">
      {step.anchors.map((anchor, index) => (
        <AnchorBlock
          // Anchors have no id and two can point at the same file; the list is fixed per step.
          // biome-ignore lint/suspicious/noArrayIndexKey: see the line above
          key={`${anchor.file}-${index}`}
          id={`anchor-${index}`}
          anchor={anchor}
          files={files}
          delay={80 + index * 60}
          spotlightKey={spotlight?.index === index ? spotlight.key : undefined}
          flagged={step.risks.some((risk) => risk.anchor === index)}
          critical={step.risks.some(
            (risk) => risk.anchor === index && risk.severity === "critical",
          )}
        />
      ))}
    </div>
  );
}

interface AnchorBlockProps {
  id: string;
  anchor: Anchor;
  files: readonly DiffFile[];
  delay: number;
  /** Set while this block is highlighted. */
  spotlightKey: number | undefined;
  /** A risk of the step points at this block. */
  flagged: boolean;
  /** One of those risks is critical. */
  critical: boolean;
}

function AnchorBlock({
  id,
  anchor,
  files,
  delay,
  spotlightKey,
  flagged,
  critical,
}: AnchorBlockProps) {
  const file = findFile(files, anchor.file);
  const tokens = useHighlight(file);
  const problem = anchorProblem(anchor, files);
  const rows = file && !problem ? sliceAnchor(file, anchor) : [];

  return (
    <article
      id={id}
      tabIndex={-1}
      aria-label={`${anchor.file}, ${rangeText(anchor)}`}
      className="relative animate-rise overflow-hidden rounded-xl border border-hairline bg-surface focus-visible:outline-2 focus-visible:outline-primary"
      style={{ animationDelay: `${delay}ms` }}
    >
      <SpotlightMark spotlightKey={spotlightKey} />
      {file ? (
        <FileHeader
          file={file}
          detail={rangeText(anchor)}
          aside={flagged ? <RiskBadge critical={critical} /> : undefined}
        />
      ) : (
        <div className="border-b border-hairline px-4 py-3 font-mono text-small text-ink">
          {anchor.file}
        </div>
      )}
      <p className="border-b border-hairline px-4 py-3 text-small text-ink-soft">{anchor.note}</p>
      {problem ? (
        <p
          role="note"
          className="m-4 rounded-md bg-badge-blush px-3 py-2 text-small text-ink-plan-core"
        >
          This code can't be shown: {problem}.
        </p>
      ) : file?.status === "binary" ? (
        <p className="px-4 py-3 text-small text-ink-muted">Binary file, not shown.</p>
      ) : (
        <DiffLines rows={rows} tokens={tokens} />
      )}
    </article>
  );
}
