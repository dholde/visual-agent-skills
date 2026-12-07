import type { ReactNode } from "react";
import type { DiffFile, FileStatus } from "../../shared/diff";

const STATUS: Record<FileStatus, { label: string; className: string }> = {
  added: { label: "Added", className: "bg-diff-add text-diff-add-ink ring-diff-add-gutter" },
  modified: { label: "Modified", className: "bg-surface-chip text-ink-soft ring-hairline-chip" },
  deleted: { label: "Deleted", className: "bg-diff-del text-diff-del-ink ring-diff-del-gutter" },
  renamed: { label: "Renamed", className: "bg-plan-pro text-ink-plan-pro ring-hairline-cool" },
  binary: { label: "Binary", className: "bg-surface-mist text-ink-soft ring-hairline-filter" },
};

/** Splits a path into its folder (with trailing slash) and file name. */
export function splitPath(path: string): { dir: string; name: string } {
  const cut = path.lastIndexOf("/") + 1;
  return { dir: path.slice(0, cut), name: path.slice(cut) };
}

export function StatusBadge({ status }: { status: FileStatus }) {
  const { label, className } = STATUS[status];
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 font-mono text-caption font-medium uppercase ring-1 ring-inset ${className}`}
    >
      {label}
    </span>
  );
}

export function ChangeCounts({ file }: { file: DiffFile }) {
  return (
    <span className="shrink-0 font-mono text-caption tabular-nums">
      <span className="text-diff-add-ink">+{file.additions}</span>{" "}
      <span className="text-diff-del-ink">−{file.deletions}</span>
    </span>
  );
}

interface FileHeaderProps {
  file: DiffFile;
  /** Extra text after the path, e.g. a line range. */
  detail?: string;
  /** Shown at the right end. */
  aside?: ReactNode;
}

/** The bar above a file's code: status, path and counts. */
export function FileHeader({ file, detail, aside }: FileHeaderProps) {
  const { dir, name } = splitPath(file.path);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline px-4 py-3">
      <StatusBadge status={file.status} />
      <span className="min-w-0 truncate font-mono text-small" title={file.path}>
        {file.status === "renamed" && file.oldPath && (
          <span className="text-ink-faint">{file.oldPath} → </span>
        )}
        <span className="text-ink-muted">{dir}</span>
        <span className="text-ink">{name}</span>
        {detail && <span className="ml-2 text-ink-faint">{detail}</span>}
      </span>
      <span className="ml-auto flex items-center gap-3">{aside}</span>
    </div>
  );
}
