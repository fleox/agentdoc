// Full-text search over docs (MiniSearch): one document per page (title,
// headings, text) and optionally one per section. `buildSearchDocuments`
// is shared by the `searchDocs` op (MiniSearch index below) and the
// publisher, which serializes the documents into its own static index
// format (`search-index-<locale>.json`, see src/publish/). Pure.

import MiniSearch, { type Options, type SearchResult } from "minisearch";
import { extractHeadings, markdownToPlainText } from "./markdownScan";
import type { ProjectModel } from "./project";

export interface SearchDocument {
  /** Unique: storeId, or "storeId#anchor" for sections. */
  id: string;
  storeId: string;
  docId: string;
  title: string;
  /** Section title (sections only). */
  section?: string;
  headings: string;
  text: string;
  permalink: string;
  version: string;
  locale: string;
  /** "Category › Sub-category" */
  breadcrumbs: string;
}

export const SEARCH_INDEX_OPTIONS: Options<SearchDocument> = {
  idField: "id",
  fields: ["title", "section", "headings", "text"],
  storeFields: ["storeId", "docId", "title", "section", "permalink", "breadcrumbs", "version", "locale"],
  searchOptions: { boost: { title: 4, section: 3, headings: 2 }, prefix: true, fuzzy: 0.15, combineWith: "AND" },
};

export interface BuildSearchDocumentsOptions {
  /** One entry per H2 / H3 section (permalink#anchor) in addition to the page. */
  sections?: boolean;
  /** Include unlisted docs (default false). Drafts are never indexed. */
  includeUnlisted?: boolean;
}

function splitSections(body: string): { id?: string; title?: string; text: string }[] {
  const headings = extractHeadings(body).filter((h) => h.level === 2 || h.level === 3);
  if (!headings.length) return [{ text: body }];
  const lines = body.split("\n");
  const out: { id?: string; title?: string; text: string }[] = [{ text: lines.slice(0, headings[0].line - 1).join("\n") }];
  headings.forEach((h, i) => {
    const end = i + 1 < headings.length ? headings[i + 1].line - 1 : lines.length;
    out.push({ id: h.id, title: h.text, text: lines.slice(h.line, end).join("\n") });
  });
  return out;
}

/** Search documents of a model. `bodies` defaults to `model.bodies`. */
export function buildSearchDocuments(model: ProjectModel, bodies?: Map<string, string>, opts: BuildSearchDocumentsOptions = {}): SearchDocument[] {
  const src = bodies ?? model.bodies ?? new Map<string, string>();
  const out: SearchDocument[] = [];
  for (const doc of model.docs) {
    if (doc.draft || (doc.unlisted && !opts.includeUnlisted)) continue;
    const body = src.get(doc.storeId) ?? "";
    const base = {
      storeId: doc.storeId,
      docId: doc.docId,
      title: doc.title,
      permalink: doc.permalink,
      version: doc.version,
      locale: doc.locale,
      breadcrumbs: doc.breadcrumbs
        .slice(0, -1)
        .map((b) => b.label)
        .join(" › "),
    };
    out.push({ ...base, id: doc.storeId, headings: doc.toc.map((t) => t.text).join("\n"), text: markdownToPlainText(body) });
    if (opts.sections) {
      for (const s of splitSections(body)) {
        if (!s.id) continue;
        out.push({ ...base, id: `${doc.storeId}#${s.id}`, section: s.title, permalink: `${doc.permalink}#${s.id}`, headings: "", text: markdownToPlainText(s.text) });
      }
    }
  }
  return out;
}

export function createSearchIndex(docs: SearchDocument[]): MiniSearch<SearchDocument> {
  const index = new MiniSearch<SearchDocument>(SEARCH_INDEX_OPTIONS);
  index.addAll(docs);
  return index;
}

export function loadSearchIndex(json: string): MiniSearch<SearchDocument> {
  return MiniSearch.loadJSON<SearchDocument>(json, SEARCH_INDEX_OPTIONS);
}

/** A ~`length`-char window of `text` around the first query term. */
export function makeExcerpt(text: string, query: string, length = 160): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lower = flat.toLowerCase();
  let pos = -1;
  for (const t of terms) {
    pos = lower.indexOf(t);
    if (pos !== -1) break;
  }
  if (pos === -1 || flat.length <= length) return flat.length <= length ? flat : flat.slice(0, length).trimEnd() + "…";
  const start = Math.max(0, pos - Math.floor(length / 3));
  const slice = flat.slice(start, start + length).trim();
  return (start > 0 ? "…" : "") + slice + (start + length < flat.length ? "…" : "");
}

export interface SearchHitLike {
  storeId: string;
  docId: string;
  title: string;
  permalink: string;
  score: number;
  excerpt: string;
}

/** Runs a query; falls back to OR when AND finds nothing. One hit per page. */
export function runSearch(index: MiniSearch<SearchDocument>, docs: Map<string, SearchDocument>, query: string, limit = 10): SearchHitLike[] {
  const q = query.trim();
  if (!q) return [];
  let results: SearchResult[] = index.search(q);
  if (!results.length) results = index.search(q, { combineWith: "OR" });
  const seen = new Set<string>();
  const hits: SearchHitLike[] = [];
  for (const r of results) {
    const storeId = r.storeId as string;
    if (seen.has(storeId)) continue;
    seen.add(storeId);
    const d = docs.get(r.id as string);
    hits.push({ storeId, docId: r.docId as string, title: r.title as string, permalink: r.permalink as string, score: r.score, excerpt: makeExcerpt(d?.text ?? "", q) });
    if (hits.length >= limit) break;
  }
  return hits;
}
