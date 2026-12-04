// Code blocks: Docusaurus code-fence metadata and magic comments.
//
//   ```ts title="src/x.ts" {1,3-5} showLineNumbers
//   // highlight-next-line
//   // highlight-start … // highlight-end
//
// Rendered as a titled, highlighted <pre> with a copy button (wired by
// the theme's client JS).

import { escapeAttr, escapeHtml } from "../html";
import { highlightCode, normalizeLanguage } from "../highlight";

export interface CodeMeta {
  lang: string;
  title?: string;
  highlightLines: Set<number>;
  showLineNumbers: boolean;
  startLine: number;
}

export function parseCodeInfo(info: string | undefined): CodeMeta {
  const text = (info ?? "").trim();
  const meta: CodeMeta = { lang: "", highlightLines: new Set(), showLineNumbers: false, startLine: 1 };
  let rest = text;
  const first = /^([^\s{]+)/.exec(text);
  if (first && !first[1].includes("=")) {
    meta.lang = first[1];
    rest = text.slice(first[1].length);
  }
  const title = /\btitle=(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(rest);
  if (title) meta.title = title[1] ?? title[2] ?? title[3];
  const withoutTitle = title ? rest.replace(title[0], "") : rest;
  const ranges = /\{([\d,\s-]+)\}/.exec(withoutTitle);
  if (ranges) for (const n of parseRanges(ranges[1])) meta.highlightLines.add(n);
  const sln = /\bshowLineNumbers(?:=(\d+))?/.exec(withoutTitle);
  if (sln) {
    meta.showLineNumbers = true;
    if (sln[1]) meta.startLine = Number(sln[1]);
  }
  return meta;
}

export function parseRanges(spec: string): number[] {
  const out: number[] = [];
  for (const part of spec.split(",")) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let n = Math.min(a, b); n <= Math.max(a, b) && n - a < 10000; n++) out.push(n);
  }
  return out;
}

/** A Docusaurus `themeConfig.prism.magicComments` entry. */
export interface MagicComment {
  className: string;
  line?: string;
  block?: { start: string; end: string };
}

/** Docusaurus default: the highlight comments, rendered as AgentDoc's "highlighted" lines. */
export const DEFAULT_MAGIC_COMMENTS: MagicComment[] = [{ className: "theme-code-block-highlighted-line", line: "highlight-next-line", block: { start: "highlight-start", end: "highlight-end" } }];

// Comment syntaxes per language (Docusaurus theme-common codeBlockUtils).
const COMMENT_PATTERNS: Record<string, { start: string; end: string }> = {
  js: { start: "\\/\\/", end: "" },
  jsBlock: { start: "\\/\\*", end: "\\*\\/" },
  jsx: { start: "\\{\\s*\\/\\*", end: "\\*\\/\\s*\\}" },
  bash: { start: "#", end: "" },
  html: { start: "<!--", end: "-->" },
  lua: { start: "--", end: "" },
  wasm: { start: "\\;\\;", end: "" },
  tex: { start: "%", end: "" },
  vb: { start: "['‘’]", end: "" },
  vbnet: { start: "(?:_\\s*)?['‘’]", end: "" },
  rem: { start: "[Rr][Ee][Mm]\\b", end: "" },
  f90: { start: "!", end: "" },
  ml: { start: "\\(\\*", end: "\\*\\)" },
  cobol: { start: "\\*>", end: "" },
};
const POPULAR_COMMENTS = ["js", "jsBlock", "jsx", "bash", "html"];
const LANGUAGE_COMMENTS: Record<string, string[]> = {
  js: ["js", "jsBlock"], javascript: ["js", "jsBlock"], ts: ["js", "jsBlock"], typescript: ["js", "jsBlock"],
  jsx: ["js", "jsBlock", "jsx"], tsx: ["js", "jsBlock", "jsx"],
  html: ["js", "jsBlock", "html"],
  python: ["bash"], py: ["bash"], bash: ["bash"],
  markdown: ["html", "jsx", "bash"], md: ["html", "jsx", "bash"],
  tex: ["tex"], latex: ["tex"], matlab: ["tex"],
  lua: ["lua"], haskell: ["lua"], sql: ["lua", "jsBlock"], wasm: ["wasm"],
  vb: ["vb", "rem"], vba: ["vb", "rem"], "visual-basic": ["vb", "rem"], vbnet: ["vbnet", "rem"], batch: ["rem"], basic: ["rem", "f90"],
  fsharp: ["js", "ml"], ocaml: ["ml"], sml: ["ml"], fortran: ["f90"], cobol: ["cobol"],
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function directiveRegex(lang: string | undefined, comments: MagicComment[]): RegExp | null {
  const directives = comments.flatMap((d) => [d.line, d.block?.start, d.block?.end].filter((x): x is string => !!x)).map(escapeRe);
  if (!directives.length) return null;
  const styles = (lang && LANGUAGE_COMMENTS[lang.toLowerCase()]) || POPULAR_COMMENTS;
  const pattern = styles.map((k) => `(?:${COMMENT_PATTERNS[k].start}\\s*(${directives.join("|")})\\s*${COMMENT_PATTERNS[k].end})`).join("|");
  return new RegExp(`^\\s*(?:${pattern})\\s*$`);
}

/**
 * Removes magic comment lines (Docusaurus `parseLines`): returns the code,
 * the 1-based lines of the first magic comment (rendered "highlighted") and
 * the class names of the others' lines. The comment syntax follows the
 * language (`//` for js, `#` for bash…; every popular one for others).
 */
export function applyMagicComments(code: string, lang?: string, magicComments: MagicComment[] = DEFAULT_MAGIC_COMMENTS): { code: string; lines: Set<number>; lineClasses: Map<number, string[]> } {
  const lines = new Set<number>();
  const lineClasses = new Map<number, string[]>();
  const re = directiveRegex(lang, magicComments);
  if (!re) return { code, lines, lineClasses };
  const out: string[] = [];
  const pendingLine = new Set<string>();
  const openBlocks = new Map<string, number>();
  const mark = (n: number, className: string) => {
    if (className === magicComments[0]?.className) lines.add(n);
    else {
      const list = lineClasses.get(n) ?? [];
      if (!list.includes(className)) list.push(className);
      lineClasses.set(n, list);
    }
  };
  for (const line of code.split(/\r?\n/)) {
    const m = re.exec(line);
    if (m) {
      const directive = m.slice(1).find((x) => x !== undefined);
      const byLine = magicComments.find((d) => d.line === directive);
      const byStart = magicComments.find((d) => d.block?.start === directive);
      const byEnd = magicComments.find((d) => d.block?.end === directive);
      if (byLine) pendingLine.add(byLine.className);
      else if (byStart) openBlocks.set(byStart.className, (openBlocks.get(byStart.className) ?? 0) + 1);
      else if (byEnd) openBlocks.set(byEnd.className, Math.max(0, (openBlocks.get(byEnd.className) ?? 0) - 1));
      continue;
    }
    out.push(line);
    for (const c of pendingLine) mark(out.length, c);
    for (const [c, depth] of openBlocks) if (depth > 0) mark(out.length, c);
    pendingLine.clear();
  }
  return { code: out.join("\n"), lines, lineClasses };
}

const COPY_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16"><path fill="currentColor" d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>';

export function renderCodeBlock(rawCode: string, info: string | undefined, strings: Record<string, string> = {}, magicComments: MagicComment[] = DEFAULT_MAGIC_COMMENTS): string {
  const meta = parseCodeInfo(info);
  let code = rawCode.replace(/\n$/, "");
  let lineClasses = new Map<number, string[]>();
  // Docusaurus: a {range} in the meta wins (magic comments stay as code);
  // a block without a language is never parsed.
  if (!/\{[\d,\s-]+\}/.test(info ?? "") && meta.lang) {
    const r = applyMagicComments(code, meta.lang, magicComments);
    code = r.code;
    lineClasses = r.lineClasses;
    for (const n of r.lines) meta.highlightLines.add(n);
  }
  const { html } = highlightCode(code, meta.lang, { highlightLines: meta.highlightLines, lineClasses });
  const lang = normalizeLanguage(meta.lang) || meta.lang || "text";
  const classes = ["code-block", `language-${lang.replace(/[^\w-]/g, "")}`];
  if (meta.title) classes.push("code-block--titled");
  if (meta.showLineNumbers) classes.push("code-block--line-numbers");
  const style = meta.showLineNumbers && meta.startLine !== 1 ? ` style="counter-reset: line ${meta.startLine - 1}"` : "";
  const copy = strings["theme.CodeBlock.copyButtonAriaLabel"] ?? "Copy code to clipboard";
  const copied = strings["theme.CodeBlock.copied"] ?? "Copied";
  return (
    `<div class="${classes.join(" ")}" data-language="${escapeAttr(lang)}"${style}>` +
    (meta.title ? `<div class="code-block-title">${escapeHtml(meta.title)}</div>` : "") +
    `<div class="code-block-content">${html}` +
    `<button type="button" class="copy-button" aria-label="${escapeAttr(copy)}" title="${escapeAttr(copy)}" data-copied="${escapeAttr(copied)}">${COPY_ICON}</button>` +
    `</div></div>`
  );
}

export function renderMermaid(code: string): string {
  return `<div class="mermaid-diagram"><pre class="mermaid">${escapeHtml(code.trim())}</pre></div>`;
}

/** Languages of every fenced code block of a Markdown source (for ensureLanguages). */
export function collectFenceLanguages(source: string): string[] {
  const out = new Set<string>();
  const re = /^\s*(?:`{3,}|~{3,})\s*([^\s`{]+)/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) if (!m[1].includes("=")) out.add(m[1]);
  // <CodeBlock language="x">
  const cb = /<CodeBlock[^>]*\blanguage=["']([^"']+)["']/g;
  while ((m = cb.exec(source))) out.add(m[1]);
  return [...out];
}
