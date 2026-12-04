// Lightweight, dependency-free scanners over Markdown / MDX bodies:
// code fences, headings (+ ids), links and images (with offsets for
// rewriting), content title, excerpt (Docusaurus `createExcerpt`) and a
// plain-text projection for search. Pure — shared by the project model,
// lint, ops and the publisher. Code fences, inline code and HTML comments
// are never scanned for links / headings.

import { createSlugger } from "./slugger";

// ─── Line helpers ─────────────────────────────────────────────────────────

export function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

/** 1-based line of a character offset. */
export function lineOfOffset(starts: number[], offset: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

const FENCE_RE = /^( {0,3})(`{3,}|~{3,})(.*)$/;

/** For each line (0-based index): true when it belongs to a fenced code block (fence lines included). */
export function fencedLines(lines: string[]): boolean[] {
  const out: boolean[] = new Array(lines.length).fill(false);
  let open: { char: string; len: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const m = FENCE_RE.exec(lines[i]);
    if (open) {
      out[i] = true;
      if (m && m[2][0] === open.char && m[2].length >= open.len && !m[3].trim()) open = null;
      continue;
    }
    if (m && !(m[2][0] === "`" && m[3].includes("`"))) {
      open = { char: m[2][0], len: m[2].length };
      out[i] = true;
    }
  }
  return out;
}

// ─── Footnotes (GFM) ─────────────────────────────────────────────────────

const FOOTNOTE_DEF_RE = /^ {0,3}\[\^([^\]\s]+)\]:[ \t]?(.*)$/;

/**
 * GFM footnote definitions ("[^label]: text", continuation lines indented)
 * outside code fences, keyed by lowercased label (GFM labels are
 * case-insensitive), the text joined on one line.
 */
export function footnoteDefinitions(body: string): Map<string, string> {
  const lines = body.split("\n");
  const fenced = fencedLines(lines);
  const defs = new Map<string, string>();
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const m = FOOTNOTE_DEF_RE.exec(lines[i]);
    if (!m) continue;
    const parts = [m[2].trim()];
    while (i + 1 < lines.length && !fenced[i + 1] && /^(?: {2,}|\t)\S/.test(lines[i + 1])) parts.push(lines[++i].trim());
    const label = m[1].toLowerCase();
    if (!defs.has(label)) defs.set(label, parts.filter(Boolean).join(" "));
  }
  return defs;
}

/** Labels of the defined footnotes the body references, lowercased, in order of first reference (= their numbers). */
export function footnoteReferences(body: string): string[] {
  const defs = footnoteDefinitions(body);
  if (!defs.size) return [];
  const order: string[] = [];
  for (const line of maskCode(body).split("\n")) {
    if (FOOTNOTE_DEF_RE.test(line)) continue;
    for (const m of line.matchAll(/\[\^([^\]\s]+)\]/g)) {
      const label = m[1].toLowerCase();
      if (defs.has(label) && !order.includes(label)) order.push(label);
    }
  }
  return order;
}

/** Anchors a footnoted page gets (Docusaurus / remark-gfm): the sr-only "Footnotes" heading and each note. */
export function footnoteAnchors(body: string): string[] {
  const refs = footnoteReferences(body);
  return refs.length ? ["footnote-label", ...refs.map((l) => `user-content-fn-${l}`)] : [];
}

/**
 * The body with fenced code blocks, inline code spans and HTML comments
 * replaced by spaces (newlines kept) — same length, so offsets and lines
 * found in the mask are valid in the original.
 */
export function maskCode(body: string): string {
  const lines = body.split("\n");
  const fenced = fencedLines(lines);
  let out = lines.map((l, i) => (fenced[i] ? " ".repeat(l.length) : l)).join("\n");
  const blank = (s: string) => s.replace(/[^\n]/g, " ");
  out = out.replace(/<!--[\s\S]*?-->/g, blank);
  // Inline code: a run of N backticks closed by the same run.
  out = out.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (m) => (m.includes("\n\n") ? m : blank(m)));
  return out;
}

// ─── Inline Markdown → text ───────────────────────────────────────────────

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Plain text of an inline Markdown fragment (heading text, link label…). */
export function inlineToText(s: string): string {
  return decodeEntities(
    s
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]*)\]\[[^\]]*\]/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/`+([^`]*)`+/g, "$1")
      .replace(/(\*\*|__)(.+?)\1/g, "$2")
      .replace(/(\*|_)(.+?)\1/g, "$2")
      .replace(/~~(.+?)~~/g, "$1")
      .replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, "$1"),
  ).trim();
}

// ─── Headings ─────────────────────────────────────────────────────────────

export interface MarkdownHeading {
  level: number; // 1..6
  /** Heading text as written, without the `{#id}` suffix. */
  raw: string;
  /** Plain text. */
  text: string;
  /** Anchor id: explicit `{#id}` or github-slugger. */
  id: string;
  explicitId: boolean;
  line: number; // 1-based within the body
}

const ATX_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const CUSTOM_ID_RE = /\s*\{#([^}\s]+)\}\s*$/;

/** Parses `Title {#custom-id}`. */
export function parseHeadingId(raw: string): { text: string; id?: string } {
  const m = CUSTOM_ID_RE.exec(raw);
  return m ? { text: raw.slice(0, m.index), id: m[1] } : { text: raw };
}

/** Every heading of a body (ATX and setext), with Docusaurus-compatible ids. Fenced code is skipped. */
export function extractHeadings(body: string): MarkdownHeading[] {
  const lines = body.split("\n");
  const fenced = fencedLines(lines);
  const slugger = createSlugger();
  const out: MarkdownHeading[] = [];
  const push = (level: number, rawText: string, line: number) => {
    const { text: withoutId, id } = parseHeadingId(rawText.trim());
    const text = inlineToText(withoutId);
    out.push({ level, raw: withoutId.trim(), text, id: id ?? slugger.slug(text), explicitId: !!id, line });
  };
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const line = lines[i];
    const m = ATX_RE.exec(line);
    if (m) {
      push(m[1].length, m[2] ?? "", i + 1);
      continue;
    }
    // Setext: a paragraph line followed by === or ---.
    const next = lines[i + 1];
    if (next !== undefined && !fenced[i + 1] && line.trim() && /^ {0,3}(=+|-+)[ \t]*$/.test(next)) {
      const prev = i > 0 ? lines[i - 1] : "";
      const isPara = !/^\s*([-*+>|]|\d+[.)]\s|<|:::|import\s|export\s)/.test(line) && (i === 0 || !prev.trim() || fenced[i - 1]);
      if (isPara) {
        push(next.trim()[0] === "=" ? 1 : 2, line, i + 1);
        i++;
      }
    }
  }
  return out;
}

/** Docusaurus "content title": the H1 when it's the first content of the body (imports / comments / blank lines skipped). */
export function contentTitle(body: string): string | undefined {
  const lines = body.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (/^\s*(import|export)\s/.test(line)) continue;
    if (/^\s*<!--.*-->\s*$/.test(line)) continue;
    const m = ATX_RE.exec(line);
    if (m && m[1].length === 1) return inlineToText(parseHeadingId(m[2] ?? "").text) || undefined;
    const next = lines[i + 1];
    if (next !== undefined && /^ {0,3}=+[ \t]*$/.test(next)) return inlineToText(parseHeadingId(line).text) || undefined;
    return undefined;
  }
  return undefined;
}

// ─── Excerpt (Docusaurus createExcerpt) ───────────────────────────────────

export function createExcerpt(body: string): string | undefined {
  const lines = body
    .trimStart()
    .replace(/^[^\r\n]*\r?\n[=]+/g, "")
    .split(/\r?\n/);
  let inCode = false;
  let inImport = false;
  let lastFence = "";
  for (const line of lines) {
    if (!line.trim() && inImport) inImport = false;
    if (!line.trim()) continue;
    if ((/^(?:import|export)\s.*/.test(line) || inImport) && !inCode) {
      inImport = true;
      continue;
    }
    if (line.trim().startsWith("```")) {
      const fence = /^`+/.exec(line.trim())![0];
      if (!inCode) {
        inCode = true;
        lastFence = fence;
      } else if (fence.length >= lastFence.length) {
        inCode = false;
      }
      continue;
    } else if (inCode) continue;
    const cleaned = line
      .replace(/<[^>]*>/g, "")
      .replace(/^#[^#]+#?/gm, "")
      .replace(/^#{1,6}\s*([^#]*?)\s*#{0,6}/gm, "$1")
      .replace(/([*_]{1,3})(.*?)\1/g, "$2")
      .replace(/~~(\S.*\S)~~/g, "$1")
      .replace(/!\[(.*?)\][[(].*?[\])]/g, "$1")
      .replace(/\[\^.+?\](?:: .*$)?/g, "")
      .replace(/\[(.*?)\][[(].*?[\])]/g, "$1")
      .replace(/`(.+?)`/g, "$1")
      .replace(/^\s{0,3}>\s?/g, "")
      .replace(/:::.*/, "")
      .replace(/\s?:(?:::|[^:\n])+:/g, "")
      .replace(/\{#*[\w-]+\}/, "")
      .trim();
    if (cleaned) return decodeEntities(cleaned);
  }
  return undefined;
}

// ─── Links & images ───────────────────────────────────────────────────────

export type MarkdownLinkKind = "link" | "image" | "definition" | "html-link" | "html-image" | "require";

export interface MarkdownLink {
  kind: MarkdownLinkKind;
  href: string;
  text: string;
  line: number; // 1-based within the body
  column: number; // 1-based
  /** Offsets of `href` in the body (for rewriting). */
  start: number;
  end: number;
}

const INLINE_LINK_RE = /(!?)\[((?:\[[^\]\n]*\]|\\.|[^[\]\\])*?)\]\(\s*(<[^>\n]*>|[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const DEFINITION_RE = /^ {0,3}\[(?!\^)([^\]\n]+)\]:[ \t]*(<[^>\n]*>|\S+)/gm;
const HTML_ATTR_RE = /<(a|img|source|video|audio)\b[^>]*?\s(href|src)\s*=\s*(["'])([^"']*)\3/gi;
const REQUIRE_RE = /require\(\s*(["'])([^"']+)\1\s*\)/g;

function scanInline(masked: string, offset: number, starts: number[], out: MarkdownLink[]): void {
  INLINE_LINK_RE.lastIndex = 0;
  const segment = masked;
  let m: RegExpExecArray | null;
  const re = new RegExp(INLINE_LINK_RE.source, "g");
  while ((m = re.exec(segment))) {
    const isImage = m[1] === "!";
    const rawHref = m[3];
    const hrefInMatch = m[0].indexOf("(", 1 + m[1].length + m[2].length + 1) + 1;
    let start = offset + m.index + hrefInMatch;
    // Skip leading spaces inside the parentheses.
    while (segment[start - offset] === " " || segment[start - offset] === "\t" || segment[start - offset] === "\n") start++;
    let href = rawHref;
    if (href.startsWith("<") && href.endsWith(">")) {
      href = href.slice(1, -1);
      start++;
    }
    const line = lineOfOffset(starts, start);
    out.push({ kind: isImage ? "image" : "link", href, text: m[2], line, column: start - starts[line - 1] + 1, start, end: start + href.length });
    // Images nested in a link label: [![alt](img)](href)
    if (!isImage && m[2].includes("](")) {
      const labelStart = offset + m.index + 1;
      scanInline(m[2], labelStart, starts, out);
    }
  }
}

/** Every link / image of a body (outside code), in document order. */
export function extractLinks(body: string): MarkdownLink[] {
  const masked = maskCode(body);
  const starts = lineStarts(body);
  const out: MarkdownLink[] = [];
  scanInline(masked, 0, starts, out);
  let m: RegExpExecArray | null;
  const def = new RegExp(DEFINITION_RE.source, "gm");
  while ((m = def.exec(masked))) {
    let href = m[2];
    let start = m.index + m[0].length - href.length;
    if (href.startsWith("<") && href.endsWith(">")) {
      href = href.slice(1, -1);
      start++;
    }
    const line = lineOfOffset(starts, start);
    out.push({ kind: "definition", href, text: m[1], line, column: start - starts[line - 1] + 1, start, end: start + href.length });
  }
  const html = new RegExp(HTML_ATTR_RE.source, "gi");
  while ((m = html.exec(masked))) {
    const href = m[4];
    const start = m.index + m[0].length - 1 - href.length;
    const line = lineOfOffset(starts, start);
    const tag = m[1].toLowerCase();
    out.push({ kind: tag === "a" ? "html-link" : "html-image", href, text: "", line, column: start - starts[line - 1] + 1, start, end: start + href.length });
  }
  const req = new RegExp(REQUIRE_RE.source, "g");
  while ((m = req.exec(masked))) {
    const href = m[2];
    const start = m.index + m[0].indexOf(m[1]) + 1;
    const line = lineOfOffset(starts, start);
    out.push({ kind: "require", href, text: "", line, column: start - starts[line - 1] + 1, start, end: start + href.length });
  }
  return out.sort((a, b) => a.start - b.start);
}

export function isImageLink(link: MarkdownLink): boolean {
  return link.kind === "image" || link.kind === "html-image" || link.kind === "require";
}

/** Replaces link hrefs. `fn` returns the new href or null to keep it. */
export function rewriteLinks(body: string, fn: (link: MarkdownLink) => string | null): { body: string; count: number } {
  const links = extractLinks(body);
  let out = "";
  let last = 0;
  let count = 0;
  for (const link of links) {
    if (link.start < last) continue;
    const next = fn(link);
    if (next === null || next === link.href) continue;
    out += body.slice(last, link.start) + next;
    last = link.end;
    count++;
  }
  return { body: count ? out + body.slice(last) : body, count };
}

/** Splits "path?query#hash" → parts (query / hash keep their leading char). */
export function splitHref(href: string): { path: string; query: string; hash: string } {
  const hashIdx = href.indexOf("#");
  const beforeHash = hashIdx === -1 ? href : href.slice(0, hashIdx);
  const hash = hashIdx === -1 ? "" : href.slice(hashIdx);
  const qIdx = beforeHash.indexOf("?");
  return qIdx === -1 ? { path: beforeHash, query: "", hash } : { path: beforeHash.slice(0, qIdx), query: beforeHash.slice(qIdx), hash };
}

export function isExternalHref(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//");
}

// ─── Plain text (search, word counts) ─────────────────────────────────────

export function markdownToPlainText(body: string): string {
  const lines = body.split("\n");
  const fenced = fencedLines(lines);
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fenced[i]) {
      if (!FENCE_RE.test(line)) kept.push(line);
      continue;
    }
    if (/^\s*(import|export)\s/.test(line)) continue;
    kept.push(
      line
        .replace(/^\s*:::\w*.*$/, "")
        .replace(/^ {0,3}#{1,6}\s+/, "")
        .replace(/\{#[^}\s]+\}\s*$/, "")
        .replace(/^\s*>\s?/, "")
        .replace(/^\s*([-*+]|\d+[.)])\s+/, "")
        .replace(/^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-*:?\s*$/, "")
        .replace(/\|/g, " "),
    );
  }
  return inlineToText(kept.join("\n").replace(/<!--[\s\S]*?-->/g, ""))
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function countWords(body: string): number {
  const text = markdownToPlainText(body);
  const m = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}
