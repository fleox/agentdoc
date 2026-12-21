// ProjectModel: the resolved view of one version × locale of a docs
// project — doc ids, permalinks, titles, sidebars, prev / next, routes.
// Pure (no DOM, no store writes). Built by `buildProjectModel` from the
// raw store documents; shared by ops (getDoc, lint, move) and the
// publisher (src/publish/).
//
// CONTRACT (owned by agent A — see CLAUDE.md). Signatures are stable;
// add optional fields rather than changing existing ones.

import type {
  BlogAuthor,
  BlogPost,
  CategoryMeta,
  DocFrontMatter,
  DocPage,
  LocaleDef,
  Redirect,
  ResolvedSidebarItem,
  SidebarsDoc,
  SiteConfig,
  StandalonePage,
  VersionDef,
} from "./types";
import { CURRENT_VERSION } from "./types";
import { contentTitle, createExcerpt, extractHeadings, footnoteAnchors } from "./markdownScan";
import { htmlAnchors } from "./mdx";
import {
  blogPathInfo,
  docFilePath,
  docIdentity,
  docSlug,
  joinDocUrl,
  joinUrl,
  lastVersionName,
  localeBasePath,
  normalizeBaseUrl,
  normalizeRouteBasePath,
  normalizeTag,
  orderVersions,
  pageSlug,
  tagsBasePath,
  trimSlashes,
  versionBasePath,
  versionPathSegment,
  blogFolder,
  pagesFolder,
} from "./routes";
import {
  generatedIndexCategories,
  resolveSidebars,
  sidebarBreadcrumbs,
  sidebarDocIds,
  sidebarNavigation,
  toResolvedItems,
  type InternalSidebarItem,
  type NavItem,
  type SidebarDocInfo,
} from "./sidebar";
import { sha256Hex } from "./sha256";

/** Raw documents a ProjectModel is built from (straight from the store collections). */
export interface ProjectSource {
  site: SiteConfig;
  docs: DocPage[];
  categories: CategoryMeta[];
  sidebars: SidebarsDoc[];
  versions: VersionDef[];
  locales: LocaleDef[];
  blog: BlogPost[];
  authors: BlogAuthor[];
  pages: StandalonePage[];
  redirects: Redirect[];
}

export interface TocItem {
  id: string; // heading anchor
  text: string; // plain text
  level: number; // 2..6
}

export interface ResolvedDoc {
  storeId: string;
  docId: string; // Docusaurus doc id ("guides/install")
  version: string;
  locale: string;
  path: string; // relative to the docs folder
  filePath: string; // project path ("docs/guides/01-install.md")
  permalink: string; // site path incl. baseUrl ("/docs/guides/install")
  title: string; // front matter title > first H1 > id
  sidebarLabel: string;
  description?: string;
  sidebarId?: string; // sidebar that contains it (displayed_sidebar wins)
  breadcrumbs: { label: string; href?: string }[];
  prev?: { title: string; permalink: string };
  next?: { title: string; permalink: string };
  toc: TocItem[];
  tags: { label: string; permalink: string }[];
  draft: boolean;
  unlisted: boolean;
  /** Translation of this doc is older than its source (non-default locales). */
  translationStale?: boolean;
  /** Falls back to the default-locale doc (no translation exists). */
  fallback?: boolean;
  editUrl?: string;
  lastUpdate?: { date?: string; author?: string };
  // ── Additions (optional, agent A) ──
  /** Front matter of the page the doc is rendered from. */
  frontMatter?: DocFrontMatter;
  format?: "md" | "mdx";
  /** Docusaurus slug relative to the version root ("/guides/install"). */
  slug?: string;
  /** sidebar_position, else the file name's number prefix. */
  sidebarPosition?: number;
  /** H1 used as title (the theme hides a body H1 equal to it). */
  contentTitle?: string;
  /** Every heading id of the body, in order (all levels), then footnote and raw HTML (`id`, `<a name>`) anchors — for link checks. */
  anchors?: string[];
}

export interface GeneratedIndexPage {
  permalink: string;
  title: string;
  description?: string;
  sidebarId: string;
  categoryLabel: string;
  items: ResolvedSidebarItem[]; // the category's children (cards)
  breadcrumbs: { label: string; href?: string }[];
  prev?: { title: string; permalink: string };
  next?: { title: string; permalink: string };
  // ── Additions ──
  keywords?: string[];
  image?: string;
}

export type RouteKind = "doc" | "generatedIndex" | "tag" | "tagsList" | "blogList" | "blogPost" | "blogTag" | "page" | "search" | "redirect" | "notFound";

export interface RouteInfo {
  path: string; // site path incl. baseUrl, no trailing slash ("/" for the home)
  kind: RouteKind;
  version?: string;
  locale: string;
  ref?: string; // storeId of the doc / post / page, or the redirect target
  noIndex?: boolean;
  // ── Additions ──
  /** Blog list pages: 1-based page number; tag routes: the tag label. */
  page?: number;
  tag?: string;
}

/** Docs tag with the docs carrying it (docs tags pages). */
export interface ResolvedTag {
  label: string;
  permalink: string;
  docIds: string[];
}

export interface ResolvedBlogPost {
  storeId: string;
  locale: string;
  path: string;
  filePath: string;
  permalink: string;
  title: string;
  date: string; // ISO date (YYYY-MM-DD or full ISO)
  description?: string;
  authors: (Partial<BlogAuthor> & { name: string })[];
  tags: { label: string; permalink: string }[];
  draft: boolean;
  unlisted: boolean;
  fallback?: boolean;
  /** Body contains `<!-- truncate -->` (list pages show the part above it). */
  truncated: boolean;
  toc: TocItem[];
}

export interface ResolvedPage {
  storeId: string;
  locale: string;
  path: string;
  filePath: string;
  permalink: string;
  title: string;
  description?: string;
  fallback?: boolean;
  toc: TocItem[];
}

export interface ProjectModel {
  site: SiteConfig;
  version: VersionDef;
  locale: LocaleDef;
  /** All versions / locales (for dropdowns). */
  versions: VersionDef[];
  locales: LocaleDef[];
  docs: ResolvedDoc[];
  docsById: Map<string, ResolvedDoc>; // by docId
  docsByStoreId: Map<string, ResolvedDoc>;
  sidebars: Record<string, ResolvedSidebarItem[]>;
  generatedIndexes: GeneratedIndexPage[];
  routes: RouteInfo[];
  /** Problems found while resolving (duplicate ids / routes, unknown doc ids in sidebars…). */
  warnings: string[];
  // ── Additions (optional, agent A) ──
  /** Default locale code. */
  defaultLocale?: string;
  /** Site path of this version × locale docs root ("/fr/docs/next"). */
  versionBase?: string;
  /** Docs by path relative to the docs folder. */
  docsByPath?: Map<string, ResolvedDoc>;
  /** Body (Markdown, no front matter) of every resolved doc, by storeId. */
  bodies?: Map<string, string>;
  /** Sidebars with internal data (unlisted docs, category links). */
  internalSidebars?: Record<string, InternalSidebarItem[]>;
  tags?: ResolvedTag[];
  /** Blog posts of this locale (newest first) — only on the model that carries the site routes. */
  blog?: ResolvedBlogPost[];
  /** Standalone pages of this locale — only on the model that carries the site routes. */
  pages?: ResolvedPage[];
  /** Base path of the blog ("/blog", "/fr/blog"). */
  blogBase?: string;
  /** Site path of every non-doc route kind this model carries. */
  hasSiteRoutes?: boolean;
}

export interface BuildProjectModelOptions {
  version: string;
  locale: string;
  /**
   * Include the routes that don't depend on the docs version (blog, pages,
   * redirects, 404). Default: true for the last version (the one served
   * without a version segment), false for the others.
   */
  siteRoutes?: boolean;
}

const DEFAULT_TOC = { minHeadingLevel: 2, maxHeadingLevel: 3 };

/** Site config with defaults for the fields the model reads. */
export function normalizeSite(site: SiteConfig): SiteConfig {
  return {
    ...site,
    baseUrl: normalizeBaseUrl(site.baseUrl),
    i18n: { defaultLocale: site.i18n?.defaultLocale || "en", locales: site.i18n?.locales?.length ? site.i18n.locales : [site.i18n?.defaultLocale || "en"] },
    docs: { ...site.docs, routeBasePath: normalizeRouteBasePath(site.docs?.routeBasePath) },
  };
}

/** Every version of a project, newest released first, current first of all. Labels / paths filled in. */
export function projectVersions(site: SiteConfig, versions: VersionDef[]): VersionDef[] {
  const stored = new Map(versions.map((v) => [v.name, v]));
  const currentStored = stored.get(CURRENT_VERSION);
  const released = orderVersions(versions);
  let all: VersionDef[] = [{ id: CURRENT_VERSION, name: CURRENT_VERSION, ...currentStored }, ...released];
  const only = site.docs?.onlyIncludeVersions;
  if (only?.length) all = all.filter((v) => only.includes(v.name));
  const lastName = lastVersionName(site, versions);
  return all.map((v) => ({
    ...v,
    id: v.name,
    label: v.label ?? (v.name === CURRENT_VERSION ? "Next" : v.name),
    path: versionPathSegment(v, site, versions),
    banner: v.banner ?? (v.name === lastName ? "none" : v.name === CURRENT_VERSION ? "unreleased" : "unmaintained"),
  }));
}

export function projectLocales(site: SiteConfig, locales: LocaleDef[]): LocaleDef[] {
  const byCode = new Map(locales.map((l) => [l.code, l]));
  const codes = [...new Set([site.i18n.defaultLocale, ...(site.i18n.locales ?? []), ...locales.map((l) => l.code)])];
  return codes.map((code) => byCode.get(code) ?? { id: code, code, label: code });
}

function frontMatterTitleOf(fm: Record<string, unknown>): string | undefined {
  return typeof fm.title === "string" && fm.title.trim() ? fm.title : undefined;
}

export function tocOf(body: string, fm: Record<string, unknown>, site: SiteConfig): { toc: TocItem[]; anchors: string[] } {
  const headings = extractHeadings(body);
  const min = typeof fm.toc_min_heading_level === "number" ? fm.toc_min_heading_level : (site.tableOfContents?.minHeadingLevel ?? DEFAULT_TOC.minHeadingLevel);
  const max = typeof fm.toc_max_heading_level === "number" ? fm.toc_max_heading_level : (site.tableOfContents?.maxHeadingLevel ?? DEFAULT_TOC.maxHeadingLevel);
  return {
    toc: headings.filter((h) => h.level >= Math.max(2, min) && h.level <= max).map((h) => ({ id: h.id, text: h.text, level: h.level })),
    anchors: [...headings.map((h) => h.id), ...footnoteAnchors(body), ...htmlAnchors(body)],
  };
}

function navTitle(item: NavItem, docsById: Map<string, ResolvedDoc>): { title: string; permalink: string } | undefined {
  if (item.kind === "generatedIndex") return { title: item.label, permalink: item.permalink };
  const doc = docsById.get(item.docId);
  if (!doc) return undefined;
  const fm = doc.frontMatter ?? {};
  return { title: fm.pagination_label ?? fm.sidebar_label ?? item.label ?? doc.title, permalink: doc.permalink };
}

function docNavLink(doc: ResolvedDoc): { title: string; permalink: string } {
  const fm = doc.frontMatter ?? {};
  return { title: fm.pagination_label ?? fm.sidebar_label ?? doc.title, permalink: doc.permalink };
}

/** Builds the model of one version × locale. Throws only on programmer errors; data problems go to `warnings`. */
export function buildProjectModel(source: ProjectSource, opts: BuildProjectModelOptions): ProjectModel {
  const site = normalizeSite(source.site);
  const warnings: string[] = [];
  const defaultLocale = site.i18n.defaultLocale;
  const versions = projectVersions(site, source.versions);
  const locales = projectLocales(site, source.locales);
  let version = versions.find((v) => v.name === opts.version);
  if (!version) {
    warnings.push(`Unknown version "${opts.version}".`);
    version = { id: opts.version, name: opts.version, label: opts.version, path: opts.version };
  }
  const locale = locales.find((l) => l.code === opts.locale) ?? { id: opts.locale, code: opts.locale, label: opts.locale };
  const urlCtx = { site, versions: source.versions, version, locale };
  const versionBase = versionBasePath(urlCtx);
  const tagsBase = tagsBasePath(urlCtx);
  const parsePrefixes = site.docs.numberPrefixParser !== false;
  const isLast = version.name === lastVersionName(site, source.versions);
  const siteRoutes = opts.siteRoutes ?? isLast;

  // ── Docs of this version × locale (translations override by path) ──
  const sourceDocs = source.docs.filter((d) => d.version === version.name && d.locale === defaultLocale);
  const translations = new Map<string, DocPage>();
  if (locale.code !== defaultLocale) {
    for (const d of source.docs) if (d.version === version.name && d.locale === locale.code) translations.set(d.path, d);
    const sourcePaths = new Set(sourceDocs.map((d) => d.path));
    for (const path of translations.keys()) if (!sourcePaths.has(path)) warnings.push(`Translation ${locale.code}:${path} has no source doc; ignored.`);
  }
  const sortedDocs = [...sourceDocs].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const docs: ResolvedDoc[] = [];
  const bodies = new Map<string, string>();
  const docsById = new Map<string, ResolvedDoc>();
  const docsByStoreId = new Map<string, ResolvedDoc>();
  const docsByPath = new Map<string, ResolvedDoc>();
  const numberPrefixes = new Map<string, number | undefined>();
  const contentTitles = new Map<string, string | undefined>();
  const permalinkOwner = new Map<string, string>();

  for (const src of sortedDocs) {
    const tr = translations.get(src.path);
    const page = tr ?? src;
    const fm = (page.frontMatter ?? {}) as DocFrontMatter;
    // Ids and slugs come from the source doc (Docusaurus): a translation can't move a page.
    const srcFm = (src.frontMatter ?? {}) as DocFrontMatter;
    const ident = docIdentity(src.path, srcFm, { numberPrefixParser: parsePrefixes });
    const slug = docSlug(src.path, srcFm, { numberPrefixParser: parsePrefixes });
    const permalink = joinDocUrl(versionBase, slug);
    const cTitle = contentTitle(page.body ?? "");
    const title = frontMatterTitleOf(fm) ?? cTitle ?? ident.baseId;
    const { toc, anchors } = tocOf(page.body ?? "", fm, site);
    const filePath = docFilePath(page, defaultLocale);
    let editUrl: string | undefined;
    if (typeof fm.custom_edit_url === "string") editUrl = fm.custom_edit_url;
    else if (fm.custom_edit_url !== null && site.docs.editUrl) editUrl = site.docs.editUrl.replace(/\/?$/, "/") + docFilePath(src, defaultLocale);
    let lastUpdate: ResolvedDoc["lastUpdate"];
    if (fm.last_update && typeof fm.last_update === "object") lastUpdate = { ...fm.last_update };
    else if (site.docs.showLastUpdateTime || site.docs.showLastUpdateAuthor) {
      lastUpdate = {
        ...(site.docs.showLastUpdateTime && page.updatedAt ? { date: new Date(page.updatedAt).toISOString() } : {}),
        ...(site.docs.showLastUpdateAuthor && page.updatedBy ? { author: page.updatedBy } : {}),
      };
    }
    const tags = Array.isArray(fm.tags) ? fm.tags.filter((t) => typeof t === "string" || (t && typeof t === "object" && typeof t.label === "string")).map((t) => normalizeTag(t, tagsBase)) : [];
    const description = typeof fm.description === "string" ? fm.description : createExcerpt(page.body ?? "");
    const doc: ResolvedDoc = {
      storeId: page.id,
      docId: ident.id,
      version: version.name,
      locale: locale.code,
      path: src.path,
      filePath,
      permalink,
      title,
      sidebarLabel: fm.sidebar_label ?? title,
      ...(description ? { description } : {}),
      breadcrumbs: [],
      toc,
      tags,
      draft: fm.draft === true || srcFm.draft === true,
      unlisted: fm.unlisted === true || srcFm.unlisted === true,
      ...(tr && tr.translatedFrom ? { translationStale: tr.translatedFrom.hash !== sha256Hex(src.body ?? "") } : {}),
      ...(locale.code !== defaultLocale && !tr ? { fallback: true } : {}),
      ...(editUrl ? { editUrl } : {}),
      ...(lastUpdate && Object.keys(lastUpdate).length ? { lastUpdate } : {}),
      frontMatter: fm,
      format: page.format,
      slug,
      ...(typeof srcFm.sidebar_position === "number" ? { sidebarPosition: srcFm.sidebar_position } : ident.numberPrefix !== undefined ? { sidebarPosition: ident.numberPrefix } : {}),
      ...(cTitle ? { contentTitle: cTitle } : {}),
      anchors,
    };
    numberPrefixes.set(doc.docId, ident.numberPrefix);
    contentTitles.set(doc.docId, cTitle);
    if (docsById.has(doc.docId)) {
      warnings.push(`Duplicate doc id "${doc.docId}" (${docsById.get(doc.docId)!.filePath} and ${filePath}).`);
      continue;
    }
    if (!doc.draft) {
      const owner = permalinkOwner.get(permalink);
      if (owner) warnings.push(`Duplicate route "${permalink}" (${owner} and ${filePath}).`);
      else permalinkOwner.set(permalink, filePath);
    }
    docs.push(doc);
    bodies.set(doc.storeId, page.body ?? "");
    docsById.set(doc.docId, doc);
    docsByStoreId.set(doc.storeId, doc);
    docsByPath.set(doc.path, doc);
  }

  // ── Categories (translations override by dir) ──
  const catByDir = new Map<string, CategoryMeta>();
  for (const c of source.categories) if (c.version === version.name && c.locale === defaultLocale) catByDir.set(c.dir, c);
  if (locale.code !== defaultLocale) {
    for (const c of source.categories) if (c.version === version.name && c.locale === locale.code) catByDir.set(c.dir, { ...catByDir.get(c.dir), ...c });
  }

  // ── Sidebars ──
  const sidebarDocs: SidebarDocInfo[] = docs
    .filter((d) => !d.draft)
    .map((d) => ({ docId: d.docId, path: d.path, permalink: d.permalink, title: d.title, frontMatter: d.frontMatter ?? {}, numberPrefix: numberPrefixes.get(d.docId), unlisted: d.unlisted }));
  const sidebarsDoc = source.sidebars.find((s) => s.version === version.name || s.id === version.name);
  const resolved = resolveSidebars(sidebarsDoc?.sidebars ?? null, {
    docs: sidebarDocs,
    draftIds: new Set(docs.filter((d) => d.draft).map((d) => d.docId)),
    categories: [...catByDir.values()],
    versionBase,
    numberPrefixParser: parsePrefixes,
  });
  warnings.push(...resolved.warnings);

  // Docusaurus: the LAST sidebar containing a doc wins.
  const membership = new Map<string, string>();
  for (const [sid, items] of Object.entries(resolved.internal)) {
    for (const id of sidebarDocIds(items)) membership.set(id, sid);
  }
  // Docusaurus: doc pagination skips unlisted docs (and categories linking to
  // one); generated index pagination does not.
  const navs = new Map<string, NavItem[]>();
  const indexNavs = new Map<string, NavItem[]>();
  for (const [sid, items] of Object.entries(resolved.internal)) {
    const all = sidebarNavigation(items, { includeUnlisted: true });
    indexNavs.set(sid, all);
    navs.set(sid, all.filter((n) => !(n.kind === "doc" && docsById.get(n.docId)?.unlisted)));
  }

  for (const doc of docs) {
    const fm = doc.frontMatter ?? {};
    let sid: string | undefined;
    if (typeof fm.displayed_sidebar === "string") {
      if (resolved.internal[fm.displayed_sidebar]) sid = fm.displayed_sidebar;
      else warnings.push(`${doc.filePath}: displayed_sidebar "${fm.displayed_sidebar}" does not exist.`);
    } else if (fm.displayed_sidebar !== null) sid = membership.get(doc.docId);
    if (sid) doc.sidebarId = sid;
    if (sid) doc.breadcrumbs = sidebarBreadcrumbs(resolved.internal[sid], { docId: doc.docId }) ?? [];
    // Pagination: the doc's position in its own sidebar.
    const nav = sid ? navs.get(sid)! : [];
    const idx = nav.findIndex((n) => n.kind === "doc" && n.docId === doc.docId);
    let prev = idx > 0 ? navTitle(nav[idx - 1], docsById) : undefined;
    let next = idx >= 0 && idx < nav.length - 1 ? navTitle(nav[idx + 1], docsById) : undefined;
    if (fm.pagination_prev === null) prev = undefined;
    else if (typeof fm.pagination_prev === "string") {
      const target = docsById.get(fm.pagination_prev);
      if (target) prev = target.unlisted || target.draft ? undefined : docNavLink(target);
      else warnings.push(`${doc.filePath}: pagination_prev "${fm.pagination_prev}" is not a doc id.`);
    }
    if (fm.pagination_next === null) next = undefined;
    else if (typeof fm.pagination_next === "string") {
      const target = docsById.get(fm.pagination_next);
      if (target) next = target.unlisted || target.draft ? undefined : docNavLink(target);
      else warnings.push(`${doc.filePath}: pagination_next "${fm.pagination_next}" is not a doc id.`);
    }
    if (prev) doc.prev = prev;
    else delete doc.prev;
    if (next) doc.next = next;
    else delete doc.next;
  }

  // ── Generated index pages ──
  const generatedIndexes: GeneratedIndexPage[] = [];
  const seenIndex = new Set<string>();
  for (const [sid, items] of Object.entries(resolved.internal)) {
    const nav = indexNavs.get(sid)!;
    for (const cat of generatedIndexCategories(items)) {
      if (cat.link?.kind !== "generatedIndex" || seenIndex.has(cat.link.permalink)) continue;
      seenIndex.add(cat.link.permalink);
      const link = cat.link;
      const idx = nav.findIndex((n) => n.kind === "generatedIndex" && n.permalink === link.permalink);
      const prev = idx > 0 ? navTitle(nav[idx - 1], docsById) : undefined;
      const next = idx >= 0 && idx < nav.length - 1 ? navTitle(nav[idx + 1], docsById) : undefined;
      const owner = permalinkOwner.get(link.permalink);
      if (owner) warnings.push(`Duplicate route "${link.permalink}" (${owner} and the generated index of "${cat.label}").`);
      else permalinkOwner.set(link.permalink, `generated index "${cat.label}"`);
      generatedIndexes.push({
        permalink: link.permalink,
        title: link.title,
        ...(link.description ? { description: link.description } : {}),
        sidebarId: sid,
        categoryLabel: cat.label,
        items: toResolvedItems(cat.items),
        breadcrumbs: sidebarBreadcrumbs(items, { permalink: link.permalink }) ?? [],
        ...(prev ? { prev } : {}),
        ...(next ? { next } : {}),
        ...(link.keywords ? { keywords: link.keywords } : {}),
        ...(link.image ? { image: link.image } : {}),
      });
    }
  }

  // ── Tags ──
  const tagMap = new Map<string, ResolvedTag>();
  for (const doc of docs) {
    if (doc.draft || doc.unlisted) continue;
    for (const t of doc.tags) {
      const entry = tagMap.get(t.permalink) ?? { label: t.label, permalink: t.permalink, docIds: [] };
      entry.docIds.push(doc.docId);
      tagMap.set(t.permalink, entry);
    }
  }
  const tags = [...tagMap.values()].sort((a, b) => a.label.localeCompare(b.label));

  // ── Routes ──
  const noIndex = site.noIndex === true || version.noIndex === true;
  const routes: RouteInfo[] = [];
  for (const doc of docs) {
    if (doc.draft) continue;
    routes.push({ path: doc.permalink, kind: "doc", version: version.name, locale: locale.code, ref: doc.storeId, ...(noIndex || doc.unlisted ? { noIndex: true } : {}) });
  }
  for (const gi of generatedIndexes) routes.push({ path: gi.permalink, kind: "generatedIndex", version: version.name, locale: locale.code, ...(noIndex ? { noIndex: true } : {}) });
  if (tags.length) {
    routes.push({ path: tagsBase, kind: "tagsList", version: version.name, locale: locale.code, ...(noIndex ? { noIndex: true } : {}) });
    for (const t of tags) routes.push({ path: t.permalink, kind: "tag", version: version.name, locale: locale.code, tag: t.label, ...(noIndex ? { noIndex: true } : {}) });
  }

  const model: ProjectModel = {
    site,
    version,
    locale,
    versions,
    locales,
    docs,
    docsById,
    docsByStoreId,
    sidebars: resolved.sidebars,
    generatedIndexes,
    routes,
    warnings,
    defaultLocale,
    versionBase,
    docsByPath,
    bodies,
    internalSidebars: resolved.internal,
    tags,
    hasSiteRoutes: siteRoutes,
  };

  if (siteRoutes) addSiteRoutes(model, source, site, locale, defaultLocale, permalinkOwner);
  return model;
}

// ─── Blog, pages, redirects, 404 ──────────────────────────────────────────

function byPathWithFallback<T extends { path: string; locale: string }>(items: T[], locale: string, defaultLocale: string): { item: T; fallback: boolean }[] {
  const base = items.filter((i) => i.locale === defaultLocale);
  if (locale === defaultLocale) return base.map((item) => ({ item, fallback: false }));
  const tr = new Map(items.filter((i) => i.locale === locale).map((i) => [i.path, i]));
  const out = base.map((item) => (tr.has(item.path) ? { item: tr.get(item.path)!, fallback: false } : { item, fallback: true }));
  // Locale-only items (a blog post written only in that language).
  const basePaths = new Set(base.map((b) => b.path));
  for (const [path, item] of tr) if (!basePaths.has(path)) out.push({ item, fallback: false });
  return out;
}

function resolveAuthors(raw: unknown, fm: Record<string, unknown>, authors: Map<string, BlogAuthor>): ResolvedBlogPost["authors"] {
  const list = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  const out: ResolvedBlogPost["authors"] = [];
  for (const a of list) {
    if (typeof a === "string") {
      const def = authors.get(a);
      out.push(def ? { ...def } : { id: a, name: a });
    } else if (a && typeof a === "object") {
      const o = a as Record<string, unknown>;
      const key = typeof o.key === "string" ? authors.get(o.key) : undefined;
      const name = typeof o.name === "string" ? o.name : key?.name;
      if (name) out.push({ ...key, ...(o as Partial<BlogAuthor>), name });
    }
  }
  // Legacy single-author keys.
  if (!out.length && typeof fm.author === "string") {
    out.push({
      name: fm.author,
      ...(typeof fm.author_title === "string" ? { title: fm.author_title } : {}),
      ...(typeof fm.author_url === "string" ? { url: fm.author_url } : {}),
      ...(typeof fm.author_image_url === "string" ? { image_url: fm.author_image_url } : {}),
    });
  }
  return out;
}

function addSiteRoutes(model: ProjectModel, source: ProjectSource, site: SiteConfig, locale: LocaleDef, defaultLocale: string, owners: Map<string, string>): void {
  const localeBase = localeBasePath(site, locale);
  const noIndex = site.noIndex === true;
  const push = (r: RouteInfo, owner: string) => {
    const prev = owners.get(r.path);
    if (prev) model.warnings.push(`Duplicate route "${r.path}" (${prev} and ${owner}).`);
    else owners.set(r.path, owner);
    model.routes.push(noIndex ? { ...r, noIndex: true } : r);
  };

  // Blog
  const blogCfg = site.blog;
  if (blogCfg && blogCfg.enabled !== false) {
    const blogBase = joinUrl(localeBase, trimSlashes(blogCfg.routeBasePath ?? "blog"));
    model.blogBase = blogBase;
    const authors = new Map(source.authors.map((a) => [a.id, a]));
    const tagsBase = joinUrl(blogBase, "tags");
    const posts: ResolvedBlogPost[] = [];
    for (const { item: post, fallback } of byPathWithFallback(source.blog, locale.code, defaultLocale)) {
      const fm = (post.frontMatter ?? {}) as Record<string, unknown>;
      const info = blogPathInfo(post.path);
      const slug = typeof fm.slug === "string" && fm.slug ? fm.slug : info.slug;
      const date = typeof fm.date === "string" ? fm.date : (info.date ?? new Date(post.createdAt || 0).toISOString().slice(0, 10));
      const tags = Array.isArray(fm.tags) ? (fm.tags as (string | { label: string; permalink?: string })[]).filter((t) => typeof t === "string" || (t && typeof t.label === "string")).map((t) => normalizeTag(t, tagsBase)) : [];
      const description = typeof fm.description === "string" ? fm.description : createExcerpt(post.body ?? "");
      posts.push({
        storeId: post.id,
        locale: locale.code,
        path: post.path,
        filePath: `${blogFolder(post.locale, defaultLocale)}/${post.path}`,
        permalink: joinUrl(blogBase, slug),
        title: frontMatterTitleOf(fm) ?? contentTitle(post.body ?? "") ?? info.slug.split("/").pop() ?? post.path,
        date,
        ...(description ? { description } : {}),
        authors: resolveAuthors(fm.authors, fm, authors),
        tags,
        draft: fm.draft === true,
        unlisted: fm.unlisted === true,
        ...(fallback ? { fallback: true } : {}),
        truncated: /<!--\s*truncate\s*-->|\{\/\*\s*truncate\s*\*\/\}/.test(post.body ?? ""),
        toc: tocOf(post.body ?? "", fm, site).toc,
      });
    }
    posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.permalink.localeCompare(b.permalink)));
    model.blog = posts;
    const listed = posts.filter((p) => !p.draft && !p.unlisted);
    const perPage = blogCfg.postsPerPage && blogCfg.postsPerPage > 0 ? blogCfg.postsPerPage : 10;
    const pageCount = Math.max(1, Math.ceil(listed.length / perPage));
    for (let p = 1; p <= pageCount; p++) push({ path: p === 1 ? blogBase : joinUrl(blogBase, "page", String(p)), kind: "blogList", locale: locale.code, page: p }, "blog list");
    push({ path: joinUrl(blogBase, "archive"), kind: "blogList", locale: locale.code, tag: "archive" }, "blog archive");
    for (const post of posts) {
      if (post.draft) continue;
      push({ path: post.permalink, kind: "blogPost", locale: locale.code, ref: post.storeId, ...(post.unlisted ? { noIndex: true } : {}) }, post.filePath);
    }
    const blogTags = new Map<string, string>();
    for (const post of listed) for (const t of post.tags) blogTags.set(t.permalink, t.label);
    if (blogTags.size) {
      push({ path: tagsBase, kind: "blogTag", locale: locale.code }, "blog tags");
      for (const [permalink, label] of blogTags) push({ path: permalink, kind: "blogTag", locale: locale.code, tag: label }, `blog tag ${label}`);
    }
  }

  // Pages
  if (!site.pages || site.pages.enabled !== false) {
    const pages: ResolvedPage[] = [];
    for (const { item: page, fallback } of byPathWithFallback(source.pages, locale.code, defaultLocale)) {
      const fm = (page.frontMatter ?? {}) as Record<string, unknown>;
      const permalink = joinUrl(localeBase, pageSlug(page.path));
      const description = typeof fm.description === "string" ? fm.description : createExcerpt(page.body ?? "");
      pages.push({
        storeId: page.id,
        locale: locale.code,
        path: page.path,
        filePath: `${pagesFolder(page.locale, defaultLocale)}/${page.path}`,
        permalink,
        title: frontMatterTitleOf(fm) ?? contentTitle(page.body ?? "") ?? page.path.replace(/\.mdx?$/, ""),
        ...(description ? { description } : {}),
        ...(fallback ? { fallback: true } : {}),
        toc: tocOf(page.body ?? "", fm, site).toc,
      });
      if (fm.draft !== true) push({ path: permalink, kind: "page", locale: locale.code, ref: page.id, ...(fm.unlisted === true ? { noIndex: true } : {}) }, pages[pages.length - 1].filePath);
    }
    model.pages = pages;
  }

  // Redirects (default locale only: they are site paths)
  if (locale.code === defaultLocale) {
    for (const r of source.redirects) {
      const from = joinUrl(site.baseUrl, r.from);
      if (owners.has(from)) {
        model.warnings.push(`Redirect "${r.from}" shadows an existing page; ignored.`);
        continue;
      }
      push({ path: from, kind: "redirect", locale: locale.code, ref: r.to, noIndex: true }, `redirect ${r.from}`);
    }
  }

  model.routes.push({ path: joinUrl(localeBase, "404"), kind: "notFound", locale: locale.code, noIndex: true });
}
