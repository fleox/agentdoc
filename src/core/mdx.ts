// Safe MDX subset (CLAUDE.md hard rule 6): the components the publisher
// renders (src/publish/components/) and a scanner for everything else —
// `import` / `export` lines, unknown JSX components, `{expressions}` and
// HTML expression attributes (`style={{…}}`) are left inert (or dropped) by
// the renderer and reported by lint (`unsupported-mdx`). Also the anchors
// raw HTML declares (`<a id>`, `<div id>`…). Pure: it reuses the
// publisher's DOM-free JSX tag reader and HTML sanitizer so lint agrees
// with what is actually rendered.

import { readJsxTag, type JsxTag } from "../publish/markdown/jsx";
import { sanitizeHtml } from "../publish/markdown/sanitize";
import { decodeEntities, lineStarts, lineOfOffset, maskCode, fencedLines } from "./markdownScan";

/** JSX components rendered by the publisher. Anything else is inert. */
export const SAFE_MDX_COMPONENTS = ["Tabs", "TabItem", "Details", "details", "summary", "Admonition", "DocCardList", "CodeBlock", "Highlight", "Mermaid"] as const;

export type SafeMdxComponent = (typeof SAFE_MDX_COMPONENTS)[number];

const SAFE = new Set<string>(SAFE_MDX_COMPONENTS);

export function isSafeMdxComponent(name: string): boolean {
  return SAFE.has(name);
}

export interface MdxIssue {
  kind: "import" | "export" | "component" | "expression";
  name?: string;
  line: number; // 1-based within the body
  message: string;
}

/** Imports of the safe components themselves ("@theme/Tabs") are harmless and not reported. */
function isSafeImport(line: string): boolean {
  const m = /from\s+["']@theme\/([\w-]+)["']/.exec(line);
  return !!m && SAFE.has(m[1]);
}

/**
 * Whether a file is parsed as MDX by Docusaurus (`markdown.format`: "mdx" —
 * the default — for every file, "detect" for .mdx only, "md" never): only
 * there are `{…}` expressions JSX rather than text.
 */
export function isMdxParsed(file: string, markdownFormat: unknown): boolean {
  return /\.mdx$/i.test(file) || (markdownFormat !== "md" && markdownFormat !== "detect");
}

/** Max lines a JSX opening tag may span (as the publisher's block parser). */
const MAX_TAG_LINES = 30;

/** HTML tags' `attr={…}` values the sanitizer drops (it keeps plain string / number literals). */
function exprAttrs(text: string): { tag: string; attr: string }[] {
  return [...text.matchAll(/<([a-z][\w-]*)\b[^<>]*?\s([\w:-]+)=\{(?!\s*(?:"[^"]*"|'[^']*'|\d+(?:\.\d+)?)\s*\})/g)].map((a) => ({ tag: a[1], attr: a[2] }));
}

function exprAttrIssue(tag: string, attr: string, line: number): MdxIssue {
  const shown = attr.startsWith("{") ? attr : `${attr}={…}`;
  return { kind: "expression", name: tag, line, message: `<${tag} ${shown}>: JSX expression attributes are not evaluated; the attribute is dropped.` };
}

interface FoundTag {
  start: number;
  tag: JsxTag;
  /** Source text of the tag. */
  raw: string;
}

/** Complete JSX / HTML tags of the body outside code and comments, read with the publisher's tag reader. */
function readTags(body: string, masked: string): FoundTag[] {
  const out: FoundTag[] = [];
  const re = /<\/?[A-Za-z]/g;
  for (let m = re.exec(masked); m; m = re.exec(masked)) {
    const start = m.index;
    const tag = readJsxTag(body, start);
    if (!tag) continue;
    const raw = body.slice(start, tag.end);
    // A tag ending in code / a comment, or implausibly long, is not one.
    if (masked.slice(start, tag.end) !== raw || raw.split("\n").length > MAX_TAG_LINES) continue;
    out.push({ start, tag, raw });
    re.lastIndex = tag.end;
  }
  return out;
}

/**
 * Anchors declared by raw HTML in the body (outside code and comments):
 * the `id` of any element the published page keeps, and `<a name>` —
 * computed by running each tag through the publisher's sanitizer, so only
 * what really ends up in the HTML counts. In document order, unique.
 */
export function htmlAnchors(body: string): string[] {
  if (!body.includes("<")) return [];
  const out = new Set<string>();
  for (const { tag, raw } of readTags(body, maskCode(body))) {
    if (tag.closing || !/^[a-z]/.test(tag.name)) continue;
    const html = sanitizeHtml(raw);
    for (const a of html.matchAll(/\s(id|name)="([^"]*)"/g)) {
      if (a[1] === "name" && !/^<a[\s>]/.test(html)) continue;
      const id = decodeEntities(a[2]);
      if (id) out.add(id);
    }
  }
  return [...out];
}

const depthOf = (line: string) => [...line].reduce((d, c) => d + ("{([".includes(c) ? 1 : "})]".includes(c) ? -1 : 0), 0);

export function scanUnsupportedMdx(body: string, opts: { expressions?: boolean } = {}): MdxIssue[] {
  const issues: MdxIssue[] = [];
  const lines = body.split("\n");
  const fenced = fencedLines(lines);
  const esm = new Array<boolean>(lines.length).fill(false);
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const line = lines[i];
    const m = /^(import|export)\s/.exec(line);
    if (!m) continue;
    // The statement's continuation lines (a multi-line `export const X = (…)`).
    esm[i] = true;
    for (let depth = depthOf(line), j = i + 1; depth > 0 && j < lines.length; j++) {
      esm[j] = true;
      depth += depthOf(lines[j]);
    }
    if (m[1] === "import" && isSafeImport(line)) continue;
    issues.push({
      kind: m[1] as "import" | "export",
      line: i + 1,
      message: `MDX ${m[1]} is not executed by AgentDoc: "${line.trim().slice(0, 80)}".`,
    });
  }
  const masked = maskCode(body);
  const starts = lineStarts(body);
  const seen = new Set<string>();
  for (const tag of masked.matchAll(/<\/?([A-Z][\w]*(?:\.[\w]+)*)\b/g)) {
    if (tag[0].startsWith("</")) continue;
    const name = tag[1];
    if (SAFE.has(name)) continue;
    const line = lineOfOffset(starts, tag.index ?? 0);
    const key = `${name}:${line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ kind: "component", name, line, message: `<${name}> is not a supported component; it is rendered as inert text.` });
  }
  if (opts.expressions !== false) {
    // Tags read as the publisher reads them (possibly over several lines):
    // checked as a whole, then kept out of the line-by-line scan below.
    let scan = masked;
    for (const { start, tag, raw } of readTags(body, masked)) {
      const line = lineOfOffset(starts, start);
      if (fenced[line - 1] || esm[line - 1]) continue;
      scan = scan.slice(0, start) + raw.replace(/[^\n]/g, " ") + scan.slice(tag.end);
      if (tag.closing) continue;
      if (/^[a-z]/.test(tag.name)) {
        // HTML: the sanitizer keeps plain string / number literals only.
        for (const a of exprAttrs(raw.replace(/\n/g, " "))) issues.push(exprAttrIssue(a.tag, a.attr, line));
      } else if (SAFE.has(tag.name)) {
        // Safe component: literal values (arrays / objects included) are used, anything else is dropped.
        for (const [name, attr] of Object.entries(tag.attrs)) if (attr.unsupported) issues.push(exprAttrIssue(tag.name, name, line));
      }
    }
    const maskedLines = scan.split("\n");
    for (let i = 0; i < maskedLines.length; i++) {
      if (esm[i] || fenced[i]) continue;
      let text = maskedLines[i].replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
      if (/^\s*#{1,6}\s/.test(text)) text = text.replace(/\s*\{#[^}\s]+\}\s*$/, "");
      for (const a of exprAttrs(text)) issues.push(exprAttrIssue(a.tag, a.attr, i + 1));
      const outsideTags = text.replace(/<\/?[A-Za-z][^<>]*>/g, (t) => " ".repeat(t.length));
      for (const e of outsideTags.matchAll(/\{(?:[^{}]|\{[^{}]*\})*\}/g)) {
        // Same offsets in the original line (the mask keeps lengths).
        const original = lines[i].slice(e.index ?? 0, (e.index ?? 0) + e[0].length);
        if (original.startsWith("{`")) continue; // <CodeBlock>{`…`}</CodeBlock>
        issues.push({ kind: "expression", line: i + 1, message: `MDX expression ${original.slice(0, 40)} is not evaluated; it is rendered as text.` });
      }
    }
  }
  return issues.sort((a, b) => a.line - b.line);
}
