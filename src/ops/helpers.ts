// Shared plumbing of the docs ops: typed store reads, the merged site
// config, the cached ProjectModel, path normalization and summaries.
// Not part of the public contract (not re-exported by ops/index.ts).

import { buildProjectModel, type ProjectModel, type ProjectSource, type ResolvedDoc } from "../core/project";
import { countWords } from "../core/markdownScan";
import { docStoreId, normalizeRelPath, parseDocStoreId, trimSlashes } from "../core/routes";
import {
  CURRENT_VERSION,
  type BlogAuthor,
  type BlogPost,
  type CategoryMeta,
  type DocPage,
  type LocaleDef,
  type Redirect,
  type SidebarsDoc,
  type SiteConfig,
  type StandalonePage,
  type VersionDef,
} from "../core/types";
import type { DataStore, StoredDoc } from "../data/types";
import { OpsError, type OpsContext } from "./context";
import type { DocRefOptions, DocSummary } from "./contract";
import { DEFAULT_SITE_CONFIG } from "./defaults";

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Deep merge for config: plain objects merge, everything else replaces. `null` in `over` removes the key. */
export function deepMerge<T>(base: T, over: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    if (v === null) delete out[k];
    else if (isPlainObject(v) && isPlainObject(out[k])) out[k] = deepMerge(out[k], v);
    else out[k] = v;
  }
  return out as T;
}

/** Mutable deep copy of a frozen store document. */
export function plain<T>(doc: T): T {
  return JSON.parse(JSON.stringify(doc)) as T;
}

// ─── Typed reads ────────────────────────────────────────────────────────

export function storedSite(store: DataStore): Partial<SiteConfig> | undefined {
  return store.get("config", "site") as unknown as Partial<SiteConfig> | undefined;
}

/** Site config with defaults (DEFAULT_SITE_CONFIG ← stored). */
export function siteOf(store: DataStore): SiteConfig {
  const stored = storedSite(store);
  return stored ? deepMerge(DEFAULT_SITE_CONFIG, plain(stored) as Record<string, unknown>) : plain(DEFAULT_SITE_CONFIG);
}

export function defaultLocaleOf(store: DataStore): string {
  return siteOf(store).i18n.defaultLocale;
}

export const docsOf = (store: DataStore) => store.list("docs") as unknown as DocPage[];
export const categoriesOf = (store: DataStore) => store.list("categories") as unknown as CategoryMeta[];
export const sidebarsOf = (store: DataStore) => store.list("sidebars") as unknown as SidebarsDoc[];
export const versionsOf = (store: DataStore) => store.list("versions") as unknown as VersionDef[];
export const localesOf = (store: DataStore) => store.list("locales") as unknown as LocaleDef[];
export const blogOf = (store: DataStore) => store.list("blog") as unknown as BlogPost[];
export const authorsOf = (store: DataStore) => store.list("authors") as unknown as BlogAuthor[];
export const pagesOf = (store: DataStore) => store.list("pages") as unknown as StandalonePage[];
export const redirectsOf = (store: DataStore) => store.list("redirects") as unknown as Redirect[];

export function projectSource(store: DataStore): ProjectSource {
  return {
    site: siteOf(store),
    docs: docsOf(store),
    categories: categoriesOf(store),
    sidebars: sidebarsOf(store),
    versions: versionsOf(store),
    locales: localesOf(store),
    blog: blogOf(store),
    authors: authorsOf(store),
    pages: pagesOf(store),
    redirects: redirectsOf(store),
  };
}

// ─── Cached models ──────────────────────────────────────────────────────

const MODEL_COLLECTIONS = ["config", "docs", "categories", "sidebars", "versions", "locales", "blog", "authors", "pages", "redirects"] as const;

interface ModelCache {
  refs: StoredDoc[][];
  models: Map<string, ProjectModel>;
}
const modelCache = new WeakMap<DataStore, ModelCache>();

function sameRefs(a: StoredDoc[][], b: StoredDoc[][]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return false;
    for (let j = 0; j < a[i].length; j++) if (a[i][j] !== b[i][j]) return false;
  }
  return true;
}

/** The ProjectModel of a version × locale, cached until a relevant collection changes. */
export function modelFor(store: DataStore, version?: string, locale?: string): ProjectModel {
  const refs = MODEL_COLLECTIONS.map((c) => store.list(c));
  let cache = modelCache.get(store);
  if (!cache || !sameRefs(cache.refs, refs)) {
    cache = { refs, models: new Map() };
    modelCache.set(store, cache);
  }
  const v = version ?? CURRENT_VERSION;
  const l = locale ?? defaultLocaleOf(store);
  const key = `${v}\u0000${l}`;
  let model = cache.models.get(key);
  if (!model) {
    model = buildProjectModel(projectSource(store), { version: v, locale: l });
    cache.models.set(key, model);
  }
  return model;
}

export function versionNames(store: DataStore): string[] {
  return [CURRENT_VERSION, ...versionsOf(store).map((v) => v.name).filter((n) => n !== CURRENT_VERSION)];
}

export function localeCodes(store: DataStore): string[] {
  const site = siteOf(store);
  return [...new Set([site.i18n.defaultLocale, ...site.i18n.locales, ...localesOf(store).map((l) => l.code)])];
}

export function requireVersion(store: DataStore, version: string | undefined): string {
  const v = version ?? CURRENT_VERSION;
  if (!versionNames(store).includes(v)) throw new OpsError("notFound", `Version "${v}" not found. Versions: ${versionNames(store).join(", ")}.`);
  return v;
}

export function requireLocale(store: DataStore, locale: string | undefined): string {
  const l = locale ?? defaultLocaleOf(store);
  if (!localeCodes(store).includes(l)) throw new OpsError("notFound", `Locale "${l}" not found. Locales: ${localeCodes(store).join(", ")}.`);
  return l;
}

export function scope(store: DataStore, opts: DocRefOptions = {}): { version: string; locale: string; defaultLocale: string } {
  return { version: requireVersion(store, opts.version), locale: requireLocale(store, opts.locale), defaultLocale: defaultLocaleOf(store) };
}

// ─── Paths ──────────────────────────────────────────────────────────────

/** Normalizes a docs-relative Markdown path: no leading "/", no "..", ".md" added when missing. */
export function normalizeMarkdownPath(input: string, opts: { format?: "md" | "mdx"; what?: string } = {}): string {
  const what = opts.what ?? "path";
  if (typeof input !== "string" || !input.trim()) throw new OpsError("validation", `A ${what} is required.`);
  let p = normalizeRelPath(input.trim().replace(/^\/+/, ""));
  if (p === null || !p) throw new OpsError("validation", `Invalid ${what} "${input}": it must stay inside its folder.`);
  if (!/\.mdx?$/i.test(p)) {
    if (/\.[a-z0-9]+$/i.test(p.split("/").pop() ?? "")) throw new OpsError("validation", `Invalid ${what} "${input}": Markdown files end with .md or .mdx.`);
    p += opts.format === "mdx" ? ".mdx" : ".md";
  }
  if (p.split("/").some((s) => s.startsWith("_") || s.startsWith("."))) throw new OpsError("validation", `Invalid ${what} "${input}": segments starting with "_" or "." are ignored by Docusaurus.`);
  if (/[\\:*?"<>|]/.test(p)) throw new OpsError("validation", `Invalid ${what} "${input}": unsupported characters.`);
  return p;
}

export function normalizeDir(input: string): string {
  const p = normalizeRelPath((input ?? "").trim().replace(/^\/+|\/+$/g, ""));
  if (p === null) throw new OpsError("validation", `Invalid folder "${input}".`);
  return p;
}

/** A permalink without the site baseUrl ("/base/docs/x" → "/docs/x") — the form redirects are stored in. */
export function withoutBase(site: SiteConfig, permalink: string): string {
  const base = "/" + trimSlashes(site.baseUrl ?? "/");
  if (base !== "/" && (permalink === base || permalink.startsWith(base + "/"))) return permalink.slice(base.length) || "/";
  return permalink;
}

// ─── Docs ───────────────────────────────────────────────────────────────

export function getPage(store: DataStore, storeId: string): DocPage | undefined {
  return store.get("docs", storeId) as unknown as DocPage | undefined;
}

export function summaryOf(resolved: ResolvedDoc, page: DocPage): DocSummary {
  return {
    storeId: resolved.storeId,
    docId: resolved.docId,
    version: resolved.version,
    locale: resolved.locale,
    path: resolved.path,
    filePath: resolved.filePath,
    permalink: resolved.permalink,
    title: resolved.title,
    sidebarLabel: resolved.sidebarLabel,
    ...(resolved.sidebarPosition !== undefined ? { sidebarPosition: resolved.sidebarPosition } : {}),
    ...(resolved.description ? { description: resolved.description } : {}),
    draft: resolved.draft,
    unlisted: resolved.unlisted,
    updatedAt: page.updatedAt ?? 0,
    words: countWords(page.body ?? ""),
  };
}

export function isDocStoreId(store: DataStore, ref: string): boolean {
  return !!parseDocStoreId(ref) && !!store.get("docs", ref);
}

export { docStoreId };

/** Drops load-time annotations (frontMatterError) before writing a page back. */
export function cleanPage<T extends object>(page: T): T {
  const { frontMatterError: _e, ...rest } = page as T & { frontMatterError?: unknown };
  return rest as T;
}

export function today(ctx: OpsContext): string {
  return new Date(ctx.now()).toISOString().slice(0, 10);
}

/**
 * The stored site config with a navbar dropdown (`docsVersionDropdown` /
 * `localeDropdown`) appended on the right when the navbar has none — what a
 * Docusaurus user adds by hand after the first version / second locale, so
 * readers can actually switch. null when the navbar already has one.
 */
export function withNavbarDropdown(store: DataStore, type: "docsVersionDropdown" | "localeDropdown", base?: Record<string, unknown>): Record<string, unknown> | null {
  const site = siteOf(store);
  const items = site.navbar?.items ?? [];
  if (items.some((i) => i.type === type)) return null;
  const stored = base ?? (plain(storedSite(store) ?? {}) as Record<string, unknown>);
  const navbar = { ...site.navbar, ...((stored.navbar as Record<string, unknown> | undefined) ?? {}) };
  return { ...stored, navbar: { ...navbar, items: [...items, { type, position: "right" }] } };
}
