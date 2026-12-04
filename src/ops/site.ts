// Site configuration (config/site → agentdoc.config.json).

import type { SiteConfig } from "../core/types";
import type { StoredDoc } from "../data/types";
import { assertCan, emit, OpsError, type OpsContext } from "./context";
import { DEFAULT_SITE_CONFIG } from "./defaults";
import { deepMerge, docsOf, isPlainObject, plain, siteOf, storedSite } from "./helpers";

export { DEFAULT_SITE_CONFIG };

export function getSiteConfig(ctx: OpsContext): SiteConfig {
  assertCan(ctx, "settings.read");
  return siteOf(ctx.store);
}

/** Validates (and normalizes) a full site config. Throws OpsError("validation"). */
export function validateSiteConfig(site: SiteConfig): SiteConfig {
  const problems: string[] = [];
  const out = { ...site };
  if (typeof out.title !== "string" || !out.title.trim()) problems.push("title is required.");
  if (typeof out.url !== "string" || !/^https?:\/\/[^/\s]+/i.test(out.url)) problems.push('url must be an origin like "https://docs.example.com".');
  else out.url = out.url.replace(/\/+$/, "");
  if (typeof out.baseUrl !== "string") problems.push('baseUrl must be a path like "/" or "/docs/".');
  else {
    const t = out.baseUrl.trim().replace(/^\/+|\/+$/g, "");
    out.baseUrl = t ? `/${t}/` : "/";
  }
  if (!isPlainObject(out.i18n) || typeof out.i18n.defaultLocale !== "string" || !Array.isArray(out.i18n.locales)) problems.push("i18n must be { defaultLocale, locales }.");
  else if (!out.i18n.locales.includes(out.i18n.defaultLocale)) out.i18n = { ...out.i18n, locales: [out.i18n.defaultLocale, ...out.i18n.locales] };
  if (!isPlainObject(out.docs) || typeof out.docs.routeBasePath !== "string") problems.push('docs.routeBasePath must be a string ("docs" or "").');
  else out.docs = { ...out.docs, routeBasePath: out.docs.routeBasePath.replace(/^\/+|\/+$/g, "") };
  if (out.trailingSlash !== undefined && typeof out.trailingSlash !== "boolean") problems.push("trailingSlash must be true or false.");
  if (out.onBrokenLinks !== undefined && !["ignore", "log", "warn", "throw"].includes(out.onBrokenLinks)) problems.push("onBrokenLinks must be ignore, log, warn or throw.");
  if (out.tableOfContents) {
    const { minHeadingLevel: min, maxHeadingLevel: max } = out.tableOfContents;
    if (!(min >= 2 && max <= 6 && min <= max)) problems.push("tableOfContents levels must satisfy 2 <= min <= max <= 6.");
  }
  if (!isPlainObject(out.navbar) || !Array.isArray(out.navbar.items)) problems.push("navbar.items must be a list.");
  if (problems.length) throw new OpsError("validation", `Invalid site config: ${problems.join(" ")}`, { issues: problems });
  return out;
}

/** Deep patch: objects merge, `null` resets a key to its default. */
export async function updateSiteConfig(ctx: OpsContext, patch: Record<string, unknown>): Promise<SiteConfig> {
  assertCan(ctx, "settings.write");
  if (!isPlainObject(patch)) throw new OpsError("validation", "The patch must be an object.");
  const current = siteOf(ctx.store);
  const storedRaw = plain(storedSite(ctx.store) ?? {}) as Record<string, unknown>;
  const nextStored = deepMerge(storedRaw, patch);
  const merged = validateSiteConfig(deepMerge(plain(DEFAULT_SITE_CONFIG), nextStored as Record<string, unknown>));
  if (merged.i18n.defaultLocale !== current.i18n.defaultLocale && docsOf(ctx.store).length) {
    throw new OpsError("validation", "Changing the default locale of a project that has docs is not supported (the docs/ folder holds the default locale).");
  }
  // Store the normalized values the patch touched, keep the rest as stored.
  const toStore: Record<string, unknown> = { ...nextStored, id: "site", updatedAt: ctx.now() };
  for (const k of ["url", "baseUrl", "i18n", "docs"] as const) if (k in nextStored) toStore[k] = merged[k];
  await ctx.store.write([{ op: "set", collection: "config", doc: toStore as StoredDoc }], { message: "Update site settings" });
  await emit(ctx, "config.updated", { id: "site" });
  return siteOf(ctx.store);
}
