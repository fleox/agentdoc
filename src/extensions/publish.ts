// The build integration of extensions and appearance — called by
// src/ops/publish.ts (buildSite, renderPreview) so every front door (admin,
// CLI, MCP) renders the same site:
//
//   const prepared = await preparePublish(ctx, source, { preview });
//   const result = await buildSiteFiles({ source: prepared.source, theme: prepared.theme, … });
//   result.warnings.push(...(await prepared.finish(result.files, result.routes)));
//
// preparePublish():
//   1. loads the enabled extensions of the store (host hook, see assets.ts),
//   2. resolves the theme (site theme.id: built-in or theme extension),
//   3. switches the code highlighting pair (appearance codeTheme),
//   4. builds the effective theme: stylesheet + component / module CSS +
//      theme.appearanceCss(appearance) + custom CSS; client JS + extension JS,
//   5. points the site's favicon / navbar logo at the appearance images,
//   6. runs the `markdown.source` filter on every doc / post / page body.
// finish():
//   7. injects head tags (Google font, `page.head` filter) and body-end HTML
//      (`page.bodyEnd`), runs `page.html`, adds `publish.extraFiles` and the
//      brand images.
// A project without appearance doc nor extension builds byte-identical.

import { findCodeTheme, DEFAULT_CODE_THEME } from "../appearance/codeThemes";
import { googleFontsHref } from "../appearance/fonts";
import { explicitAppearance } from "../appearance/schema";
import { APPEARANCE_DOC_ID, type SiteAppearance } from "../appearance/types";
import { plugins as defaultPlugins, type DocFilterName, type DocFilterPayloads, type PageHookInfo, type PluginRegistry } from "../core/pluginRegistry";
import type { ProjectSource, RouteInfo } from "../core/project";
import { routeToFilePaths } from "../core/routes";
import type { OpsContext } from "../ops/context";
import { getCodeThemes, setCodeThemes } from "../publish/highlight";
import { notFoundFilePath } from "../publish/render";
import { getTheme } from "../themes";
import type { ThemeManifest } from "../themes/types";
import { listSiteAssets, syncExtensionsForBuild } from "./assets";

export const BRAND_DIR = "theme-assets/brand";

export interface PreparedPublish {
  source: ProjectSource;
  theme: ThemeManifest;
  /** Effective explicit appearance (theme defaults ← project values). */
  appearance: Partial<SiteAppearance>;
  warnings: string[];
  /** Post-processes the built files in place; returns extra warnings. */
  finish(files: Map<string, string | Uint8Array>, routes: RouteInfo[]): Promise<string[]>;
}

function registries(ctx: OpsContext): PluginRegistry[] {
  return ctx.plugins && ctx.plugins !== defaultPlugins ? [defaultPlugins, ctx.plugins] : [defaultPlugins];
}

function hasFilter(regs: PluginRegistry[], hook: DocFilterName): boolean {
  return regs.some((r) => r.listHooks().filters.includes(hook));
}

async function applyFilter<K extends DocFilterName>(regs: PluginRegistry[], hook: K, value: DocFilterPayloads[K]["value"], info: DocFilterPayloads[K]["info"]): Promise<DocFilterPayloads[K]["value"]> {
  let v = value;
  for (const r of regs) v = await r.applyFilters(hook, v, info);
  return v;
}

const EXT: Record<string, string> = { png: "png", jpeg: "jpg", gif: "gif", webp: "webp", "svg+xml": "svg", "x-icon": "ico", "vnd.microsoft.icon": "ico" };

function decodeDataUrl(url: string): { ext: string; bytes: Uint8Array } | null {
  const m = /^data:image\/([a-z0-9.+-]+);base64,(.*)$/i.exec(url);
  if (!m) return null;
  const bin = typeof atob === "function" ? atob(m[2]) : Buffer.from(m[2], "base64").toString("binary");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { ext: EXT[m[1].toLowerCase()] ?? "img", bytes };
}

function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

async function applyCodeTheme(id: string | undefined, warnings: string[]): Promise<void> {
  const pair = findCodeTheme(id ?? DEFAULT_CODE_THEME);
  const current = getCodeThemes();
  if (current.light === pair.light && current.dark === pair.dark) return;
  if (pair.id === DEFAULT_CODE_THEME) return setCodeThemes(null);
  try {
    const { loadCodeTheme } = await import("../appearance/codeThemeLoaders");
    const [light, dark] = await Promise.all([loadCodeTheme(pair.light), loadCodeTheme(pair.dark)]);
    await setCodeThemes({ light, dark });
  } catch (err) {
    warnings.push(`Code theme "${pair.id}" could not be loaded: ${err instanceof Error ? err.message : String(err)}`);
    await setCodeThemes(null);
  }
}

/** The stored appearance values (explicit only). */
export function storedAppearance(ctx: Pick<OpsContext, "store">): Partial<SiteAppearance> {
  return explicitAppearance(ctx.store.get("config", APPEARANCE_DOC_ID) as Record<string, unknown> | undefined);
}

/** Theme stylesheet + appearance + extension CSS, client JS + extension JS. */
export function effectiveTheme(theme: ThemeManifest, appearance: Partial<SiteAppearance>): ThemeManifest {
  const assets = listSiteAssets();
  const css = [
    ...assets.filter((a) => a.css).map((a) => `/* extension: ${a.id} */\n${a.css}`),
    theme.appearanceCss ? theme.appearanceCss(appearance) : "",
    appearance.customCss ? `/* custom CSS (config/appearance) */\n${appearance.customCss}` : "",
  ].filter((s) => s.trim());
  const js = assets.filter((a) => a.js).map((a) => `/* extension: ${a.id} */\n;(function(){\n${a.js}\n})();`);
  if (!css.length && !js.length) return theme;
  return {
    ...theme,
    cssText: [theme.cssText, ...css].join("\n"),
    clientJs: [theme.clientJs, ...js].join("\n"),
  };
}

export async function preparePublish(ctx: OpsContext, input: ProjectSource, opts: { preview?: boolean } = {}): Promise<PreparedPublish> {
  const warnings: string[] = [];
  const preview = !!opts.preview;
  try {
    await syncExtensionsForBuild(ctx.store);
  } catch (err) {
    warnings.push(`Extensions could not be loaded: ${err instanceof Error ? err.message : String(err)}`);
  }
  const requested = input.site.theme?.id;
  const base = getTheme(requested);
  if (requested && base.id !== requested) warnings.push(`Theme "${requested}" is not available (not installed or disabled): using "${base.id}".`);
  const appearance: Partial<SiteAppearance> = { ...explicitAppearance(base.appearanceDefaults), ...storedAppearance(ctx) };
  await applyCodeTheme(appearance.codeTheme, warnings);
  const theme = effectiveTheme(base, appearance);

  // Brand images: files (builds) or data URLs (single-page previews).
  let source = input;
  const brandFiles = new Map<string, Uint8Array>();
  const brandPath = (key: "logo" | "logoDark" | "favicon"): string | undefined => {
    const url = appearance[key];
    if (!url) return undefined;
    if (preview) return url;
    const decoded = decodeDataUrl(url);
    if (!decoded) return undefined;
    const path = `${BRAND_DIR}/${key === "logoDark" ? "logo-dark" : key}-${shortHash(url)}.${decoded.ext}`;
    brandFiles.set(path, decoded.bytes);
    return path;
  };
  const logo = brandPath("logo");
  const logoDark = brandPath("logoDark");
  const favicon = brandPath("favicon");
  if (logo || logoDark || favicon) {
    const site = { ...input.site };
    if (favicon) site.favicon = favicon;
    if (logo || logoDark) {
      const navbar = site.navbar ?? { items: [] };
      const current = navbar.logo;
      const src = logo ?? current?.src ?? logoDark!;
      site.navbar = { ...navbar, logo: { ...(current ?? {}), alt: current?.alt ?? site.title, src, ...(logoDark ? { srcDark: logoDark } : logo ? { srcDark: undefined } : {}) } };
    }
    source = { ...input, site };
  }

  // markdown.source on every body.
  const regs = registries(ctx);
  if (hasFilter(regs, "markdown.source")) {
    const map = async <T extends { id: string; body: string; locale?: string; version?: string }>(list: T[], kind: "doc" | "blog" | "page"): Promise<T[]> =>
      Promise.all(
        list.map(async (item) => {
          const body = await applyFilter(regs, "markdown.source", item.body, { kind, id: item.id, locale: item.locale, version: item.version, ctx });
          return typeof body === "string" && body !== item.body ? { ...item, body } : item;
        }),
      );
    source = {
      ...source,
      docs: await map(source.docs as unknown as { id: string; body: string }[], "doc") as unknown as ProjectSource["docs"],
      blog: await map(source.blog as unknown as { id: string; body: string }[], "blog") as unknown as ProjectSource["blog"],
      pages: await map(source.pages as unknown as { id: string; body: string }[], "page") as unknown as ProjectSource["pages"],
    };
  }

  const fontHref = googleFontsHref([appearance.font, appearance.headingFont]);

  async function finish(files: Map<string, string | Uint8Array>, routes: RouteInfo[]): Promise<string[]> {
    const out: string[] = [];
    const site = source.site;
    const byFile = new Map<string, RouteInfo>();
    for (const r of routes) {
      const paths = r.kind === "notFound" ? [notFoundFilePath(site, r.path)] : routeToFilePaths(r.path, { trailingSlash: site.trailingSlash, baseUrl: site.baseUrl });
      for (const p of paths) if (!byFile.has(p)) byFile.set(p, r);
    }
    const pageHooks = hasFilter(regs, "page.head") || hasFilter(regs, "page.bodyEnd") || hasFilter(regs, "page.html");
    const fontTags = fontHref ? [`<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin=""/>`, `<link rel="stylesheet" href="${fontHref}"/>`] : [];
    if (pageHooks || fontTags.length) {
      for (const [file, content] of files) {
        if (!file.endsWith(".html") || typeof content !== "string") continue;
        const route = byFile.get(file);
        if (!route || route.kind === "redirect") continue;
        const info: PageHookInfo = { file, path: route.path, kind: route.kind, locale: route.locale ?? site.i18n?.defaultLocale ?? "en", ...(route.ref ? { ref: route.ref } : {}), preview, ctx };
        let html = content;
        const head = [...fontTags, ...(pageHooks ? await applyFilter(regs, "page.head", [], info) : [])].filter((s) => typeof s === "string" && s.trim());
        if (head.length) html = html.replace(/<\/head>/i, () => head.join("") + "</head>");
        const end = pageHooks ? (await applyFilter(regs, "page.bodyEnd", [], info)).filter((s) => typeof s === "string" && s.trim()) : [];
        if (end.length) {
          const i = html.toLowerCase().lastIndexOf("</body>");
          html = i >= 0 ? html.slice(0, i) + end.join("") + html.slice(i) : html + end.join("");
        }
        if (pageHooks) {
          const next = await applyFilter(regs, "page.html", html, info);
          if (typeof next === "string") html = next;
        }
        if (html !== content) files.set(file, html);
      }
    }
    for (const [path, bytes] of brandFiles) if (!files.has(path)) files.set(path, bytes);
    if (hasFilter(regs, "publish.extraFiles")) {
      const existing = new Set(files.keys());
      const extra = await applyFilter(regs, "publish.extraFiles", {}, { site: { title: site.title, url: site.url, baseUrl: site.baseUrl }, existing, preview, ctx });
      for (const [path, content] of Object.entries(extra && typeof extra === "object" ? extra : {})) {
        const clean = path.replace(/^\/+/, "");
        if (!clean || clean.split("/").some((seg) => seg === ".." || seg === ".")) {
          out.push(`publish.extraFiles: invalid path "${path}" skipped.`);
          continue;
        }
        if (existing.has(clean)) {
          out.push(`publish.extraFiles: ${clean} collides with a generated file; skipped.`);
          continue;
        }
        if (typeof content !== "string" && !(content instanceof Uint8Array)) {
          out.push(`publish.extraFiles: ${clean} is neither a string nor bytes; skipped.`);
          continue;
        }
        files.set(clean, content);
      }
    }
    return out;
  }

  return { source, theme, appearance, warnings, finish };
}
