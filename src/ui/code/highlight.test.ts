import { describe, expect, it } from "vitest";
import { parseDiff } from "../../shared/diff";
import { highlightFile, languageFor } from "./highlight";

describe("languageFor", () => {
  it("maps extensions and .env files to Shiki languages", () => {
    expect(languageFor("src/server.ts")).toBe("typescript");
    expect(languageFor("src/App.tsx")).toBe("tsx");
    expect(languageFor("README.md")).toBe("markdown");
    expect(languageFor(".env.example")).toBe("dotenv");
    expect(languageFor("config/.env")).toBe("dotenv");
  });

  it("returns nothing for unknown or missing extensions", () => {
    expect(languageFor("Makefile")).toBeUndefined();
    expect(languageFor("logo.xyz")).toBeUndefined();
  });
});

describe("highlightFile", () => {
  // A template string that spans the unchanged line and the changed one.
  const diff = [
    "diff --git a/a.ts b/a.ts",
    "--- a/a.ts",
    "+++ b/a.ts",
    "@@ -1,2 +1,2 @@",
    " const text = `one",
    "-two`;",
    "+three`;",
  ].join("\n");

  it("colors every line and keeps its text", async () => {
    const [file] = parseDiff(diff);
    if (!file) throw new Error("no file");
    const tokens = await highlightFile(file);

    for (const line of file.hunks[0]?.lines ?? []) {
      const lineTokens = tokens?.get(line);
      expect(lineTokens?.map((token) => token.content).join("")).toBe(line.text);
      expect(lineTokens?.every((token) => token.style?.["--shiki-dark"])).toBe(true);
    }
  });

  it("colors removed and added lines as continuations of the string", async () => {
    const [file] = parseDiff(diff);
    if (!file) throw new Error("no file");
    const tokens = await highlightFile(file);
    const [opening, removed, added] = file.hunks[0]?.lines ?? [];
    if (!opening || !removed || !added) throw new Error("missing lines");

    const stringColor = tokens?.get(opening)?.at(-1)?.style?.color;
    expect(stringColor).toBeDefined();
    expect(tokens?.get(removed)?.[0]?.style?.color).toBe(stringColor);
    expect(tokens?.get(added)?.[0]?.style?.color).toBe(stringColor);
  });

  it("returns null for languages it doesn't load", async () => {
    const [file] = parseDiff(diff.replaceAll("a.ts", "a.xyz"));
    if (!file) throw new Error("no file");
    expect(await highlightFile(file)).toBeNull();
  });
});
