import { useEffect, useState } from "react";
import type { DiffFile } from "../../shared/diff";
import { highlightFile, type LineTokens } from "./highlight";

/**
 * Syntax colors for a file. Returns null until they are ready (the code shows
 * as plain text meanwhile) and when the language is not supported.
 */
export function useHighlight(file: DiffFile | undefined): LineTokens | null {
  const [result, setResult] = useState<{ file: DiffFile; tokens: LineTokens | null } | null>(null);

  useEffect(() => {
    if (!file) return;
    let active = true;
    highlightFile(file)
      .then((tokens) => {
        if (active) setResult({ file, tokens });
      })
      .catch((error: unknown) => {
        console.warn(`Syntax highlighting failed for ${file.path}`, error);
      });
    return () => {
      active = false;
    };
  }, [file]);

  if (!result || result.file !== file) return null;
  return result.tokens;
}
