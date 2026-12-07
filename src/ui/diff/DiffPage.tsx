import { useState } from "react";
import { type DiffFile, fileRows } from "../../shared/diff";
import { DiffLines } from "../code/DiffLines";
import { ChangeCounts, FileHeader, splitPath } from "../code/FileHeader";
import { useHighlight } from "../code/useHighlight";
import { type Spotlight, SpotlightMark, spotlightOn } from "../components/SpotlightMark";
import { scrollToElement } from "../scroll";

interface DiffPageProps {
  files: readonly DiffFile[];
}

/** The complete diff: a file list and every file's changes. */
export function DiffPage({ files }: DiffPageProps) {
  const additions = files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = files.reduce((sum, file) => sum + file.deletions, 0);
  const [spotlight, setSpotlight] = useState<Spotlight | undefined>();

  const openFile = (index: number) => {
    scrollToElement(`file-${index}`);
    setSpotlight(spotlightOn(index));
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <nav
        aria-label="Changed files"
        className="animate-rise rounded-xl border border-hairline bg-surface p-2 lg:sticky lg:top-[calc(var(--header-height)+1.5rem)] lg:max-h-[calc(100vh-var(--header-height)-3rem)] lg:overflow-y-auto"
      >
        <p className="flex items-baseline justify-between px-2 pt-2 pb-3">
          <span className="font-mono text-eyebrow text-ink-muted uppercase">
            Files · {files.length}
          </span>
          <span className="font-mono text-caption tabular-nums">
            <span className="text-diff-add-ink">+{additions}</span>{" "}
            <span className="text-diff-del-ink">−{deletions}</span>
          </span>
        </p>
        <ul>
          {files.map((file, index) => {
            const { dir, name } = splitPath(file.path);
            return (
              <li key={file.path}>
                <button
                  type="button"
                  onClick={() => openFile(index)}
                  className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left transition-colors duration-150 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate font-mono text-small ${file.status === "deleted" ? "text-ink-muted line-through" : "text-ink"}`}
                    >
                      {name}
                    </span>
                    {dir && (
                      <span className="block truncate font-mono text-caption text-ink-faint">
                        {dir}
                      </span>
                    )}
                  </span>
                  <ChangeCounts file={file} />
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-6">
        {files.map((file, index) => (
          <FileCard
            key={file.path}
            id={`file-${index}`}
            file={file}
            delay={80 + index * 50}
            spotlightKey={spotlight?.index === index ? spotlight.key : undefined}
          />
        ))}
      </div>
    </div>
  );
}

interface FileCardProps {
  id: string;
  file: DiffFile;
  delay: number;
  /** Set while this card is highlighted. */
  spotlightKey: number | undefined;
}

function FileCard({ id, file, delay, spotlightKey }: FileCardProps) {
  const tokens = useHighlight(file);

  return (
    <article
      id={id}
      tabIndex={-1}
      aria-label={file.path}
      className="relative animate-rise overflow-hidden rounded-xl border border-hairline bg-surface focus-visible:outline-2 focus-visible:outline-primary"
      style={{ animationDelay: `${Math.min(delay, 400)}ms` }}
    >
      <SpotlightMark spotlightKey={spotlightKey} />
      <FileHeader file={file} aside={<ChangeCounts file={file} />} />
      {file.status === "binary" ? (
        <p className="px-4 py-3 text-small text-ink-muted">Binary file, not shown.</p>
      ) : file.hunks.length === 0 ? (
        <p className="px-4 py-3 text-small text-ink-muted">No changes to the content.</p>
      ) : (
        <DiffLines rows={fileRows(file)} tokens={tokens} />
      )}
    </article>
  );
}
