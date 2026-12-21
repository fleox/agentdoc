// The file plan of a static build: every route rendered through the
// theme, plus the site-wide files (404, theme assets, search indexes,
// sitemap, robots, llms.txt / llms-full.txt, raw Markdown, feeds,
// redirects, copied assets). Pure over a ProjectSource; deterministic —
// no timestamps except dates taken from the content — so the publisher
// can skip unchanged files by hash.

import { buildProjectModel, normalizeSite, projectLocales, projectVersions, type ProjectModel, type ProjectSource, type ResolvedDoc, type RouteInfo } from "../core/project";
import { canonicalPath, joinUrl, localeBasePath, routeToFilePaths, stripBaseUrl, trimSlashes } from "../core/routes";
import { buildSearchDocuments } from "../core/search";
import { CURRENT_VERSION, type ResolvedSidebarItem, type SiteConfig } from "../core/types";
import { getTheme } from "../themes";
import type { ThemeManifest } from "../themes/types";
import { escapeHtml } from "./html";
import { stripFrontMatter } from "./markdown/tree";
import {
  absoluteUrl,
  assetFilePath,
  createRenderContext,
  modelEntry,
  notFoundFilePath,
  publicPath,
  renderRoute,
  searchIndexPath,
  searchPagePath,
  themeAssetPaths,
  type RenderContext,
} from "./render";
import { renderFeedsAsync } from "./feeds";

export interface BuildAsset {
  /** Project path ("static/img/logo.svg", "docs/guides/img/a.png"). */
  path: string;
  bytes: Uint8Array;
}

export interface BuildSiteInput {
  source: ProjectSource;
  /** Theme manifest; default: getTheme(site.theme?.id). */
  theme?: ThemeManifest;
  /** Asset files to copy (static/** → site root, others at their project path). */
  assets?: BuildAsset[];
  /** Project paths of known assets (for broken image detection) when bytes are not loaded. */
  assetPaths?: Iterable<string>;
  /** Theme string overrides per locale (code.json: `{ id: { message } }`). */
  codeStrings?: Record<string, Record<string, unknown> | null | undefined>;
  versions?: string[];
  locales?: string[];
  /** Only these routes (site paths) — preview; site-wide files are skipped. */
  only?: string[];
}

export interface SiteBuildResult {
  files: Map<string, string | Uint8Array>;
  routes: RouteInfo[];
  warnings: string[];
  models: ProjectModel[];
}

/** Compact search entry read by the theme's client script. */
export interface SearchIndexEntry {
  /** Title. */
  t: string;
  /** URL (baseUrl included). */
  u: string;
  /** Breadcrumbs ("Category › Sub"). */
  b?: string;
  /** Headings: [text, id]. */
  h: [string, string][];
  /** Plain text (truncated). */
  x: string;
}

const SEARCH_TEXT_LIMIT = 6000;

export function llmsSettings(site: SiteConfig): { enabled: boolean; fullText: boolean; rawMarkdown: boolean } {
  const l = site.llms;
  const enabled = l?.enabled !== false;
  return { enabled, fullText: enabled && l?.fullText !== false, rawMarkdown: enabled && l?.rawMarkdown !== false };
}

/** Upload path of the raw Markdown of a doc ("guides/install.md", "index.md" for the root). */
export function rawMarkdownPath(site: SiteConfig, permalink: string): string {
  const rel = trimSlashes(stripBaseUrl(permalink, site.baseUrl) ?? permalink);
  return (rel || "index") + ".md";
}

function sortedVersionsToBuild(site: SiteConfig, source: ProjectSource, wanted?: string[]): string[] {
  const all = projectVersions(site, source.versions).map((v) => v.name);
  return wanted?.length ? all.filter((v) => wanted.includes(v)) : all;
}

export async function buildSiteFiles(input: BuildSiteInput): Promise<SiteBuildResult> {
  const site = normalizeSite(input.source.site);
  const source: ProjectSource = { ...input.source, site };
  const theme = input.theme ?? getTheme(site.theme?.id);
  const warnings: string[] = [];
  const warn = (m: string) => warnings.push(m);
  const files = new Map<string, string | Uint8Array>();

  // Models: every version × locale. Drafts are excluded by the model.
  const allVersions = projectVersions(site, source.versions);
  const versionNames = sortedVersionsToBuild(site, source, input.versions);
  const localeCodes = projectLocales(site, source.locales)
    .map((l) => l.code)
    .filter((c) => !input.locales?.length || input.locales.includes(c));
  const lastVersion = allVersions.find((v) => v.path === "")?.name ?? allVersions.find((v) => v.name !== CURRENT_VERSION)?.name ?? CURRENT_VERSION;
  const siteRoutesVersion = versionNames.includes(lastVersion) ? lastVersion : versionNames[0];
  const models: ProjectModel[] = [];
  for (const locale of localeCodes) {
    for (const version of versionNames) {
      const model = buildProjectModel(source, { version, locale, siteRoutes: version === siteRoutesVersion });
      for (const w of model.warnings) warn(`[${version}/${locale}] ${w}`);
      if (version === siteRoutesVersion && site.search?.enabled !== false) {
        const path = searchPagePath(site, model.locale);
        if (!model.routes.some((r) => r.path === path)) model.routes.push({ path, kind: "search", locale, ...(site.noIndex ? { noIndex: true } : {}) });
      }
      models.push(model);
    }
  }

  // A locale without a home page gets a redirect to its docs (the brand / breadcrumb home link must work).
  for (const locale of localeCodes) {
    const localeModels = models.filter((m) => m.locale.code === locale);
    const main = localeModels.find((m) => m.version.name === siteRoutesVersion) ?? localeModels[0];
    if (!main) continue;
    const home = localeBasePath(site, main.locale);
    if (localeModels.some((m) => m.routes.some((r) => r.path === home))) continue;
    const entry = modelEntry(main);
    if (entry !== home) main.routes.push({ path: home, kind: "redirect", locale, ref: entry, noIndex: true });
  }

  const assetPaths = new Set<string>([...(input.assetPaths ?? []), ...(input.assets ?? []).map((a) => a.path)]);
  const contexts = new Map<ProjectModel, RenderContext>();
  const ctxOf = (model: ProjectModel) => {
    let ctx = contexts.get(model);
    if (!ctx) {
      ctx = createRenderContext({ source, model, models, theme, assetPaths, codeStrings: input.codeStrings?.[model.locale.code], warn });
      contexts.set(model, ctx);
    }
    return ctx;
  };

  // Routes (first model wins on duplicates).
  const only = input.only?.length ? new Set(input.only.map((p) => canonicalPath(p))) : null;
  const seen = new Set<string>();
  const routes: { route: RouteInfo; model: ProjectModel }[] = [];
  for (const model of models) {
    for (const route of model.routes) {
      if (seen.has(route.path)) continue;
      if (route.kind === "doc" && route.ref && model.docsByStoreId.get(route.ref)?.draft) continue;
      seen.add(route.path);
      if (only && !only.has(canonicalPath(route.path))) continue;
      routes.push({ route, model });
    }
  }

  for (const { route, model } of routes) {
    let html: string;
    try {
      html = await renderRoute(ctxOf(model), route);
    } catch (err) {
      warn(`${route.path}: render failed — ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    const paths = route.kind === "notFound" ? [notFoundFilePath(site, route.path)] : routeToFilePaths(route.path, { trailingSlash: site.trailingSlash, baseUrl: site.baseUrl });
    for (const p of paths) {
      if (files.has(p)) warn(`${p}: written twice (${route.path})`);
      files.set(p, html);
    }
  }

  // Theme assets (always: previews need them too).
  const themeFiles = themeAssetPaths(theme.id);
  files.set(themeFiles.css, theme.cssText);
  files.set(themeFiles.js, theme.clientJs);

  if (!only) {
    const builtRoutes = routes.map((r) => r.route);
    for (const locale of localeCodes) {
      const localeModels = models.filter((m) => m.locale.code === locale);
      const main = localeModels.find((m) => m.version.name === siteRoutesVersion) ?? localeModels[0];
      if (!main) continue;
      if (site.search?.enabled !== false) files.set(searchIndexPath(locale), JSON.stringify(searchIndex(main, localeModels.filter((m) => m !== main))));
      for (const [path, content] of await renderFeedsAsync(ctxOf(main))) files.set(path, content);
    }
    files.set("sitemap.xml", sitemap(site, builtRoutes));
    files.set("robots.txt", robots(site));
    files.set(".nojekyll", "");

    const llms = llmsSettings(site);
    const defaultModels = models.filter((m) => m.locale.code === site.i18n.defaultLocale);
    const llmsModel = defaultModels.find((m) => m.version.name === siteRoutesVersion) ?? defaultModels[0] ?? models[0];
    if (llms.enabled && llmsModel) {
      files.set("llms.txt", llmsTxt(llmsModel, llms.rawMarkdown));
      if (llms.fullText) files.set("llms-full.txt", llmsFullTxt(llmsModel));
    }
    if (llms.rawMarkdown) {
      for (const model of models) {
        for (const doc of model.docs) {
          if (doc.draft) continue;
          const path = rawMarkdownPath(site, doc.permalink);
          if (!files.has(path)) files.set(path, rawMarkdown(model, doc));
        }
      }
    }

    for (const asset of input.assets ?? []) {
      const path = assetFilePath(asset.path);
      if (!path || path.endsWith("/")) continue;
      if (files.has(path)) {
        warn(`${asset.path}: asset collides with a generated file (${path}); skipped`);
        continue;
      }
      files.set(path, asset.bytes);
    }
  }

  return { files, routes: routes.map((r) => r.route), warnings: [...new Set(warnings)], models };
}

// ─── Search index ────────────────────────────────────────────────────────

/**
 * Search index of a locale: every doc of the main version, plus the docs that
 * only exist in other versions (labelled with their version), pages and posts.
 */
export function searchIndex(model: ProjectModel, otherVersions: ProjectModel[] = []): { version: 1; locale: string; docs: SearchIndexEntry[] } {
  const site = model.site;
  const docs: SearchIndexEntry[] = [];
  const seen = new Set<string>();
  for (const m of [model, ...otherVersions]) {
    for (const d of buildSearchDocuments(m)) {
      if (seen.has(d.docId)) continue;
      seen.add(d.docId);
      const resolved = m.docsByStoreId.get(d.storeId);
      const crumbs = [m === model ? "" : (m.version.label ?? m.version.name), d.breadcrumbs].filter(Boolean).join(" › ");
      docs.push({
        t: d.title,
        u: publicPath(site, d.permalink),
        ...(crumbs ? { b: crumbs } : {}),
        h: (resolved?.toc ?? []).map((t) => [t.text, t.id] as [string, string]),
        x: d.text.slice(0, SEARCH_TEXT_LIMIT),
      });
    }
  }
  for (const page of model.pages ?? []) {
    docs.push({ t: page.title, u: publicPath(site, page.permalink), h: page.toc.map((t) => [t.text, t.id] as [string, string]), x: (page.description ?? "").slice(0, SEARCH_TEXT_LIMIT) });
  }
  for (const post of model.blog ?? []) {
    if (post.draft || post.unlisted) continue;
    docs.push({ t: post.title, u: publicPath(site, post.permalink), b: "Blog", h: post.toc.map((t) => [t.text, t.id] as [string, string]), x: (post.description ?? "").slice(0, SEARCH_TEXT_LIMIT) });
  }
  return { version: 1, locale: model.locale.code, docs };
}

// ─── Sitemap & robots ────────────────────────────────────────────────────

const SITEMAP_EXCLUDED = new Set(["redirect", "notFound"]);

/** Percent-encodes a URL for the sitemap (spaces, non-ASCII), leaving existing escapes intact. */
function encodeUrl(u: string): string {
  return encodeURI(u).replace(/%25([0-9a-f]{2})/gi, "%$1");
}

export function sitemap(site: SiteConfig, routes: RouteInfo[]): string {
  const urls = site.noIndex
    ? []
    : [...new Set(routes.filter((r) => !r.noIndex && !SITEMAP_EXCLUDED.has(r.kind)).map((r) => absoluteUrl(site, publicPath(site, r.path))))].sort();
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${escapeHtml(encodeUrl(u))}</loc><changefreq>weekly</changefreq><priority>0.5</priority></url>\n`).join("") +
    "</urlset>\n"
  );
}

export function robots(site: SiteConfig): string {
  if (site.noIndex) return "User-agent: *\nDisallow: /\n";
  return `User-agent: *\nAllow: /\n\nSitemap: ${absoluteUrl(site, joinUrl(site.baseUrl, "sitemap.xml"))}\n`;
}

// ─── llms.txt ────────────────────────────────────────────────────────────

function docLink(model: ProjectModel, doc: ResolvedDoc, raw: boolean): string {
  const site = model.site;
  const url = raw ? absoluteUrl(site, joinUrl(site.baseUrl, rawMarkdownPath(site, doc.permalink))) : absoluteUrl(site, publicPath(site, doc.permalink));
  return `- [${doc.title}](${url})${doc.description ? `: ${doc.description.replace(/\s+/g, " ")}` : ""}`;
}

/** Docs of a sidebar subtree in order (listed, non-draft). */
function sidebarDocs(model: ProjectModel, items: ResolvedSidebarItem[], out: ResolvedDoc[] = []): ResolvedDoc[] {
  for (const item of items) {
    if (item.type === "doc") {
      const d = model.docsById.get(item.docId);
      if (d && !d.draft && !d.unlisted && !out.includes(d)) out.push(d);
    } else if (item.type === "category") {
      if (item.href) {
        const d = model.docs.find((x) => x.permalink === item.href);
        if (d && !d.draft && !d.unlisted && !out.includes(d)) out.push(d);
      }
      sidebarDocs(model, item.items, out);
    }
  }
  return out;
}

/** Every listed doc in sidebar order, then the docs no sidebar references. */
export function docsInReadingOrder(model: ProjectModel): ResolvedDoc[] {
  const out: ResolvedDoc[] = [];
  for (const items of Object.values(model.sidebars)) sidebarDocs(model, items, out);
  for (const d of model.docs) if (!d.draft && !d.unlisted && !out.includes(d)) out.push(d);
  return out;
}

export function llmsTxt(model: ProjectModel, rawLinks: boolean): string {
  const site = model.site;
  const lines: string[] = [`# ${site.title}`, ""];
  if (site.tagline) lines.push(`> ${site.tagline}`, "");
  const listed = new Set<ResolvedDoc>();
  const loose: ResolvedDoc[] = [];
  for (const [sidebarId, items] of Object.entries(model.sidebars)) {
    void sidebarId;
    for (const item of items) {
      if (item.type === "category") {
        const docs = sidebarDocs(model, [item]).filter((d) => !listed.has(d));
        if (!docs.length) continue;
        lines.push(`## ${item.label}`, "");
        for (const d of docs) {
          listed.add(d);
          lines.push(docLink(model, d, rawLinks));
        }
        lines.push("");
      } else {
        for (const d of sidebarDocs(model, [item])) if (!listed.has(d)) {
          listed.add(d);
          loose.push(d);
        }
      }
    }
  }
  const rest = model.docs.filter((d) => !d.draft && !d.unlisted && !listed.has(d) && !loose.includes(d));
  if (loose.length || rest.length) {
    lines.push(`## ${loose.length ? "Docs" : "Other docs"}`, "");
    for (const d of [...loose, ...rest]) lines.push(docLink(model, d, rawLinks));
    lines.push("");
  }
  if (site.llms?.fullText !== false && site.llms?.enabled !== false) {
    lines.push("## Optional", "", `- [Full documentation](${absoluteUrl(site, joinUrl(site.baseUrl, "llms-full.txt"))}): every page in one file`, "");
  }
  return lines.join("\n");
}

function markdownBody(model: ProjectModel, doc: ResolvedDoc): string {
  const raw = model.bodies?.get(doc.storeId) ?? "";
  return stripFrontMatter(raw)
    .split("\n")
    .filter((l) => !/^(import|export)\s/.test(l))
    .join("\n")
    .trim();
}

function rawMarkdown(model: ProjectModel, doc: ResolvedDoc): string {
  const body = markdownBody(model, doc);
  const hasTitle = /^#\s/.test(body);
  return (hasTitle ? "" : `# ${doc.title}\n\n`) + (doc.description && !hasTitle ? `> ${doc.description}\n\n` : "") + body + "\n";
}

export function llmsFullTxt(model: ProjectModel): string {
  const site = model.site;
  const parts = [`# ${site.title}`, site.tagline ? `\n> ${site.tagline}` : "", ""];
  for (const doc of docsInReadingOrder(model)) {
    const body = markdownBody(model, doc).replace(/^#\s.*\n+/, "");
    parts.push(`\n---\n\n# ${doc.title}\n\nURL: ${absoluteUrl(site, publicPath(site, doc.permalink))}\n\n${body}\n`);
  }
  return parts.join("\n");
}

