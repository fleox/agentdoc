// Locales (agentdoc.config.json → locales + i18n.locales) and
// translations (i18n/<locale>/docusaurus-plugin-content-docs/…).
// Staleness: a translation records the sha256 of its source body
// (`translatedFrom.hash`); when the source changes, it is stale.

import { projectLocales } from "../core/project";
import { docStoreId } from "../core/routes";
import { sha256Hex } from "../core/sha256";
import type { DocPage, LocaleDef } from "../core/types";
import type { DocMutation, StoredDoc } from "../data/types";
import { actorId, assertCan, emit, OpsError, type OpsContext } from "./context";
import type { DocDetails, TranslationStatusEntry } from "./contract";
import { getDoc, resolveDocRef } from "./docs";
import { blogOf, categoriesOf, docsOf, getPage, localesOf, modelFor, pagesOf, plain, requireVersion, siteOf, storedSite, withNavbarDropdown } from "./helpers";

const CODE_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

export function listLocales(ctx: OpsContext): LocaleDef[] {
  assertCan(ctx, "docs.read");
  return projectLocales(siteOf(ctx.store), localesOf(ctx.store));
}

function siteLocalesMutation(ctx: OpsContext, locales: string[]): DocMutation {
  const stored = plain(storedSite(ctx.store) ?? {}) as Record<string, unknown>;
  const site = siteOf(ctx.store);
  return { op: "set", collection: "config", doc: { ...stored, id: "site", i18n: { ...site.i18n, locales }, updatedAt: ctx.now() } as StoredDoc };
}

function validateLocalePatch(patch: Record<string, unknown>): void {
  if (patch.label !== undefined && (typeof patch.label !== "string" || !patch.label.trim())) throw new OpsError("validation", "label must be a non-empty string.");
  if (patch.direction !== undefined && patch.direction !== "ltr" && patch.direction !== "rtl") throw new OpsError("validation", 'direction must be "ltr" or "rtl".');
  for (const k of ["htmlLang", "path"]) if (patch[k] !== undefined && typeof patch[k] !== "string") throw new OpsError("validation", `${k} must be a string.`);
}

export async function addLocale(ctx: OpsContext, input: Omit<LocaleDef, "id"> & { /** Add a locale dropdown to the navbar when it has none (default true). */ navbarDropdown?: boolean }): Promise<LocaleDef> {
  const { navbarDropdown, ...locale } = input;
  assertCan(ctx, "settings.write");
  const code = (locale?.code ?? "").trim();
  if (!CODE_RE.test(code)) throw new OpsError("validation", `Invalid locale code "${locale?.code}" (e.g. "fr", "pt-BR").`);
  const site = siteOf(ctx.store);
  if (site.i18n.locales.includes(code) && ctx.store.get("locales", code)) throw new OpsError("conflict", `Locale "${code}" already exists.`);
  validateLocalePatch(locale as unknown as Record<string, unknown>);
  const def: LocaleDef = { ...locale, id: code, code, label: locale.label?.trim() || code };
  const mutations: DocMutation[] = [{ op: "set", collection: "locales", doc: def as unknown as StoredDoc }];
  if (!site.i18n.locales.includes(code)) {
    const m = siteLocalesMutation(ctx, [...site.i18n.locales, code]) as Extract<DocMutation, { op: "set" }>;
    // A second locale: readers need the locale dropdown (unless the navbar has one).
    const withDropdown = navbarDropdown === false ? null : withNavbarDropdown(ctx.store, "localeDropdown", m.doc as Record<string, unknown>);
    mutations.push(withDropdown ? { ...m, doc: withDropdown as StoredDoc } : m);
  }
  await ctx.store.write(mutations, { message: `Add locale ${code}` });
  await emit(ctx, "config.updated", { id: "site" });
  return def;
}

export async function updateLocale(ctx: OpsContext, code: string, patch: Partial<Omit<LocaleDef, "id" | "code">>): Promise<LocaleDef> {
  assertCan(ctx, "settings.write");
  const current = listLocales(ctx).find((l) => l.code === code);
  if (!current) throw new OpsError("notFound", `Locale "${code}" not found.`);
  validateLocalePatch(patch as Record<string, unknown>);
  const next: Record<string, unknown> = { ...plain(current) };
  for (const [k, v] of Object.entries(patch)) {
    if (k === "id" || k === "code" || v === undefined) continue;
    if (v === null) delete next[k];
    else next[k] = v;
  }
  await ctx.store.write([{ op: "set", collection: "locales", doc: { ...next, id: code, code } as StoredDoc }], { message: `Update locale ${code}` });
  return ctx.store.get("locales", code) as unknown as LocaleDef;
}

export async function removeLocale(ctx: OpsContext, code: string, opts: { deleteTranslations?: boolean } = {}): Promise<{ deletedDocs: number }> {
  assertCan(ctx, "settings.write");
  const site = siteOf(ctx.store);
  if (code === site.i18n.defaultLocale) throw new OpsError("validation", "The default locale can't be removed.");
  if (!listLocales(ctx).some((l) => l.code === code)) throw new OpsError("notFound", `Locale "${code}" not found.`);
  const mutations: DocMutation[] = [];
  if (ctx.store.get("locales", code)) mutations.push({ op: "delete", collection: "locales", id: code });
  if (site.i18n.locales.includes(code)) mutations.push(siteLocalesMutation(ctx, site.i18n.locales.filter((l) => l !== code)));
  let deletedDocs = 0;
  if (opts.deleteTranslations !== false) {
    for (const d of docsOf(ctx.store)) if (d.locale === code) {
      mutations.push({ op: "delete", collection: "docs", id: d.id });
      deletedDocs++;
    }
    for (const c of categoriesOf(ctx.store)) if (c.locale === code) mutations.push({ op: "delete", collection: "categories", id: c.id });
    for (const p of blogOf(ctx.store)) if (p.locale === code) mutations.push({ op: "delete", collection: "blog", id: p.id });
    for (const p of pagesOf(ctx.store)) if (p.locale === code) mutations.push({ op: "delete", collection: "pages", id: p.id });
    if (ctx.store.get("config", `code-${code}`)) mutations.push({ op: "delete", collection: "config", id: `code-${code}` });
  }
  await ctx.store.write(mutations, { message: `Remove locale ${code}${deletedDocs ? ` (${deletedDocs} translated docs)` : ""}` });
  await emit(ctx, "config.updated", { id: "site" });
  return { deletedDocs };
}

/** Hash recorded in `translatedFrom` (sha256 of the source body). */
export function translationHash(body: string): string {
  return sha256Hex(body ?? "");
}

export function translationStatus(ctx: OpsContext, locale: string, opts: { version?: string } = {}): TranslationStatusEntry[] {
  assertCan(ctx, "docs.read");
  const site = siteOf(ctx.store);
  if (!listLocales(ctx).some((l) => l.code === locale)) throw new OpsError("notFound", `Locale "${locale}" not found.`);
  if (locale === site.i18n.defaultLocale) throw new OpsError("validation", `${locale} is the default locale (the source).`);
  const version = requireVersion(ctx.store, opts.version);
  const model = modelFor(ctx.store, version, site.i18n.defaultLocale);
  return model.docs.map((d): TranslationStatusEntry => {
    const tr = getPage(ctx.store, docStoreId(version, locale, d.path));
    const source = getPage(ctx.store, d.storeId)!;
    if (!tr) return { docId: d.docId, sourceStoreId: d.storeId, status: "missing" };
    const stale = !!tr.translatedFrom && tr.translatedFrom.hash !== translationHash(source.body);
    return { docId: d.docId, sourceStoreId: d.storeId, translationStoreId: tr.id, status: stale ? "stale" : "upToDate" };
  });
}

export async function saveTranslation(ctx: OpsContext, input: { source: string; locale: string; version?: string; title?: string; frontMatter?: Record<string, unknown>; body: string }): Promise<DocDetails> {
  assertCan(ctx, "docs.write");
  const site = siteOf(ctx.store);
  const locale = input.locale;
  if (locale === site.i18n.defaultLocale) throw new OpsError("validation", `${locale} is the default locale; edit the doc itself.`);
  if (!listLocales(ctx).some((l) => l.code === locale)) throw new OpsError("notFound", `Locale "${locale}" not found; add it first.`);
  if (typeof input.body !== "string") throw new OpsError("validation", "body is required.");
  const version = requireVersion(ctx.store, input.version);
  const source = resolveDocRef(ctx, input.source, { version, locale: site.i18n.defaultLocale });
  if (source.locale !== site.i18n.defaultLocale) throw new OpsError("validation", "The source must be a default-locale doc.");
  const id = docStoreId(source.version, locale, source.path);
  const existing = getPage(ctx.store, id);
  const fm: Record<string, unknown> = plain(existing?.frontMatter ?? source.frontMatter);
  if (input.title) fm.title = input.title;
  for (const [k, v] of Object.entries(input.frontMatter ?? {})) {
    if (v === null || v === undefined) delete fm[k];
    else fm[k] = v;
  }
  const now = ctx.now();
  const page: DocPage = {
    ...(existing ? plain(existing) : {}),
    id,
    version: source.version,
    locale,
    path: source.path,
    format: source.format,
    frontMatter: fm,
    body: input.body,
    translatedFrom: { locale: site.i18n.defaultLocale, hash: translationHash(source.body) },
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    ...(actorId(ctx) ? { updatedBy: actorId(ctx) } : {}),
  };
  delete (page as DocPage & { frontMatterError?: unknown }).frontMatterError;
  await ctx.store.write([{ op: "set", collection: "docs", doc: page as unknown as StoredDoc }], { message: `${existing ? "Update" : "Add"} ${locale} translation of ${source.path}` });
  if (existing) await emit(ctx, "doc.updated", { doc: page, before: existing });
  else await emit(ctx, "doc.created", { doc: page });
  return getDoc(ctx, id, { version: source.version, locale });
}
