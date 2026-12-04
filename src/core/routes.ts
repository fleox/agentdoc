// Doc ids, slugs, permalinks and site file paths — Docusaurus 3 rules
// (CLAUDE.md "URL rules"). Pure.

import { CURRENT_VERSION, type DocFrontMatter, type LocaleDef, type SiteConfig, type VersionDef } from "./types";
import { kebabCase } from "./slugger";

// ─── Number prefixes (Docusaurus DefaultNumberPrefixParser) ─────────────

// Date-like (2021-11-foo) and version-like (7.0-foo) names keep their digits.
const IGNORED_PREFIX_RE = /^\d+[-_.]\d+/;
const NUMBER_PREFIX_RE = /^(?<numberPrefix>\d+)\s*[-_.]+\s*(?<suffix>[^-_.\s].*)$/;

export function parseNumberPrefix(filename: string): { filename: string; numberPrefix?: number } {
  if (IGNORED_PREFIX_RE.test(filename)) return { filename };
  const m = NUMBER_PREFIX_RE.exec(filename);
  if (!m?.groups) return { filename };
  return { filename: m.groups.suffix, numberPrefix: parseInt(m.groups.numberPrefix, 10) };
}

export function stripNumberPrefix(segment: string): string {
  return parseNumberPrefix(segment).filename;
}

/** Strips number prefixes from every segment of a relative path ("01-a/2-b" → "a/b"). */
export function stripPathNumberPrefixes(path: string): string {
  return path
    .split("/")
    .map((s) => stripNumberPrefix(s))
    .join("/");
}

// ─── Paths ───────────────────────────────────────────────────────────────

export const DOC_EXTENSIONS = [".md", ".mdx"] as const;

export function isDocFile(path: string): boolean {
  // Docusaurus excludes partials: "**/_*.md(x)" and "**/_*/**".
  return /\.mdx?$/i.test(path) && !path.split("/").some((s) => s.startsWith("_"));
}

/** "a/b/c.md" → { dir: "a/b", name: "c", ext: ".md" } (dir "" at the root). */
export function splitDocPath(path: string): { dir: string; name: string; ext: string } {
  const slash = path.lastIndexOf("/");
  const dir = slash === -1 ? "" : path.slice(0, slash);
  const file = slash === -1 ? path : path.slice(slash + 1);
  const dot = file.lastIndexOf(".");
  return dot > 0 ? { dir, name: file.slice(0, dot), ext: file.slice(dot) } : { dir, name: file, ext: "" };
}

/** Normalizes a relative path: "/" separators, no "./", ".." resolved; null when it escapes the root. */
export function normalizeRelPath(path: string): string | null {
  const out: string[] = [];
  for (const seg of path.replace(/\\/g, "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (!out.length) return null;
      out.pop();
    } else out.push(seg);
  }
  return out.join("/");
}

export function joinPath(...parts: string[]): string {
  return parts.filter(Boolean).join("/").replace(/\/+/g, "/");
}

/** Relative path from directory `fromDir` to file `to` (both root-relative, "" = root). */
export function relativePath(fromDir: string, to: string): string {
  const a = fromDir ? fromDir.split("/") : [];
  const b = to.split("/");
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  const up = a.length - i;
  const rest = b.slice(i).join("/");
  return up === 0 ? `./${rest}` : "../".repeat(up) + rest;
}

// ─── Doc ids ─────────────────────────────────────────────────────────────

export interface DocIdentity {
  /** Docusaurus doc id ("guides/install"). */
  id: string;
  /** Last segment before front matter id ("install"). */
  baseId: string;
  /** Number prefix of the file name, if any. */
  numberPrefix?: number;
  /** Source dir relative to the docs folder ("." at the root, as in Docusaurus). */
  sourceDirName: string;
  /** File name without extension, number prefix kept. */
  fileName: string;
}

export function docIdentity(path: string, frontMatter: Pick<DocFrontMatter, "id" | "parse_number_prefixes"> = {}, opts: { numberPrefixParser?: boolean } = {}): DocIdentity {
  const { dir, name } = splitDocPath(path);
  const parse = frontMatter.parse_number_prefixes ?? opts.numberPrefixParser ?? true;
  const parsed = parse ? parseNumberPrefix(name) : { filename: name };
  const baseId = typeof frontMatter.id === "string" && frontMatter.id ? frontMatter.id : parsed.filename;
  const dirPrefix = dir ? (parse ? stripPathNumberPrefixes(dir) : dir) : "";
  return {
    id: dirPrefix ? `${dirPrefix}/${baseId}` : baseId,
    baseId,
    numberPrefix: parsed.numberPrefix,
    sourceDirName: dir || ".",
    fileName: name,
  };
}

export function docIdOf(path: string, frontMatter: Pick<DocFrontMatter, "id" | "parse_number_prefixes"> = {}, opts: { numberPrefixParser?: boolean } = {}): string {
  return docIdentity(path, frontMatter, opts).id;
}

/** Docusaurus `isCategoryIndex`: index.md, README.md or a file named like its folder. */
export function isCategoryIndexFile(path: string): boolean {
  const { dir, name } = splitDocPath(path);
  const lower = name.toLowerCase();
  const parent = dir.split("/").pop()?.toLowerCase();
  return lower === "index" || lower === "readme" || (!!parent && lower === parent);
}

// ─── Slugs ───────────────────────────────────────────────────────────────

/** URL resolution of a relative pathname against a base dir ending with "/" (resolve-pathname). */
export function resolvePathname(to: string, from: string): string {
  if (to.startsWith("/")) return to;
  const base = from.endsWith("/") ? from : from.slice(0, from.lastIndexOf("/") + 1);
  const segs = (base + to).split("/");
  const out: string[] = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const last = i === segs.length - 1;
    if (s === "..") {
      if (out.length > 1) out.pop();
      if (last) out.push("");
    } else if (s === ".") {
      if (last) out.push("");
    } else out.push(s);
  }
  const res = out.join("/");
  return res.startsWith("/") ? res : "/" + res;
}

/** Docusaurus getSlug: slug of a doc relative to its version path (always starts with "/"). */
export function docSlug(path: string, frontMatter: Pick<DocFrontMatter, "id" | "slug" | "parse_number_prefixes"> = {}, opts: { numberPrefixParser?: boolean } = {}): string {
  const ident = docIdentity(path, frontMatter, opts);
  const parse = frontMatter.parse_number_prefixes ?? opts.numberPrefixParser ?? true;
  const fmSlug = typeof frontMatter.slug === "string" ? frontMatter.slug : undefined;
  if (fmSlug?.startsWith("/")) return fmSlug;
  const dir = ident.sourceDirName;
  const dirSlug = dir === "." ? "/" : `/${parse ? stripPathNumberPrefixes(dir) : dir}/`;
  if (!fmSlug && isCategoryIndexFile(path)) return dirSlug;
  return resolvePathname(fmSlug ?? ident.baseId, dirSlug);
}

// ─── Versions & locales ──────────────────────────────────────────────────

type StoredVersion = VersionDef & { position?: number };

/** Versions newest first (versions.json order): `position` asc, then createdAt desc, then name desc (numeric-aware). */
export function orderVersions<V extends VersionDef>(versions: V[]): V[] {
  return [...versions]
    .filter((v) => v.name !== CURRENT_VERSION)
    .sort((a, b) => {
      const pa = (a as StoredVersion).position;
      const pb = (b as StoredVersion).position;
      if (pa !== undefined || pb !== undefined) return (pa ?? Infinity) - (pb ?? Infinity);
      if ((a.createdAt ?? 0) !== (b.createdAt ?? 0)) return (b.createdAt ?? 0) - (a.createdAt ?? 0);
      return b.name.localeCompare(a.name, undefined, { numeric: true });
    });
}

/** The version served without a version segment (`docs.lastVersion`, default: newest released, else current). */
export function lastVersionName(site: Pick<SiteConfig, "docs">, versions: VersionDef[]): string {
  const released = orderVersions(versions);
  const configured = site.docs?.lastVersion;
  if (configured && (configured === CURRENT_VERSION || released.some((v) => v.name === configured))) return configured;
  return released[0]?.name ?? CURRENT_VERSION;
}

/** URL segment of a version ("" for the last version, "next" for an unreleased current, the name otherwise). */
export function versionPathSegment(version: Pick<VersionDef, "name" | "path">, site: Pick<SiteConfig, "docs">, versions: VersionDef[]): string {
  if (typeof version.path === "string") return trimSlashes(version.path);
  if (version.name === lastVersionName(site, versions)) return "";
  return version.name === CURRENT_VERSION ? "next" : version.name;
}

export function localePathSegment(locale: string | Pick<LocaleDef, "code" | "path">, site: Pick<SiteConfig, "i18n">): string {
  const code = typeof locale === "string" ? locale : locale.code;
  if (code === site.i18n.defaultLocale) return "";
  return typeof locale !== "string" && typeof locale.path === "string" ? trimSlashes(locale.path) : code;
}

// ─── URLs ────────────────────────────────────────────────────────────────

export function trimSlashes(s: string): string {
  return s.replace(/^\/+|\/+$/g, "");
}

/** Joins URL segments into a site path: leading "/", single slashes, no trailing slash (except "/"). */
export function joinUrl(...segments: string[]): string {
  const joined = segments
    .map(trimSlashes)
    .filter(Boolean)
    .join("/");
  return "/" + joined;
}

export function normalizeBaseUrl(baseUrl: string | undefined): string {
  const t = trimSlashes(baseUrl ?? "");
  return t ? `/${t}/` : "/";
}

export function normalizeRouteBasePath(routeBasePath: string | undefined): string {
  return trimSlashes(routeBasePath ?? "docs");
}

export interface VersionUrlContext {
  site: Pick<SiteConfig, "baseUrl" | "docs" | "i18n">;
  versions: VersionDef[];
  version: Pick<VersionDef, "name" | "path">;
  locale: string | Pick<LocaleDef, "code" | "path">;
}

/** Site path of a version's docs root ("/fr/docs/next"). */
export function versionBasePath(c: VersionUrlContext): string {
  return joinUrl(c.site.baseUrl, localePathSegment(c.locale, c.site), normalizeRouteBasePath(c.site.docs?.routeBasePath), versionPathSegment(c.version, c.site, c.versions));
}

/**
 * Permalink of a doc (Docusaurus `normalizeUrl([versionPath, slug])`): the
 * trailing slash of a slug is kept — a category index doc ("guides/index.md",
 * "README.md", "widgets/widgets.md") gets the folder slug "/guides/", and so
 * does a front matter `slug: /a/`. The `trailingSlash` site option is applied
 * to the public form only (`applyTrailingSlash`).
 */
export function docPermalink(c: VersionUrlContext, slug: string): string {
  return joinDocUrl(versionBasePath(c), slug);
}

/** joinUrl(base, slug) keeping the trailing slash of a non-root slug. */
export function joinDocUrl(base: string, slug: string): string {
  const joined = joinUrl(base, slug);
  return slug.length > 1 && slug.endsWith("/") && joined !== "/" ? `${joined}/` : joined;
}

/** Site root of a locale ("/" or "/fr"), baseUrl included. */
export function localeBasePath(site: Pick<SiteConfig, "baseUrl" | "i18n">, locale: string | Pick<LocaleDef, "code" | "path">): string {
  return joinUrl(site.baseUrl, localePathSegment(locale, site));
}

/** Docs tags: "<version base>/tags" and "<version base>/tags/<slug>". */
export function tagsBasePath(c: VersionUrlContext): string {
  return joinUrl(versionBasePath(c), "tags");
}

/**
 * lodash kebabCase (what Docusaurus uses for inline tags). A label with no
 * word at all ("++", ":") gets a stable file-safe slug (Docusaurus would
 * put such a tag on the tags index route itself).
 */
export function tagSlug(label: string): string {
  return kebabCase(label) || `tag-${shortHash(label)}`;
}

function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

// Characters that can't be in a file / folder name on Windows or common
// static hosts (+ `%` / `#`, which break the URL → file mapping), and
// Windows device names.
const UNSAFE_FILE_CHARS = /[<>:"\\|?*#%\u0000-\u001f\u007f]/;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/**
 * An explicit tag permalink made safe as a folder path. Docusaurus uses it
 * verbatim (`normalizeUrl([tagsBase, permalink])`): we do too whenever it
 * is file-safe — the common case, so URLs stay identical. A segment with a
 * character a file name can't hold (`:` `?` `*` `"` `<` `>` `|` `\`, `#`,
 * `%`, control characters), a trailing dot / space or a Windows device
 * name is slugified with the inline-tag rule (kebabCase); `.` / `..`
 * segments are dropped (they would leave the tags folder).
 */
export function safeTagPermalink(permalink: string): string {
  return trimSlashes(permalink)
    .split("/")
    .filter((seg) => seg !== "" && seg !== "." && seg !== "..")
    .map((seg) => {
      if (!UNSAFE_FILE_CHARS.test(seg) && !/[. ]$/.test(seg) && !WINDOWS_RESERVED.test(seg)) return seg;
      const slug = tagSlug(seg);
      return WINDOWS_RESERVED.test(slug) ? `${slug}-tag` : slug;
    })
    .join("/");
}

export function normalizeTag(tag: string | { label: string; permalink?: string }, tagsBase: string): { label: string; permalink: string } {
  if (typeof tag === "string") return { label: tag, permalink: joinUrl(tagsBase, safeTagPermalink(tagSlug(tag))) };
  const explicit = tag.permalink ? safeTagPermalink(tag.permalink) : "";
  return { label: tag.label, permalink: joinUrl(tagsBase, explicit || tagSlug(tag.label)) };
}

/** Removes the site baseUrl from a site path ("/base/a/b" → "/a/b"); null when outside. */
export function stripBaseUrl(path: string, baseUrl: string): string | null {
  const base = normalizeBaseUrl(baseUrl);
  if (base === "/") return path.startsWith("/") ? path : "/" + path;
  if (path === base.slice(0, -1)) return "/";
  return path.startsWith(base) ? "/" + path.slice(base.length) : null;
}

/** Normalizes a site path for comparisons: no query / hash, no trailing slash, decoded. */
export function canonicalPath(path: string): string {
  let p = path.replace(/[?#].*$/, "");
  try {
    p = decodeURI(p);
  } catch {
    // keep as is
  }
  p = p.replace(/\/index\.html$/, "").replace(/\.html$/, "");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}

// ─── Site files ──────────────────────────────────────────────────────────

/**
 * Output file of a route (site path incl. baseUrl): "/a/b" → "a/b/index.html",
 * or "a/b.html" when `trailingSlash === false`. `baseUrl` is stripped when given.
 * 404 → "404.html".
 */
export function routeToFilePath(route: string, opts: { trailingSlash?: boolean; baseUrl?: string } = {}): string {
  let p = route;
  if (opts.baseUrl) p = stripBaseUrl(p, opts.baseUrl) ?? p;
  p = trimSlashes(p.replace(/[?#].*$/, ""));
  if (p === "404" || p === "404.html") return "404.html";
  if (!p) return "index.html";
  if (/\.[a-z0-9]+$/i.test(p) && !p.endsWith(".html")) return p;
  if (p.endsWith(".html")) return p;
  return opts.trailingSlash === false ? `${p}.html` : `${p}/index.html`;
}

/** Every file a route is written to: "<p>/index.html", plus "<p>.html" when `trailingSlash === false`. */
export function routeToFilePaths(route: string, opts: { trailingSlash?: boolean; baseUrl?: string } = {}): string[] {
  const primary = routeToFilePath(route, { ...opts, trailingSlash: undefined });
  if (opts.trailingSlash !== false || primary === "index.html" || primary === "404.html" || !primary.endsWith("/index.html")) return [primary];
  return [primary, primary.slice(0, -"/index.html".length) + ".html"];
}

/**
 * Public URL form of a route (Docusaurus `applyTrailingSlash`): adds the
 * trailing slash when `trailingSlash` is true, removes it when false (a
 * category index permalink "/guides/"), keeps the route as is when undefined.
 */
export function applyTrailingSlash(route: string, trailingSlash: boolean | undefined): string {
  if (trailingSlash === undefined || /\.[a-z0-9]+$/i.test(route)) return route;
  if (trailingSlash === false) return route.length > 1 ? route.replace(/\/+$/, "") || "/" : route;
  return route.endsWith("/") ? route : route + "/";
}

// ─── Store ids ───────────────────────────────────────────────────────────

/** Store id of a doc: "<version>:<locale>:<path>". */
export function docStoreId(version: string, locale: string, path: string): string {
  return `${version}:${locale}:${path}`;
}

export function parseDocStoreId(id: string): { version: string; locale: string; path: string } | null {
  const a = id.indexOf(":");
  if (a <= 0) return null;
  const b = id.indexOf(":", a + 1);
  if (b <= a + 1) return null;
  const path = id.slice(b + 1);
  if (!path) return null;
  return { version: id.slice(0, a), locale: id.slice(a + 1, b), path };
}

/** Store id of a category: "<version>:<locale>:<dir>". */
export function categoryStoreId(version: string, locale: string, dir: string): string {
  return `${version}:${locale}:${dir}`;
}

export const parseCategoryStoreId = parseDocStoreId;

/** Store id of a blog post / page: "<locale>:<path>". */
export function localizedStoreId(locale: string, path: string): string {
  return `${locale}:${path}`;
}

export function parseLocalizedStoreId(id: string): { locale: string; path: string } | null {
  const a = id.indexOf(":");
  if (a <= 0 || a === id.length - 1) return null;
  return { locale: id.slice(0, a), path: id.slice(a + 1) };
}

// ─── Project file paths ──────────────────────────────────────────────────

/** Docs folder of a version × locale, relative to the project root. */
export function docsFolder(version: string, locale: string, defaultLocale: string): string {
  if (locale === defaultLocale) return version === CURRENT_VERSION ? "docs" : `versioned_docs/version-${version}`;
  return `i18n/${locale}/docusaurus-plugin-content-docs/${version === CURRENT_VERSION ? "current" : `version-${version}`}`;
}

export function docFilePath(page: { version: string; locale: string; path: string }, defaultLocale: string): string {
  return `${docsFolder(page.version, page.locale, defaultLocale)}/${page.path}`;
}

export function blogFolder(locale: string, defaultLocale: string): string {
  return locale === defaultLocale ? "blog" : `i18n/${locale}/docusaurus-plugin-content-blog`;
}

export function pagesFolder(locale: string, defaultLocale: string): string {
  return locale === defaultLocale ? "src/pages" : `i18n/${locale}/docusaurus-plugin-content-pages`;
}

// ─── Blog & pages routes ─────────────────────────────────────────────────

const BLOG_DATE_RE = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[-/]?(.*)$/;

/** Date and slug of a blog post path ("2024-01-02-hello.md", "2024/01/02/hello/index.md"). */
export function blogPathInfo(path: string): { date?: string; slug: string } {
  let p = path.replace(/\.mdx?$/i, "");
  if (/(^|\/)index$/i.test(p)) p = p.replace(/\/?index$/i, "");
  const m = BLOG_DATE_RE.exec(p);
  if (m) {
    const date = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    const rest = m[4].replace(/^[-/]+/, "");
    return { date, slug: rest ? `${m[1]}/${m[2].padStart(2, "0")}/${m[3].padStart(2, "0")}/${rest}` : `${m[1]}/${m[2].padStart(2, "0")}/${m[3].padStart(2, "0")}` };
  }
  return { slug: p };
}

/** Route of a src/pages Markdown page relative to the locale root ("index.md" → "/", "a/index.md" → "/a", "b.md" → "/b"). */
export function pageSlug(path: string): string {
  let p = path.replace(/\.mdx?$/i, "");
  p = p.replace(/(^|\/)index$/i, "");
  return "/" + p;
}
