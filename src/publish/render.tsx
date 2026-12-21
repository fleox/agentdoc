// Route → complete HTML document.
//
// Everything a theme template needs is resolved here into serializable
// props: navbar / footer chrome (with version and locale dropdowns that
// point at the same page in the other version / locale), the doc
// sidebar, TOC, breadcrumbs, pagination, Markdown rendered to HTML,
// head metadata (canonical, OpenGraph, hreflang, noindex). Pure apart
// from the shiki grammars loaded on demand.

import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import type { GeneratedIndexPage, ProjectModel, ProjectSource, ResolvedDoc, RouteInfo } from "../core/project";
import { toResolvedItems } from "../core/sidebar";
import { resolveBlogPostLink, resolveDocLink } from "../core/links";
import { applyTrailingSlash, joinUrl, localeBasePath, normalizeBaseUrl, stripBaseUrl, trimSlashes } from "../core/routes";
import type { FooterLinkColumn, NavbarItem, ResolvedSidebarItem, SiteConfig } from "../core/types";
import { CURRENT_VERSION } from "../core/types";
import { plural, themeStrings } from "../themes/strings";
import type {
  AuthorView,
  BlogPostCard,
  Crumb,
  NavLink,
  PageHead,
  ResolvedNavItem,
  SidebarView,
  SiteChrome,
  ThemeManifest,
  ThemeStrings,
  TocItemView,
} from "../themes/types";
import { htmlToText, isSafeUrl } from "./html";
import { renderMarkdown, type MarkdownIssue, type MarkdownResult } from "./markdown";
import { sanitizeHtml } from "./markdown/sanitize";
import type { DocCard } from "./markdown/types";

// ─── Context ─────────────────────────────────────────────────────────────

export interface RenderContext {
  source: ProjectSource;
  /** The model of the route's version × locale. */
  model: ProjectModel;
  /** Every model of the build (version dropdown, hreflang alternates). */
  models: ProjectModel[];
  theme: ThemeManifest;
  /** Theme strings of this locale (themeStrings(locale, code.json overrides)). */
  strings: ThemeStrings;
  /** Project paths of the stored assets (image links). Without it, assets are never reported missing. */
  assetPaths?: Set<string>;
  /** Collects warnings ("<file>: <message>"). */
  warn?: (message: string) => void;
}

export function createRenderContext(input: Omit<RenderContext, "strings"> & { strings?: ThemeStrings; codeStrings?: Record<string, unknown> | null }): RenderContext {
  return {
    ...input,
    strings: input.strings ?? themeStrings(input.model.locale.code, input.codeStrings),
  };
}

const THEME_ASSETS_DIR = "theme-assets";

export function themeAssetPaths(themeId: string): { css: string; js: string } {
  return { css: `${THEME_ASSETS_DIR}/${themeId}.css`, js: `${THEME_ASSETS_DIR}/${themeId}.js` };
}

export function searchIndexPath(locale: string): string {
  return `search-index-${locale}.json`;
}

// ─── URL helpers ─────────────────────────────────────────────────────────

const isExternal = (href: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href);

/** Site-relative config path ("img/logo.svg", "/img/logo.svg") → URL with baseUrl. External URLs unchanged. */
export function siteUrl(site: SiteConfig, path: string): string {
  if (!path || isExternal(path) || path.startsWith("#")) return path;
  const base = normalizeBaseUrl(site.baseUrl);
  if (path.startsWith(base) && base !== "/") return path;
  return joinUrl(base, path) + (path.endsWith("/") && path !== "/" ? "/" : "");
}

/** siteUrl for config / front matter URLs: undefined when the value is not a safe URL (javascript:, vbscript:, data:text/html…). */
export function safeSiteUrl(site: SiteConfig, path: string | undefined, allowDataImage = false): string | undefined {
  if (!path || !isSafeUrl(path, allowDataImage)) return undefined;
  return siteUrl(site, path);
}

/** Absolute URL of a site path (canonical, sitemap, feeds). */
export function absoluteUrl(site: SiteConfig, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return site.url.replace(/\/+$/, "") + (path.startsWith("/") ? path : "/" + path);
}

/** Public form of a route (trailing slash rule). */
export function publicPath(site: SiteConfig, path: string): string {
  return applyTrailingSlash(path, site.trailingSlash);
}

/** Site path of an asset project path: static/** at the root, other files at their project path. */
export function assetSitePath(site: SiteConfig, projectPath: string): string {
  const rel = projectPath.startsWith("static/") ? projectPath.slice("static/".length) : projectPath;
  return joinUrl(normalizeBaseUrl(site.baseUrl), rel);
}

/** Upload path (no baseUrl, no leading slash) of an asset project path. */
export function assetFilePath(projectPath: string): string {
  return projectPath.startsWith("static/") ? projectPath.slice("static/".length) : projectPath;
}

function stripLocale(model: ProjectModel, path: string): string {
  const base = localeBasePath(model.site, model.locale);
  if (base === "/") return path;
  if (path === base) return "/";
  return path.startsWith(base + "/") ? path.slice(base.length) : path;
}

// ─── Chrome (navbar, footer…) ────────────────────────────────────────────

function firstHref(items: ResolvedSidebarItem[]): string | undefined {
  for (const item of items) {
    if (item.type === "doc") return item.href;
    if (item.type === "category") {
      if (item.href) return item.href;
      const inner = firstHref(item.items);
      if (inner) return inner;
    }
  }
  return undefined;
}

function routeExists(model: ProjectModel, path: string): boolean {
  return model.routes.some((r) => r.path === path) || model.docs.some((d) => d.permalink === path);
}

/** Equivalent of a page in another model (same doc id, else same path), or that model's entry point. */
export function equivalentPath(from: ProjectModel, to: ProjectModel, route: RouteInfo): { href: string; exact: boolean } {
  if (route.kind === "doc" && route.ref) {
    const doc = from.docsByStoreId.get(route.ref);
    const target = doc ? to.docsById.get(doc.docId) : undefined;
    if (target && !target.draft) return { href: target.permalink, exact: true };
  }
  const rel = stripLocale(from, route.path);
  const toBase = localeBasePath(to.site, to.locale);
  let candidate = toBase === "/" ? rel : rel === "/" ? toBase : toBase + rel;
  if (from.version.name !== to.version.name && from.versionBase && to.versionBase && candidate.startsWith(from.versionBase)) {
    candidate = to.versionBase + candidate.slice(from.versionBase.length);
  }
  if (routeExists(to, candidate)) return { href: candidate, exact: true };
  return { href: modelEntry(to), exact: false };
}

/** First page of a model's docs (version root, first sidebar item, first doc). */
export function modelEntry(model: ProjectModel): string {
  if (model.versionBase && routeExists(model, model.versionBase)) return model.versionBase;
  const sidebar = Object.values(model.sidebars)[0];
  return (sidebar && firstHref(sidebar)) ?? model.docs.find((d) => !d.draft && !d.unlisted)?.permalink ?? localeBasePath(model.site, model.locale);
}

function navLink(ctx: RenderContext, item: { label?: string; to?: string; href?: string; target?: string; className?: string }, activePath: string): NavLink | null {
  const label = item.label ?? "";
  if (item.href) {
    if (!isSafeUrl(item.href)) return null;
    const external = isExternal(item.href);
    return { label, href: external ? item.href : siteUrl(ctx.model.site, item.href), external, target: item.target, className: item.className };
  }
  if (item.to !== undefined) {
    const href = isExternal(item.to) ? item.to : joinUrl(localeBasePath(ctx.model.site, ctx.model.locale), item.to);
    return { label, href: publicPath(ctx.model.site, href), active: href === activePath, target: item.target, className: item.className };
  }
  return null;
}

function resolveNavItems(ctx: RenderContext, items: NavbarItem[], route: RouteInfo, doc?: ResolvedDoc): ResolvedNavItem[] {
  const { model } = ctx;
  const out: ResolvedNavItem[] = [];
  for (const item of items) {
    const position = item.position ?? "left";
    switch (item.type ?? "default") {
      case "docSidebar": {
        const sidebar = item.sidebarId ? model.sidebars[item.sidebarId] : undefined;
        const href = sidebar ? firstHref(sidebar) : undefined;
        if (!href) {
          ctx.warn?.(`navbar: docSidebar item "${item.label ?? item.sidebarId}" points to an unknown or empty sidebar "${item.sidebarId}" (${model.version.name}/${model.locale.code})`);
          break;
        }
        out.push({ kind: "link", position, label: item.label ?? item.sidebarId ?? "", href: publicPath(model.site, href), active: !!doc && doc.sidebarId === item.sidebarId, className: item.className });
        break;
      }
      case "doc": {
        const target = item.docId ? model.docsById.get(item.docId) : undefined;
        if (!target) {
          ctx.warn?.(`navbar: doc item "${item.label ?? item.docId}" points to an unknown doc "${item.docId}" (${model.version.name}/${model.locale.code})`);
          break;
        }
        out.push({ kind: "link", position, label: item.label ?? target.sidebarLabel, href: publicPath(model.site, target.permalink), active: route.path === target.permalink, className: item.className });
        break;
      }
      case "docsVersionDropdown": {
        const versions = ctx.models.filter((m) => m.locale.code === model.locale.code);
        if (versions.length < 2) break;
        out.push({
          kind: "dropdown",
          position,
          label: model.version.label ?? model.version.name,
          className: "navbar-versions",
          items: versions.map((m) => ({ label: m.version.label ?? m.version.name, href: publicPath(model.site, equivalentPath(model, m, route).href), active: m.version.name === model.version.name })),
        });
        break;
      }
      case "localeDropdown": {
        const locales = ctx.models.filter((m) => m.version.name === model.version.name);
        if (locales.length < 2) break;
        out.push({
          kind: "dropdown",
          position,
          label: model.locale.label ?? model.locale.code,
          className: "navbar-locales",
          items: locales.map((m) => ({ label: m.locale.label ?? m.locale.code, href: publicPath(model.site, equivalentPath(model, m, route).href), active: m.locale.code === model.locale.code })),
        });
        break;
      }
      case "search":
        out.push({ kind: "search", position });
        break;
      case "html":
        if (item.value) out.push({ kind: "html", position, value: sanitizeHtml(item.value), className: item.className });
        break;
      case "dropdown": {
        const links = (item.items ?? []).map((i) => navLink(ctx, i, route.path)).filter((l): l is NavLink => !!l);
        out.push({ kind: "dropdown", position, label: item.label ?? "", items: links, active: links.some((l) => l.active), className: item.className });
        break;
      }
      default: {
        if (item.items?.length) {
          const links = item.items.map((i) => navLink(ctx, i, route.path)).filter((l): l is NavLink => !!l);
          out.push({ kind: "dropdown", position, label: item.label ?? "", items: links, className: item.className });
          break;
        }
        const link = navLink(ctx, item, route.path);
        if (link) out.push({ kind: "link", position, ...link });
      }
    }
  }
  return out;
}

function searchEnabled(site: SiteConfig): boolean {
  return site.search?.enabled !== false;
}

/** Site path of the search page of a locale. */
export function searchPagePath(site: SiteConfig, locale: ProjectModel["locale"]): string {
  return joinUrl(localeBasePath(site, locale), "search");
}

export function buildChrome(ctx: RenderContext, route: RouteInfo, doc?: ResolvedDoc): SiteChrome {
  const { model, theme, strings } = ctx;
  const site = model.site;
  const base = normalizeBaseUrl(site.baseUrl);
  const assets = themeAssetPaths(theme.id);
  const footer = site.footer
    ? {
        style: site.footer.style ?? "light",
        columns: (site.footer.links ?? []).map((col: FooterLinkColumn) => ({
          title: col.title,
          items: col.items
            .map((i) => (i.html ? { html: sanitizeHtml(i.html) } : navLink(ctx, i, route.path)))
            .filter((i): i is NavLink | { html: string } => !!i),
        })),
        copyrightHtml: site.footer.copyright ? sanitizeHtml(site.footer.copyright) : undefined,
        logo: site.footer.logo && safeSiteUrl(site, site.footer.logo.src, true) ? { src: safeSiteUrl(site, site.footer.logo.src, true)!, alt: site.footer.logo.alt ?? "", href: safeSiteUrl(site, site.footer.logo.href) } : undefined,
      }
    : null;
  const logo = site.navbar?.logo;
  return {
    title: site.title,
    tagline: site.tagline,
    lang: model.locale.htmlLang ?? model.locale.code,
    dir: model.locale.direction ?? "ltr",
    locale: model.locale.code,
    baseUrl: base,
    homeHref: publicPath(site, localeBasePath(site, model.locale)),
    assets: { css: base + assets.css, js: base + assets.js },
    favicon: safeSiteUrl(site, site.favicon, true),
    navbar: {
      title: site.navbar?.title ?? site.title,
      logo: safeSiteUrl(site, logo?.src, true)
        ? {
            src: safeSiteUrl(site, logo!.src, true)!,
            srcDark: safeSiteUrl(site, logo!.srcDark, true),
            alt: logo!.alt ?? site.title,
            href: safeSiteUrl(site, logo!.href) ?? publicPath(site, localeBasePath(site, model.locale)),
            target: logo!.target,
          }
        : undefined,
      items: resolveNavItems(ctx, site.navbar?.items ?? [], route, doc),
      hideOnScroll: site.navbar?.hideOnScroll,
    },
    footer,
    announcement: site.announcementBar?.content
      ? {
          id: site.announcementBar.id ?? "announcement",
          html: sanitizeHtml(site.announcementBar.content),
          backgroundColor: site.announcementBar.backgroundColor,
          textColor: site.announcementBar.textColor,
          closeable: site.announcementBar.isCloseable !== false,
        }
      : null,
    colorMode: {
      defaultMode: site.colorMode?.defaultMode ?? "light",
      disableSwitch: site.colorMode?.disableSwitch === true,
      respectPrefersColorScheme: site.colorMode?.respectPrefersColorScheme === true,
    },
    search: {
      enabled: searchEnabled(site),
      indexUrl: base + searchIndexPath(model.locale.code),
      pageUrl: publicPath(site, searchPagePath(site, model.locale)),
    },
    sidebarHideable: site.sidebar?.hideable === true,
    strings,
  };
}

// ─── Head ────────────────────────────────────────────────────────────────

function alternates(ctx: RenderContext, route: RouteInfo): PageHead["alternates"] {
  const { model } = ctx;
  const peers = ctx.models.filter((m) => m.version.name === model.version.name);
  if (peers.length < 2) return [];
  const out: PageHead["alternates"] = [];
  let xDefault: string | undefined;
  for (const peer of peers) {
    const eq = peer === model ? { href: route.path, exact: true } : equivalentPath(model, peer, route);
    if (!eq.exact) continue;
    const href = absoluteUrl(model.site, publicPath(model.site, eq.href));
    out.push({ hreflang: peer.locale.htmlLang ?? peer.locale.code, href });
    if (peer.locale.code === (model.defaultLocale ?? model.site.i18n.defaultLocale)) xDefault = href;
  }
  if (xDefault) out.push({ hreflang: "x-default", href: xDefault });
  return out;
}

function pageHead(
  ctx: RenderContext,
  route: RouteInfo,
  input: { title?: string; description?: string; keywords?: string[]; image?: string; ogType?: "website" | "article"; noIndex?: boolean; hasMermaid?: boolean; meta?: PageHead["meta"] },
): PageHead {
  const site = ctx.model.site;
  const isHome = route.path === localeBasePath(site, ctx.model.locale);
  const title = input.title && input.title !== site.title ? `${input.title} | ${site.title}` : isHome && site.tagline ? `${site.title} | ${site.tagline}` : site.title;
  const image = input.image ?? site.image;
  return {
    title,
    description: input.description,
    keywords: input.keywords,
    canonical: absoluteUrl(site, publicPath(site, route.path)),
    image: safeSiteUrl(site, image) ? absoluteUrl(site, safeSiteUrl(site, image)!) : undefined,
    noIndex: !!(input.noIndex || route.noIndex || site.noIndex),
    ogType: input.ogType ?? "website",
    alternates: route.noIndex ? [] : alternates(ctx, route),
    meta: input.meta,
    hasMermaid: !!input.hasMermaid,
  };
}

// ─── Markdown with project links ─────────────────────────────────────────

interface LinkSource {
  path: string;
  permalink: string;
  filePath: string;
  docId?: string;
  anchors?: string[];
  /** Blog posts: blog-relative path, so `.md` links to other posts resolve to their permalinks. */
  blogPath?: string;
}

function renderBody(ctx: RenderContext, from: LinkSource, body: string, docCards?: DocCard[]): Promise<MarkdownResult> {
  const { model } = ctx;
  const site = model.site;
  const base = normalizeBaseUrl(site.baseUrl);
  const assetExists = ctx.assetPaths ? (p: string) => ctx.assetPaths!.has(p) : undefined;
  return renderMarkdown(body, {
    strings: ctx.strings,
    docCards,
    ...(site.prism?.magicComments?.length ? { magicComments: site.prism.magicComments } : {}),
    // Docusaurus `markdown.emoji` (default true) — an unmodeled config key.
    emoji: (site.extra?.markdown as { emoji?: unknown } | undefined)?.emoji !== false,
    resolveLink: (href) => {
      if (from.blogPath !== undefined) {
        const post = resolveBlogPostLink(model, from.blogPath, href);
        if (post) return { href: publicPermalink(site, post), broken: false };
      }
      const r = resolveDocLink(model, from, href, { assetExists });
      if (r.kind === "doc") return { href: r.broken ? href : publicPermalink(site, r.href), broken: r.broken };
      if (r.kind === "asset") return { href: r.assetPath && (!assetExists || assetExists(r.assetPath)) ? assetHref(site, r.assetPath, href) : rootRelative(base, href), broken: r.broken };
      if (r.kind === "route") return { href: publicPermalink(site, rootRelative(base, href)) };
      return { href };
    },
    resolveAsset: (src) => {
      const r = resolveDocLink(model, from, src, { assetExists });
      if (r.kind === "asset" && r.assetPath) return { href: assetHref(site, r.assetPath, src), broken: r.broken };
      return { href: rootRelative(base, src) };
    },
  });
}

function assetHref(site: SiteConfig, assetPath: string, original: string): string {
  const hash = /[?#].*$/.exec(original)?.[0] ?? "";
  return assetSitePath(site, assetPath) + hash;
}

/** Absolute site links in Markdown are relative to the baseUrl (like Docusaurus' <Link>). */
function rootRelative(base: string, href: string): string {
  if (!href.startsWith("/") || href.startsWith("//") || base === "/") return href;
  if (href.startsWith(base) || href === base.slice(0, -1)) return href;
  return base + href.slice(1);
}

function publicPermalink(site: SiteConfig, href: string): string {
  const m = /^([^?#]*)(.*)$/.exec(href)!;
  return publicPath(site, m[1]) + m[2];
}

function filterToc(toc: TocItemView[], site: SiteConfig, fm: Record<string, unknown>): TocItemView[] {
  const min = typeof fm.toc_min_heading_level === "number" ? fm.toc_min_heading_level : (site.tableOfContents?.minHeadingLevel ?? 2);
  const max = typeof fm.toc_max_heading_level === "number" ? fm.toc_max_heading_level : (site.tableOfContents?.maxHeadingLevel ?? 3);
  return toc.filter((t) => t.level >= Math.max(2, min) && t.level <= max);
}

function reportIssues(ctx: RenderContext, file: string, issues: MarkdownIssue[]): void {
  if (!ctx.warn) return;
  for (const issue of issues) ctx.warn(`${file}${issue.line ? `:${issue.line}` : ""}: [${issue.rule}] ${issue.message}`);
}

// ─── Cards & sidebars ────────────────────────────────────────────────────

export function sidebarCards(model: ProjectModel, items: ResolvedSidebarItem[]): DocCard[] {
  const out: DocCard[] = [];
  for (const item of items) {
    if (item.type === "doc") {
      out.push({ title: item.label, href: publicPath(model.site, item.href), kind: "doc", description: model.docsById.get(item.docId)?.description });
    } else if (item.type === "link") {
      out.push({ title: item.label, href: item.href, kind: "link" });
    } else if (item.type === "category") {
      const href = item.href ?? firstHref(item.items);
      if (href) out.push({ title: item.label, href: publicPath(model.site, href), kind: "category", count: item.items.length });
    }
  }
  return out;
}

function findCategoryByHref(items: ResolvedSidebarItem[], href: string): Extract<ResolvedSidebarItem, { type: "category" }> | undefined {
  for (const item of items) {
    if (item.type !== "category") continue;
    if (item.href === href) return item;
    const inner = findCategoryByHref(item.items, href);
    if (inner) return inner;
  }
  return undefined;
}

function findParentItems(items: ResolvedSidebarItem[], href: string): ResolvedSidebarItem[] | undefined {
  for (const item of items) {
    if (item.type === "doc" && item.href === href) return items;
    if (item.type === "category") {
      const inner = findParentItems(item.items, href);
      if (inner) return inner;
    }
  }
  return undefined;
}

/** Cards of <DocCardList /> on a doc: its category's items (doc = category link), else its siblings. */
function docCardsFor(model: ProjectModel, doc: ResolvedDoc): DocCard[] {
  const sidebar = doc.sidebarId ? model.sidebars[doc.sidebarId] : undefined;
  if (!sidebar) return [];
  const category = findCategoryByHref(sidebar, doc.permalink);
  if (category) return sidebarCards(model, category.items);
  const siblings = findParentItems(sidebar, doc.permalink) ?? [];
  return sidebarCards(model, siblings.filter((i) => !(i.type === "doc" && i.href === doc.permalink)));
}

/** Sidebar items ready for a theme: html items sanitized, internal hrefs in their public form. */
function sidebarForTheme(site: SiteConfig, items: ResolvedSidebarItem[]): ResolvedSidebarItem[] {
  const pub = (href: string) => (isExternal(href) ? href : publicPermalink(site, href));
  return items.map((item) => {
    switch (item.type) {
      case "html":
        return { ...item, value: sanitizeHtml(item.value) };
      case "doc":
      case "link":
        return { ...item, href: pub(item.href) };
      case "category":
        return { ...item, ...(item.href ? { href: pub(item.href) } : {}), items: sidebarForTheme(site, item.items) };
    }
  });
}

function sidebarView(model: ProjectModel, sidebarId: string | undefined, active: string, unlistedDocId?: string): SidebarView | null {
  if (!sidebarId) return null;
  // An unlisted doc's page shows its own (active) item, as in Docusaurus.
  const internal = unlistedDocId ? model.internalSidebars?.[sidebarId] : undefined;
  const items = internal ? toResolvedItems(internal, { activeDocId: unlistedDocId }) : model.sidebars[sidebarId];
  if (!items?.length) return null;
  return { items: sidebarForTheme(model.site, items), activeHref: publicPath(model.site, active) };
}

function crumbs(list: { label: string; href?: string }[], site: SiteConfig): Crumb[] {
  if (site.docs?.breadcrumbs === false) return [];
  return list.map((c) => ({ label: c.label, href: c.href ? publicPath(site, c.href) : undefined }));
}

function pager(site: SiteConfig, link?: { title: string; permalink: string }) {
  return link ? { title: link.title, permalink: publicPath(site, link.permalink) } : undefined;
}

// ─── Documents ───────────────────────────────────────────────────────────

function documentHtml(ctx: RenderContext, route: RouteInfo, head: PageHead, body: ReactElement, mobileSidebar?: SidebarView | null, doc?: ResolvedDoc): string {
  const Base = ctx.theme.templates.base;
  const site = buildChrome(ctx, route, doc);
  return "<!doctype html>" + renderToStaticMarkup(
    <Base site={site} head={head} path={route.path} kind={route.kind} mobileSidebar={mobileSidebar}>
      {body}
    </Base>,
  );
}

function formatDate(date: string | undefined, locale: string): string | undefined {
  if (!date) return undefined;
  const d = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
  if (Number.isNaN(d.getTime())) return date;
  try {
    return new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(d);
  } catch {
    return date.slice(0, 10);
  }
}

function versionBanner(ctx: RenderContext, route: RouteInfo): { kind: "unreleased" | "unmaintained"; versionLabel: string; latestHref?: string } | undefined {
  const { model } = ctx;
  const banner = model.version.banner;
  if (banner !== "unreleased" && banner !== "unmaintained") return undefined;
  const peers = ctx.models.filter((m) => m.locale.code === model.locale.code && m !== model);
  const latest = peers.find((m) => m.version.banner === "none" || m.version.path === "") ?? peers.find((m) => m.version.name !== CURRENT_VERSION);
  if (!latest && peers.length === 0) return undefined;
  return { kind: banner, versionLabel: model.version.label ?? model.version.name, latestHref: latest ? publicPath(model.site, equivalentPath(model, latest, route).href) : undefined };
}

async function renderDoc(ctx: RenderContext, route: RouteInfo): Promise<string> {
  const { model, theme } = ctx;
  const site = model.site;
  const doc = route.ref ? model.docsByStoreId.get(route.ref) : undefined;
  if (!doc) throw new Error(`Unknown doc for route ${route.path}`);
  const page = ctx.source.docs.find((d) => d.id === doc.storeId);
  const body = model.bodies?.get(doc.storeId) ?? page?.body ?? "";
  const fm = (doc.frontMatter ?? page?.frontMatter ?? {}) as Record<string, unknown>;
  const md = await renderBody(ctx, doc, body, docCardsFor(model, doc));
  reportIssues(ctx, doc.filePath, md.issues);
  const sidebar = sidebarView(model, doc.sidebarId, doc.permalink, doc.unlisted ? doc.docId : undefined);
  const showLastTime = site.docs?.showLastUpdateTime === true;
  const showLastAuthor = site.docs?.showLastUpdateAuthor === true;
  const lastUpdate =
    doc.lastUpdate && (showLastTime || showLastAuthor)
      ? {
          date: showLastTime ? doc.lastUpdate.date : undefined,
          dateLabel: showLastTime ? formatDate(doc.lastUpdate.date, model.locale.htmlLang ?? model.locale.code) : undefined,
          author: showLastAuthor ? doc.lastUpdate.author : undefined,
        }
      : undefined;
  const multipleVersions = ctx.models.some((m) => m.version.name !== model.version.name);
  const Doc = theme.templates.doc;
  const element = (
    <Doc
      site={buildChrome(ctx, route, doc)}
      title={doc.title}
      showTitle={fm.hide_title !== true && !md.contentTitle}
      html={md.html}
      toc={filterToc(md.toc, site, fm)}
      hideToc={fm.hide_table_of_contents === true}
      breadcrumbs={crumbs(doc.breadcrumbs, site)}
      sidebar={sidebar}
      prev={pager(site, doc.prev)}
      next={pager(site, doc.next)}
      tags={doc.tags.map((t) => ({ label: t.label, href: publicPath(site, t.permalink) }))}
      editUrl={doc.editUrl && isSafeUrl(doc.editUrl) ? doc.editUrl : undefined}
      lastUpdate={lastUpdate}
      banner={versionBanner(ctx, route)}
      versionBadge={multipleVersions && model.version.badge !== false ? (model.version.label ?? model.version.name) : undefined}
      unlisted={doc.unlisted}
    />
  );
  const head = pageHead(ctx, route, {
    title: doc.title,
    description: doc.description ?? (htmlToText(md.html).slice(0, 160) || undefined),
    keywords: Array.isArray(fm.keywords) ? (fm.keywords as string[]) : undefined,
    image: typeof fm.image === "string" ? fm.image : undefined,
    ogType: "article",
    noIndex: doc.unlisted,
    hasMermaid: md.hasMermaid,
  });
  return documentHtml(ctx, route, head, element, sidebar, doc);
}

function renderGeneratedIndex(ctx: RenderContext, route: RouteInfo): string {
  const { model, theme } = ctx;
  const site = model.site;
  const gi: GeneratedIndexPage | undefined = model.generatedIndexes.find((g) => g.permalink === route.path);
  if (!gi) throw new Error(`Unknown generated index ${route.path}`);
  const sidebar = sidebarView(model, gi.sidebarId, gi.permalink);
  const DocIndex = theme.templates.docIndex;
  const element = (
    <DocIndex
      site={buildChrome(ctx, route)}
      title={gi.title}
      description={gi.description}
      cards={sidebarCards(model, gi.items)}
      breadcrumbs={crumbs(gi.breadcrumbs, site)}
      sidebar={sidebar}
      prev={pager(site, gi.prev)}
      next={pager(site, gi.next)}
    />
  );
  const head = pageHead(ctx, route, { title: gi.title, description: gi.description, keywords: gi.keywords, image: gi.image });
  return documentHtml(ctx, route, head, element, sidebar);
}

function renderDocTags(ctx: RenderContext, route: RouteInfo): string {
  const { model, theme, strings } = ctx;
  const site = model.site;
  const tags = model.tags ?? [];
  const mainSidebar = Object.keys(model.sidebars)[0];
  const sidebar = sidebarView(model, mainSidebar, route.path);
  const chrome = buildChrome(ctx, route);
  const tagsListPath = model.versionBase ? joinUrl(model.versionBase, "tags") : route.path;
  if (route.kind === "tagsList") {
    const title = strings["theme.tags.tagsPageTitle"];
    const list = tags.map((t) => ({ label: t.label, href: publicPath(site, t.permalink), count: t.docIds.length }));
    const TagsList = theme.templates.tagsList;
    const element = TagsList ? (
      <TagsList site={chrome} title={title} tags={list} sidebar={sidebar} />
    ) : (
      <theme.templates.page site={chrome} title={title} showTitle html={`<ul>${list.map((t) => `<li><a href="${t.href}">${escapeText(t.label)}</a> (${t.count})</li>`).join("")}</ul>`} toc={[]} hideToc unlisted={false} />
    );
    return documentHtml(ctx, route, pageHead(ctx, route, { title }), element, sidebar);
  }
  const tag = tags.find((t) => t.permalink === route.path) ?? { label: route.tag ?? "", permalink: route.path, docIds: [] };
  const items = tag.docIds
    .map((id) => model.docsById.get(id))
    .filter((d): d is ResolvedDoc => !!d && !d.draft && !d.unlisted)
    .map((d) => ({ title: d.title, href: publicPath(site, d.permalink), description: d.description }));
  const title = strings["theme.docs.tagDocListPageTitle"]
    .replace("{nDocsTagged}", plural(strings["theme.docs.tagDocListPageTitle.nDocsTagged"], items.length))
    .replace("{tagName}", tag.label);
  const Tag = theme.templates.tag;
  const element = Tag ? (
    <Tag site={chrome} title={title} label={tag.label} items={items} allTagsHref={publicPath(site, tagsListPath)} sidebar={sidebar} />
  ) : (
    <theme.templates.page site={chrome} title={title} showTitle html={`<ul>${items.map((i) => `<li><a href="${i.href}">${escapeText(i.title)}</a></li>`).join("")}</ul>`} toc={[]} hideToc unlisted={false} />
  );
  return documentHtml(ctx, route, pageHead(ctx, route, { title }), element, sidebar);
}

function escapeText(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

// ─── Blog ────────────────────────────────────────────────────────────────

function readingTime(text: string): number {
  return Math.max(1, Math.ceil(text.split(/\s+/).filter(Boolean).length / 200));
}

async function blogCard(ctx: RenderContext, post: NonNullable<ProjectModel["blog"]>[number], excerpt: boolean): Promise<{ card: BlogPostCard; md: MarkdownResult }> {
  const site = ctx.model.site;
  const raw = ctx.source.blog.find((b) => b.id === post.storeId);
  const body = raw?.body ?? "";
  const md = await renderBody(ctx, { path: "", permalink: post.permalink, filePath: post.filePath, blogPath: post.path }, body);
  const authors: AuthorView[] = post.authors.map((a) => ({
    name: a.name,
    title: a.title,
    url: a.url && isSafeUrl(a.url) ? a.url : undefined,
    imageUrl: a.image_url ? siteUrl(site, a.image_url) : undefined,
  }));
  const html = excerpt && md.excerptHtml !== undefined ? md.excerptHtml : md.html;
  return {
    md,
    card: {
      title: post.title,
      href: publicPath(site, post.permalink),
      date: post.date.slice(0, 10),
      dateLabel: formatDate(post.date, ctx.model.locale.htmlLang ?? ctx.model.locale.code),
      readingTime: readingTime(htmlToText(md.html)),
      authors,
      tags: post.tags.map((t) => ({ label: t.label, href: publicPath(site, t.permalink) })),
      html,
      truncated: excerpt && md.excerptHtml !== undefined,
    },
  };
}

function recentPosts(ctx: RenderContext): { title: string; href: string }[] {
  return (ctx.model.blog ?? [])
    .filter((p) => !p.draft && !p.unlisted)
    .slice(0, 5)
    .map((p) => ({ title: p.title, href: publicPath(ctx.model.site, p.permalink) }));
}

async function renderBlogList(ctx: RenderContext, route: RouteInfo): Promise<string> {
  const { model, theme, strings } = ctx;
  const site = model.site;
  const blogCfg = site.blog;
  const listed = (model.blog ?? []).filter((p) => !p.draft && !p.unlisted);
  const title = blogCfg?.title ?? "Blog";
  const chrome = buildChrome(ctx, route);
  const blogBase = model.blogBase ?? joinUrl(localeBasePath(site, model.locale), "blog");
  let posts = listed;
  let heading: string | undefined;
  let pagination: { page: number; totalPages: number; prev?: string; next?: string } = { page: 1, totalPages: 1 };
  let excerpt = true;
  if (route.kind === "blogTag" && !route.tag) {
    // Blog tags list.
    const counts = new Map<string, { label: string; href: string; count: number }>();
    for (const p of listed) for (const t of p.tags) {
      const e = counts.get(t.permalink) ?? { label: t.label, href: publicPath(site, t.permalink), count: 0 };
      e.count++;
      counts.set(t.permalink, e);
    }
    const tagsTitle = strings["theme.tags.tagsPageTitle"];
    const TagsList = theme.templates.tagsList;
    const tags = [...counts.values()];
    const element = TagsList ? (
      <TagsList site={chrome} title={tagsTitle} tags={tags} sidebar={null} />
    ) : (
      <theme.templates.page site={chrome} title={tagsTitle} showTitle html={`<ul>${tags.map((t) => `<li><a href="${t.href}">${escapeText(t.label)}</a> (${t.count})</li>`).join("")}</ul>`} toc={[]} hideToc unlisted={false} />
    );
    return documentHtml(ctx, route, pageHead(ctx, route, { title: tagsTitle }), element);
  }
  if (route.kind === "blogTag" && route.tag) {
    posts = listed.filter((p) => p.tags.some((t) => t.permalink === route.path));
    heading = strings["theme.blog.tagTitle"].replace("{nPosts}", plural(strings["theme.blog.post.plurals"], posts.length)).replace("{tagName}", route.tag);
  } else if (route.tag === "archive") {
    heading = "Archive";
    excerpt = false;
  } else {
    const perPage = blogCfg?.postsPerPage && blogCfg.postsPerPage > 0 ? blogCfg.postsPerPage : 10;
    const page = route.page ?? 1;
    const totalPages = Math.max(1, Math.ceil(listed.length / perPage));
    posts = listed.slice((page - 1) * perPage, page * perPage);
    const pageHref = (n: number) => publicPath(site, n === 1 ? blogBase : joinUrl(blogBase, "page", String(n)));
    pagination = { page, totalPages, prev: page > 1 ? pageHref(page - 1) : undefined, next: page < totalPages ? pageHref(page + 1) : undefined };
  }
  const cards: BlogPostCard[] = [];
  for (const post of posts) {
    const { card } = await blogCard(ctx, post, excerpt);
    cards.push(route.tag === "archive" ? { ...card, html: "", truncated: false } : card);
  }
  const BlogList = theme.templates.blogList;
  const element = (
    <BlogList
      site={chrome}
      title={title}
      description={blogCfg?.description}
      heading={heading}
      posts={cards}
      pagination={pagination}
      recent={recentPosts(ctx)}
      allTagsHref={route.kind === "blogTag" ? publicPath(site, joinUrl(blogBase, "tags")) : undefined}
    />
  );
  return documentHtml(ctx, route, pageHead(ctx, route, { title: heading ?? title, description: blogCfg?.description }), element);
}

async function renderBlogPost(ctx: RenderContext, route: RouteInfo): Promise<string> {
  const { model, theme } = ctx;
  const site = model.site;
  const all = model.blog ?? [];
  const post = all.find((p) => p.storeId === route.ref);
  if (!post) throw new Error(`Unknown blog post for route ${route.path}`);
  const raw = ctx.source.blog.find((b) => b.id === post.storeId);
  const fm = (raw?.frontMatter ?? {}) as Record<string, unknown>;
  const { card, md } = await blogCard(ctx, post, false);
  reportIssues(ctx, post.filePath, md.issues);
  const listed = all.filter((p) => !p.draft && !p.unlisted);
  const i = listed.indexOf(post);
  const newer = i > 0 ? listed[i - 1] : undefined;
  const older = i >= 0 && i < listed.length - 1 ? listed[i + 1] : undefined;
  const BlogPost = theme.templates.blogPost;
  const element = (
    <BlogPost
      site={buildChrome(ctx, route)}
      post={card}
      toc={filterToc(md.toc, site, fm)}
      hideToc={fm.hide_table_of_contents === true}
      prev={newer ? { title: newer.title, permalink: publicPath(site, newer.permalink) } : undefined}
      next={older ? { title: older.title, permalink: publicPath(site, older.permalink) } : undefined}
      recent={recentPosts(ctx)}
      unlisted={post.unlisted}
    />
  );
  const head = pageHead(ctx, route, {
    title: post.title,
    description: post.description,
    keywords: Array.isArray(fm.keywords) ? (fm.keywords as string[]) : undefined,
    image: typeof fm.image === "string" ? fm.image : undefined,
    ogType: "article",
    noIndex: post.unlisted,
    hasMermaid: md.hasMermaid,
    meta: [{ property: "article:published_time", content: post.date }, ...post.tags.map((t) => ({ property: "article:tag", content: t.label }))],
  });
  return documentHtml(ctx, route, head, element);
}

// ─── Pages, search, 404 ──────────────────────────────────────────────────

async function renderPage(ctx: RenderContext, route: RouteInfo): Promise<string> {
  const { model, theme } = ctx;
  const site = model.site;
  const page = (model.pages ?? []).find((p) => p.storeId === route.ref);
  const raw = ctx.source.pages.find((p) => p.id === route.ref);
  if (!page || !raw) throw new Error(`Unknown page for route ${route.path}`);
  const fm = raw.frontMatter as Record<string, unknown>;
  const md = await renderBody(ctx, { path: "", permalink: page.permalink, filePath: page.filePath }, raw.body);
  reportIssues(ctx, page.filePath, md.issues);
  const Page = theme.templates.page;
  const element = (
    <Page
      site={buildChrome(ctx, route)}
      title={page.title}
      showTitle={fm.hide_title !== true && !md.contentTitle && typeof fm.title === "string"}
      html={md.html}
      toc={filterToc(md.toc, site, fm)}
      hideToc={fm.hide_table_of_contents === true}
      unlisted={fm.unlisted === true}
    />
  );
  const head = pageHead(ctx, route, { title: page.title, description: page.description, keywords: Array.isArray(fm.keywords) ? (fm.keywords as string[]) : undefined, image: typeof fm.image === "string" ? fm.image : undefined, noIndex: fm.unlisted === true, hasMermaid: md.hasMermaid });
  return documentHtml(ctx, route, head, element);
}

function renderSearch(ctx: RenderContext, route: RouteInfo): string {
  const Search = ctx.theme.templates.search;
  const title = ctx.strings["theme.SearchPage.title"];
  return documentHtml(ctx, route, pageHead(ctx, route, { title }), <Search site={buildChrome(ctx, route)} title={title} />);
}

function renderNotFound(ctx: RenderContext, route: RouteInfo): string {
  const NotFound = ctx.theme.templates.notFound;
  const title = ctx.strings["theme.NotFound.title"];
  const head = { ...pageHead(ctx, route, { title, noIndex: true }), canonical: undefined, alternates: [] };
  return documentHtml(ctx, route, head, <NotFound site={buildChrome(ctx, route)} title={title} />);
}

export function renderRedirect(ctx: Pick<RenderContext, "model" | "theme">, route: RouteInfo): string {
  const site = ctx.model.site;
  const raw = route.ref ?? "/";
  const to = /^https?:\/\//i.test(raw) ? raw : publicPermalink(site, rootRelative(normalizeBaseUrl(site.baseUrl), raw.startsWith("/") ? raw : "/" + raw));
  const Redirect = ctx.theme.templates.redirect;
  return "<!doctype html>" + renderToStaticMarkup(<Redirect to={to} canonical={absoluteUrl(site, to)} title={to} lang={ctx.model.locale.htmlLang ?? ctx.model.locale.code} />);
}

/** Renders one route of `ctx.model` to a complete HTML document. */
export async function renderRoute(ctx: RenderContext, route: RouteInfo): Promise<string> {
  switch (route.kind) {
    case "doc":
      return renderDoc(ctx, route);
    case "generatedIndex":
      return renderGeneratedIndex(ctx, route);
    case "tag":
    case "tagsList":
      return renderDocTags(ctx, route);
    case "blogList":
    case "blogTag":
      return renderBlogList(ctx, route);
    case "blogPost":
      return renderBlogPost(ctx, route);
    case "page":
      return renderPage(ctx, route);
    case "search":
      return renderSearch(ctx, route);
    case "notFound":
      return renderNotFound(ctx, route);
    case "redirect":
      return renderRedirect(ctx, route);
  }
}

/** Upload path of a route's 404 page: "404.html" or "<locale>/404.html". */
export function notFoundFilePath(site: SiteConfig, routePath: string): string {
  const rel = trimSlashes(stripBaseUrl(routePath, site.baseUrl) ?? routePath);
  return rel.replace(/(^|\/)404$/, "$1404.html") || "404.html";
}
