// Front matter of Markdown files (docs, blog posts, pages): tolerant
// parsing, valid-YAML writing with minimal diffs, and type validation of
// the Docusaurus doc keys. Pure (no DOM, no Node APIs).
//
// Round-trip rules (CLAUDE.md "File layout"):
//   - parse tolerantly: BOM, CRLF, empty block, invalid YAML (→ error
//     with its line, the body is still split off);
//   - write valid YAML (the `yaml` package), keep key order, comments and
//     quoting of untouched keys, keep unknown keys;
//   - `joinFrontMatter(fm, body, { original })` only re-serializes the
//     keys whose value changed (the original YAML document is edited in
//     place), so hand-written files keep their formatting.
//
// The body is everything after the closing fence line, verbatim (so
// `joinFrontMatter(split.frontMatter, split.body, { original: split.raw })`
// reproduces an LF source byte for byte).

import { isMap, isNode, isScalar, parseDocument, stringify, type Document } from "yaml";

export interface FrontMatterError {
  message: string;
  /** 1-based line in the whole file. */
  line?: number;
}

export interface FrontMatterSplit {
  frontMatter: Record<string, unknown>;
  body: string;
  /** YAML text between the fences (LF line endings), null when the file has no front matter block. */
  raw: string | null;
  /** 1-based line of the first body line in the file. */
  bodyLine: number;
  error?: FrontMatterError;
}

const OPEN_RE = /^---[ \t]*\n/;
const CLOSE_RE = /^---[ \t]*$/;

function normalizeSource(source: string): string {
  return source.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
}

/** Parses a YAML front matter block (text between the fences). `lineOffset` = file line of the block's first line - 1. */
export function parseFrontMatterYaml(raw: string, lineOffset = 1): { data: Record<string, unknown>; error?: FrontMatterError } {
  if (!raw.trim()) return { data: {} };
  let doc: Document;
  try {
    doc = parseDocument(raw, { uniqueKeys: false });
  } catch (err) {
    return { data: {}, error: { message: (err as Error).message } };
  }
  if (doc.errors.length) {
    const e = doc.errors[0];
    const line = e.linePos?.[0]?.line ?? (typeof e.pos?.[0] === "number" ? raw.slice(0, e.pos[0]).split("\n").length : undefined);
    return { data: {}, error: { message: e.message.split("\n")[0], ...(line ? { line: line + lineOffset } : {}) } };
  }
  const value = doc.toJS({ maxAliasCount: 100 }) as unknown;
  if (value === null || value === undefined) return { data: {} };
  if (typeof value !== "object" || Array.isArray(value)) {
    return { data: {}, error: { message: "Front matter must be a mapping (key: value lines).", line: 1 + lineOffset } };
  }
  return { data: toJsonSafe(value) as Record<string, unknown> };
}

// Dates (YAML 1.1 timestamps are not parsed by the core schema, but be
// safe) and other non-JSON values become strings.
function toJsonSafe(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toJsonSafe);
  if (value instanceof Map) return Object.fromEntries([...value].map(([k, v]) => [String(k), toJsonSafe(v)]));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = toJsonSafe(v);
    return out;
  }
  if (typeof value === "bigint") return Number(value);
  return value;
}

/** Splits a Markdown source into front matter, body and the raw YAML block. Never throws. */
export function splitFrontMatter(source: string): FrontMatterSplit {
  const text = normalizeSource(source ?? "");
  if (!OPEN_RE.test(text)) return { frontMatter: {}, body: text, raw: null, bodyLine: 1 };
  const afterOpen = text.slice(text.indexOf("\n") + 1);
  const lines = afterOpen.split("\n");
  let closeIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (CLOSE_RE.test(lines[i])) {
      closeIdx = i;
      break;
    }
  }
  if (closeIdx === -1) {
    // An opening fence without a closing one: not front matter (it may be
    // a thematic break) — but report it, it's almost always a mistake.
    return { frontMatter: {}, body: text, raw: null, bodyLine: 1, error: { message: "Front matter block is not closed (missing ---).", line: 1 } };
  }
  const raw = closeIdx === 0 ? "" : lines.slice(0, closeIdx).join("\n") + "\n";
  const body = lines.slice(closeIdx + 1).join("\n");
  const { data, error } = parseFrontMatterYaml(raw, 1);
  return { frontMatter: data, body, raw, bodyLine: closeIdx + 3, ...(error ? { error } : {}) };
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((v, i) => deepEqual(v, bb[i]));
  }
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

function dropUndefined(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) if (v !== undefined) out[k] = v;
  return out;
}

function freshPair(key: string, value: unknown): string {
  return stringify({ [key]: value }, { lineWidth: 0 });
}

// Text-level edit of the original block: untouched top-level pairs are
// copied verbatim (comments, quoting, flow style), changed ones are
// re-serialized in place, removed ones dropped, new ones appended.
// Returns null when the block can't be edited safely.
function spliceYaml(original: string, before: Record<string, unknown>, clean: Record<string, unknown>): string | null {
  const doc = parseDocument(original);
  if (doc.errors.length || !isMap(doc.contents)) return null;
  const items = doc.contents.items;
  const starts: number[] = [];
  for (const pair of items) {
    if (!isScalar(pair.key) || !pair.key.range) return null;
    starts.push(pair.key.range[0]);
  }
  if (!items.length) return null;
  let out = original.slice(0, starts[0]);
  const seen = new Set<string>();
  items.forEach((pair, i) => {
    const key = String((pair.key as { value: unknown }).value);
    const segEnd = i + 1 < items.length ? starts[i + 1] : original.length;
    const seg = original.slice(starts[i], segEnd);
    if (seen.has(key) || !(key in clean)) return;
    seen.add(key);
    if (deepEqual(before[key], clean[key])) {
      out += seg;
      return;
    }
    const valueEnd = isNode(pair.value) && pair.value.range ? pair.value.range[1] : (pair.key as { range: [number, number, number] }).range[1];
    const rest = original.slice(Math.min(valueEnd, segEnd), segEnd);
    out += freshPair(key, clean[key]).replace(/\n$/, "") + (rest.startsWith("\n") || rest.startsWith(" ") || rest.startsWith("\t") ? rest : "\n" + rest.replace(/^\n/, ""));
  });
  if (out && !out.endsWith("\n")) out += "\n";
  for (const [key, value] of Object.entries(clean)) if (!seen.has(key) && !(key in before)) out += freshPair(key, value);
  for (const [key, value] of Object.entries(clean)) if (!seen.has(key) && key in before) out += freshPair(key, value);
  const check = parseFrontMatterYaml(out);
  if (check.error || !deepEqual(check.data, clean)) return null;
  return out.trim() ? out : "";
}

/**
 * Serializes front matter to YAML (no fences, trailing newline, "" when empty).
 * With `original` (the raw block it was parsed from), the original document is
 * edited in place: unchanged keys keep their exact text, removed keys go, new
 * keys are appended.
 */
export function serializeFrontMatter(data: Record<string, unknown>, opts: { original?: string | null } = {}): string {
  const clean = dropUndefined(data);
  const original = opts.original;
  if (original != null && original.trim()) {
    const parsed = parseFrontMatterYaml(original);
    if (!parsed.error && deepEqual(parsed.data, clean)) return original.endsWith("\n") ? original : original + "\n";
    if (!parsed.error) {
      const spliced = spliceYaml(original, parsed.data, clean);
      if (spliced !== null) return spliced;
      const doc = parseDocument(original);
      if (!doc.errors.length && isMap(doc.contents)) {
        for (const key of Object.keys(parsed.data)) {
          if (!(key in clean)) doc.delete(key);
        }
        for (const [key, value] of Object.entries(clean)) {
          if (key in parsed.data && deepEqual(parsed.data[key], value)) continue;
          doc.set(key, doc.createNode(value));
        }
        const out = doc.toString({ lineWidth: 0 });
        return out.trim() ? out : "";
      }
    }
  }
  if (Object.keys(clean).length === 0) return "";
  return stringify(clean, { lineWidth: 0 });
}

/** Joins front matter and body into a Markdown source. No block is written when the front matter is empty and there was none. */
export function joinFrontMatter(frontMatter: Record<string, unknown>, body: string, opts: { original?: string | null } = {}): string {
  const yaml = serializeFrontMatter(frontMatter, opts);
  if (!yaml && opts.original == null) return body;
  return `---\n${yaml}---\n${body}`;
}

/** Re-serializes `source` with new front matter / body, editing the original YAML minimally. Returns `source` itself when nothing changed. */
export function updateMarkdownSource(source: string, frontMatter: Record<string, unknown>, body: string): string {
  const split = splitFrontMatter(source);
  if (!split.error && deepEqual(split.frontMatter, dropUndefined(frontMatter)) && split.body === body) return source;
  return joinFrontMatter(frontMatter, body, { original: split.error ? null : split.raw });
}

// ─── Validation ─────────────────────────────────────────────────────────

export interface FrontMatterIssue {
  key: string;
  message: string;
  severity: "error" | "warning";
}

type Check = (v: unknown) => string | null;

const isStr: Check = (v) => (typeof v === "string" ? null : "must be a string");
const isBool: Check = (v) => (typeof v === "boolean" ? null : "must be true or false");
const isNum: Check = (v) => (typeof v === "number" && Number.isFinite(v) ? null : "must be a number");
const isStrOrNull: Check = (v) => (v === null || typeof v === "string" ? null : "must be a string or null");
const isObj: Check = (v) => (v && typeof v === "object" && !Array.isArray(v) ? null : "must be a mapping");
const isStrList: Check = (v) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? null : "must be a list of strings");
const isTocLevel: Check = (v) => (typeof v === "number" && Number.isInteger(v) && v >= 2 && v <= 6 ? null : "must be an integer between 2 and 6");
const isTags: Check = (v) =>
  Array.isArray(v) && v.every((t) => typeof t === "string" || (t && typeof t === "object" && typeof (t as { label?: unknown }).label === "string"))
    ? null
    : "must be a list of strings or { label, permalink } objects";
const isLastUpdate: Check = (v) => {
  if (isObj(v)) return "must be a mapping with author and/or date";
  const o = v as Record<string, unknown>;
  if (o.author !== undefined && typeof o.author !== "string") return "author must be a string";
  if (o.date !== undefined && (typeof o.date !== "string" || Number.isNaN(Date.parse(o.date)))) return "date must be a date (YYYY-MM-DD)";
  return null;
};

const DOC_CHECKS: Record<string, Check> = {
  id: (v) => isStr(v) ?? ((v as string).includes("/") ? "must not contain '/'" : (v as string).trim() ? null : "must not be empty"),
  title: isStr,
  sidebar_label: isStr,
  sidebar_position: isNum,
  sidebar_class_name: isStr,
  sidebar_custom_props: isObj,
  displayed_sidebar: isStrOrNull,
  slug: isStr,
  description: isStr,
  keywords: isStrList,
  tags: isTags,
  image: isStr,
  hide_title: isBool,
  hide_table_of_contents: isBool,
  toc_min_heading_level: isTocLevel,
  toc_max_heading_level: isTocLevel,
  pagination_label: isStr,
  pagination_prev: isStrOrNull,
  pagination_next: isStrOrNull,
  custom_edit_url: isStrOrNull,
  parse_number_prefixes: isBool,
  draft: isBool,
  unlisted: isBool,
  last_update: isLastUpdate,
};

const BLOG_CHECKS: Record<string, Check> = {
  title: isStr,
  slug: isStr,
  date: (v) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? null : "must be a date (YYYY-MM-DD)"),
  authors: (v) => (typeof v === "string" || Array.isArray(v) ? null : "must be an author key or a list"),
  tags: isTags,
  description: isStr,
  image: isStr,
  draft: isBool,
  unlisted: isBool,
  hide_table_of_contents: isBool,
  keywords: isStrList,
};

function validateWith(checks: Record<string, Check>, fm: Record<string, unknown>): FrontMatterIssue[] {
  const issues: FrontMatterIssue[] = [];
  for (const [key, check] of Object.entries(checks)) {
    if (!(key in fm) || fm[key] === undefined) continue;
    const problem = check(fm[key]);
    if (problem) issues.push({ key, message: `"${key}" ${problem}.`, severity: "error" });
  }
  return issues;
}

/** Type checks of the known Docusaurus doc keys. Unknown keys are never reported. */
export function validateDocFrontMatter(fm: Record<string, unknown>): FrontMatterIssue[] {
  const issues = validateWith(DOC_CHECKS, fm);
  const min = fm.toc_min_heading_level;
  const max = fm.toc_max_heading_level;
  if (typeof min === "number" && typeof max === "number" && min > max) {
    issues.push({ key: "toc_min_heading_level", message: '"toc_min_heading_level" must be <= "toc_max_heading_level".', severity: "error" });
  }
  if (typeof fm.slug === "string" && /[?#]/.test(fm.slug)) {
    issues.push({ key: "slug", message: '"slug" must not contain "?" or "#".', severity: "error" });
  }
  return issues;
}

export function validateBlogFrontMatter(fm: Record<string, unknown>): FrontMatterIssue[] {
  return validateWith(BLOG_CHECKS, fm);
}

/** Applies a front matter patch: `null` / `undefined` removes the key, other values replace it. Key order is kept. */
export function patchFrontMatter(fm: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...fm };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined) delete out[k];
    else out[k] = v;
  }
  return out;
}
