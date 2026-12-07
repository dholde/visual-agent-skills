import type { HighlighterCore, LanguageInput, ThemedToken } from "shiki/core";
import type { DiffFile, DiffLine } from "../../shared/diff";

/**
 * Syntax colors with Shiki. Everything is loaded on demand, so the overview
 * doesn't pay for it: the highlighter on first use, each language the first
 * time a file needs it. Tokens carry the light color and the dark one as the
 * `--shiki-dark` CSS variable, so a dark theme later is a CSS change only.
 */

const THEMES = { light: "github-light", dark: "github-dark" } as const;

/** Languages we load, by Shiki id. Other files are shown as plain text. */
const LANGUAGES: Record<string, () => LanguageInput> = {
  css: () => import("shiki/langs/css.mjs"),
  dotenv: () => import("shiki/langs/dotenv.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  shellscript: () => import("shiki/langs/shellscript.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
};

const EXTENSIONS: Record<string, string> = {
  bash: "shellscript",
  cjs: "javascript",
  css: "css",
  cts: "typescript",
  go: "go",
  htm: "html",
  html: "html",
  java: "java",
  js: "javascript",
  json: "json",
  jsx: "jsx",
  md: "markdown",
  mjs: "javascript",
  mts: "typescript",
  py: "python",
  rs: "rust",
  sh: "shellscript",
  sql: "sql",
  toml: "toml",
  ts: "typescript",
  tsx: "tsx",
  yaml: "yaml",
  yml: "yaml",
  zsh: "shellscript",
};

/** The Shiki language for a path, or undefined for plain text. */
export function languageFor(path: string): string | undefined {
  const name = path.split("/").at(-1) ?? "";
  if (name === ".env" || name.startsWith(".env.")) return "dotenv";
  const extension = name.includes(".") ? name.split(".").at(-1)?.toLowerCase() : undefined;
  return extension ? EXTENSIONS[extension] : undefined;
}

export interface CodeToken {
  content: string;
  /** Position in the colored block; unique within a line. */
  offset: number;
  /** Inline style: `color` (light theme) and `--shiki-dark`. */
  style?: Record<string, string>;
}

/** Colored tokens per diff line. Lines that are missing are shown as plain text. */
export type LineTokens = ReadonlyMap<DiffLine, CodeToken[]>;

let highlighter: Promise<HighlighterCore> | undefined;

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= Promise.all([import("shiki/core"), import("shiki/engine/javascript")]).then(
    ([{ createHighlighterCore }, { createJavaScriptRegexEngine }]) =>
      createHighlighterCore({
        themes: [import("shiki/themes/github-light.mjs"), import("shiki/themes/github-dark.mjs")],
        langs: [],
        engine: createJavaScriptRegexEngine(),
      }),
  );
  return highlighter;
}

const cache = new WeakMap<DiffFile, Promise<LineTokens | null>>();

/**
 * Colors all lines of a file. Each hunk is colored as a block, once for the
 * new side (context and added lines) and once for the old side (context and
 * removed lines), so strings and comments that span lines come out right.
 * Resolves to null when the language is not supported.
 */
export function highlightFile(file: DiffFile): Promise<LineTokens | null> {
  const cached = cache.get(file);
  if (cached) return cached;
  const result = highlight(file);
  cache.set(file, result);
  return result;
}

async function highlight(file: DiffFile): Promise<LineTokens | null> {
  const lang = languageFor(file.path);
  const load = lang ? LANGUAGES[lang] : undefined;
  if (!lang || !load || file.hunks.length === 0) return null;

  const shiki = await getHighlighter();
  if (!shiki.getLoadedLanguages().includes(lang)) await shiki.loadLanguage(load());

  const tokensByLine = new Map<DiffLine, CodeToken[]>();
  const colorSide = (lines: DiffLine[], keep: (line: DiffLine) => boolean) => {
    if (lines.length === 0) return;
    const code = lines.map((line) => line.text).join("\n");
    const { tokens } = shiki.codeToTokens(code, { lang, themes: THEMES });
    lines.forEach((line, index) => {
      if (keep(line)) tokensByLine.set(line, (tokens[index] ?? []).map(toCodeToken));
    });
  };

  for (const hunk of file.hunks) {
    colorSide(
      hunk.lines.filter((line) => line.kind !== "del"),
      () => true,
    );
    colorSide(
      hunk.lines.filter((line) => line.kind !== "add"),
      (line) => line.kind === "del",
    );
  }
  return tokensByLine;
}

function toCodeToken(token: ThemedToken): CodeToken {
  const style = token.htmlStyle ?? (token.color ? { color: token.color } : undefined);
  const base = { content: token.content, offset: token.offset };
  return style ? { ...base, style } : base;
}
