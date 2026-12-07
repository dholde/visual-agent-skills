import type { CSSProperties } from "react";
import type { DiffLine, DiffRow, Hunk } from "../../shared/diff";
import type { CodeToken, LineTokens } from "./highlight";

interface DiffLinesProps {
  rows: readonly DiffRow[];
  /** Syntax colors; null shows plain text. */
  tokens: LineTokens | null;
}

const ROW_TINT: Record<DiffLine["kind"], string> = {
  add: "bg-diff-add",
  del: "bg-diff-del",
  context: "",
};

const GUTTER_TINT: Record<DiffLine["kind"], string> = {
  add: "bg-diff-add-gutter text-diff-add-ink/70",
  del: "bg-diff-del-gutter text-diff-del-ink/70",
  context: "text-ink-faint",
};

const MARKER: Record<DiffLine["kind"], { sign: string; className: string; label: string }> = {
  add: { sign: "+", className: "text-diff-add-ink", label: "added" },
  del: { sign: "−", className: "text-diff-del-ink", label: "removed" },
  context: { sign: "", className: "", label: "" },
};

/** One-column diff: old and new line numbers, a +/− marker and the code. */
export function DiffLines({ rows, tokens }: DiffLinesProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse font-mono text-small">
        <tbody>
          {rows.map((row, index) => {
            const key = `${row.type}-${index}`;
            if (row.type === "hunk") return <HunkRow key={key} hunk={row.hunk} />;
            if (row.type === "gap") return <GapRow key={key} />;
            return <LineRow key={key} line={row.line} tokens={tokens?.get(row.line)} />;
          })}
        </tbody>
      </table>
    </div>
  );
}

function LineRow({ line, tokens }: { line: DiffLine; tokens: CodeToken[] | undefined }) {
  const marker = MARKER[line.kind];
  const gutter = `w-px select-none text-right align-top tabular-nums ${GUTTER_TINT[line.kind]}`;

  return (
    <tr className={ROW_TINT[line.kind]}>
      <td className={`${gutter} pr-3 pl-4`}>{line.oldNo ?? ""}</td>
      <td className={`${gutter} px-3`}>{line.newNo ?? ""}</td>
      <td className={`w-px select-none pl-3 align-top ${marker.className}`}>
        {marker.sign}
        {marker.label && <span className="sr-only">{marker.label}</span>}
      </td>
      <td className="pr-6 pl-2 align-top whitespace-pre text-ink">
        {tokens
          ? tokens.map((token) => (
              <span key={token.offset} style={token.style as CSSProperties | undefined}>
                {token.content}
              </span>
            ))
          : line.text}
        {line.noNewline && (
          <span className="ml-2 font-sans text-caption text-ink-faint">no newline at end</span>
        )}
      </td>
    </tr>
  );
}

function HunkRow({ hunk }: { hunk: Hunk }) {
  return (
    <tr className="bg-surface-soft text-ink-faint">
      <td colSpan={3} className="select-none py-1 pr-3 pl-4 text-right">
        <span aria-hidden="true">⋯</span>
      </td>
      <td className="py-1 pr-6 pl-2 whitespace-pre">
        <span className="sr-only">Lines {hunk.newStart} and following</span>
        {hunk.section ?? ""}
      </td>
    </tr>
  );
}

function GapRow() {
  return (
    <tr className="bg-surface-soft text-ink-faint">
      <td colSpan={4} className="select-none py-1 pl-4 font-sans text-caption">
        <span aria-hidden="true">⋯ </span>unchanged lines hidden
      </td>
    </tr>
  );
}
