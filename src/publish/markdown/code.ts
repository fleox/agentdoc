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

const MAGIC = /^\s*(?:\/\/|#|--|;|%|<!--|\/\*|\{\/\*)\s*highlight-(next-line|start|end)\s*(?:-->|\*\/\}?|\*\/)?\s*$/;

/** Removes magic comment lines; returns the code and the 1-based lines to highlight. */
export function applyMagicComments(code: string): { code: string; lines: Set<number> } {
  const out: string[] = [];
  const lines = new Set<number>();
  let nextLine = false;
  let block = 0;
  for (const line of code.split("\n")) {
    const m = MAGIC.exec(line);
    if (m) {
      if (m[1] === "next-line") nextLine = true;
      else if (m[1] === "start") block++;
      else block = Math.max(0, block - 1);
      continue;
    }
    out.push(line);
    if (nextLine || block > 0) lines.add(out.length);
    nextLine = false;
  }
  return { code: out.join("\n"), lines };
}

const COPY_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16"><path fill="currentColor" d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>';

export function renderCodeBlock(rawCode: string, info: string | undefined, strings: Record<string, string> = {}): string {
  const meta = parseCodeInfo(info);
  const { code, lines } = applyMagicComments(rawCode.replace(/\n$/, ""));
  for (const n of lines) meta.highlightLines.add(n);
  const { html } = highlightCode(code, meta.lang, { highlightLines: meta.highlightLines });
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
