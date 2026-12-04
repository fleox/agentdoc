// Docs: list / get / create / update / delete / move / reorder / search.
// Every write is one store.write() with a human commit message and emits
// the matching plugin action once it succeeded.

import { patchFrontMatter, validateDocFrontMatter } from "../core/frontMatter";
import { inboundLinks, rewriteLinksForMove } from "../core/links";
import { buildProjectModel, type ProjectModel, type ResolvedDoc } from "../core/project";
import { canonicalPath, docIdOf, docSlug, docStoreId, joinUrl, splitDocPath } from "../core/routes";
import { buildSearchDocuments, createSearchIndex, runSearch, type SearchDocument } from "../core/search";
import type { CategoryMeta, DocPage, Redirect } from "../core/types";
import type { DocMutation, StoredDoc } from "../data/types";
import { locateFile } from "../data/docsFs/layout";
import { actorId, assertCan, emit, OpsError, type OpsContext } from "./context";
import type { CreateDocInput, DocDetails, DocRefOptions, DocSummary, ListDocsOptions, MoveDocOptions, MoveDocResult, SearchHit, UpdateDocInput } from "./contract";
import {
  cleanPage,
  docsOf,
  getPage,
  modelFor,
  normalizeDir,
  normalizeMarkdownPath,
  plain,
  projectSource,
  redirectsOf,
  scope,
  siteOf,
  summaryOf,
  versionNames,
  withoutBase,
} from "./helpers";
import type MiniSearch from "minisearch";

// ─── Resolution ─────────────────────────────────────────────────────────

function fromPermalink(ctx: OpsContext, ref: string, preferred: ProjectModel): ResolvedDoc | undefined {
  let path = ref;
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return undefined;
    }
  }
  const canon = canonicalPath(path);
  const find = (m: ProjectModel) => m.docs.find((d) => canonicalPath(d.permalink) === canon);
  const hit = find(preferred);
  if (hit) return hit;
  for (const v of versionNames(ctx.store)) {
    for (const l of preferred.locales.map((x) => x.code)) {
      const m = modelFor(ctx.store, v, l);
      const r = find(m);
      if (r) return r;
    }
  }
  return undefined;
}

/** Finds the stored page a reference points to (store id, doc id, project path, docs-relative path or permalink). */
export function resolveDocRef(ctx: OpsContext, ref: string, opts?: DocRefOptions): DocPage {
  assertCan(ctx, "docs.read");
  if (typeof ref !== "string" || !ref.trim()) throw new OpsError("validation", "A doc reference is required.");
  const r = ref.trim();
  const direct = getPage(ctx.store, r);
  if (direct) return direct;
  const { version, locale, defaultLocale } = scope(ctx.store, opts);
  // Project path ("docs/x.md", "versioned_docs/version-1/x.md", "i18n/fr/…").
  const loc = locateFile(r.replace(/^\/+/, ""));
  if (loc.kind === "doc") {
    const page = getPage(ctx.store, docStoreId(loc.version, loc.locale ?? defaultLocale, loc.rel));
    if (page) return page;
  }
  // Docs-relative path.
  if (/\.mdx?$/i.test(r)) {
    const rel = r.replace(/^\/+/, "");
    const page = getPage(ctx.store, docStoreId(version, locale, rel)) ?? getPage(ctx.store, docStoreId(version, defaultLocale, rel));
    if (page) return page;
  }
  const model = modelFor(ctx.store, version, locale);
  const byId = model.docsById.get(r.replace(/^\/+/, "").replace(/\.mdx?$/i, ""));
  if (byId) return getPage(ctx.store, byId.storeId)!;
  if (r.startsWith("/") || /^https?:\/\//i.test(r)) {
    const hit = fromPermalink(ctx, r, model);
    if (hit) return getPage(ctx.store, hit.storeId)!;
  }
  throw new OpsError("notFound", `Doc "${r}" not found (in version ${version}, locale ${locale}). Use a doc id ("guides/install"), a path ("docs/guides/install.md") or a permalink.`);
}

function resolvedOf(ctx: OpsContext, page: DocPage, locale?: string): { model: ProjectModel; resolved: ResolvedDoc } {
  const model = modelFor(ctx.store, page.version, locale ?? page.locale);
  let resolved = model.docsByStoreId.get(page.id);
  if (!resolved) {
    // A source page seen from a locale: find its fallback entry by path.
    resolved = model.docsByPath?.get(page.path);
  }
  if (!resolved) {
    // Duplicate id or orphan translation: resolve it standalone.
    const m = buildProjectModel({ ...projectSource(ctx.store), docs: [page.locale === model.defaultLocale ? page : { ...page, locale: model.defaultLocale! }] }, { version: page.version, locale: page.locale });
    resolved = m.docs[0];
    if (!resolved) throw new OpsError("notFound", `Doc "${page.id}" can't be resolved.`);
    return { model: m, resolved };
  }
  return { model, resolved };
}

function details(ctx: OpsContext, page: DocPage, locale?: string): DocDetails {
  const { model, resolved } = resolvedOf(ctx, page, locale);
  const inbound = model.docsByStoreId.has(resolved.storeId) ? inboundLinks(model, resolved).map(({ doc, count }) => ({ storeId: doc.storeId, title: doc.title, count })) : [];
  return { ...summaryOf(resolved, page), page, resolved, inboundLinks: inbound };
}

// ─── Reads ──────────────────────────────────────────────────────────────

export function listDocs(ctx: OpsContext, opts: ListDocsOptions = {}): DocSummary[] {
  assertCan(ctx, "docs.read");
  const { version, locale } = scope(ctx.store, opts);
  const model = modelFor(ctx.store, version, locale);
  const dir = opts.dir ? normalizeDir(opts.dir) : "";
  const q = opts.query?.trim().toLowerCase();
  const out: DocSummary[] = [];
  for (const d of model.docs) {
    if (opts.includeDrafts === false && d.draft) continue;
    if (dir && !(d.path.startsWith(dir + "/"))) continue;
    if (q && !`${d.title}\n${d.docId}\n${d.path}`.toLowerCase().includes(q)) continue;
    const page = getPage(ctx.store, d.storeId);
    if (page) out.push(summaryOf(d, page));
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export function getDoc(ctx: OpsContext, ref: string, opts?: DocRefOptions): DocDetails {
  const page = resolveDocRef(ctx, ref, opts);
  return details(ctx, page, opts?.locale);
}

const searchCache = new WeakMap<ProjectModel, { index: MiniSearch<SearchDocument>; docs: Map<string, SearchDocument> }>();

export function searchDocs(ctx: OpsContext, query: string, opts: DocRefOptions & { limit?: number } = {}): SearchHit[] {
  assertCan(ctx, "docs.read");
  const { version, locale } = scope(ctx.store, opts);
  const model = modelFor(ctx.store, version, locale);
  let entry = searchCache.get(model);
  if (!entry) {
    const docs = buildSearchDocuments(model, undefined, { includeUnlisted: true });
    entry = { index: createSearchIndex(docs), docs: new Map(docs.map((d) => [d.id, d])) };
    searchCache.set(model, entry);
  }
  return runSearch(entry.index, entry.docs, query ?? "", opts.limit ?? 10);
}

// ─── Validation helpers ─────────────────────────────────────────────────

function assertFrontMatter(fm: Record<string, unknown>): void {
  const issues = validateDocFrontMatter(fm);
  if (issues.length) throw new OpsError("validation", `Invalid front matter: ${issues.map((i) => i.message).join(" ")}`, { issues });
}

/** Refuses a doc id or permalink that another doc of the same version / locale already has. */
function assertNoClash(ctx: OpsContext, page: DocPage, ignoreStoreIds: Set<string>): void {
  const site = siteOf(ctx.store);
  const model = modelFor(ctx.store, page.version, page.locale);
  const opts = { numberPrefixParser: site.docs.numberPrefixParser !== false };
  const id = docIdOf(page.path, page.frontMatter, opts);
  const other = model.docsById.get(id);
  if (other && !ignoreStoreIds.has(other.storeId) && other.path !== page.path) throw new OpsError("conflict", `Doc id "${id}" is already used by ${other.filePath}.`);
  if (page.frontMatter.draft === true) return;
  const permalink = joinUrl(model.versionBase ?? "/", docSlug(page.path, page.frontMatter, opts));
  const clash = model.docs.find((d) => !d.draft && canonicalPath(d.permalink) === canonicalPath(permalink) && !ignoreStoreIds.has(d.storeId) && d.path !== page.path);
  if (clash) throw new OpsError("conflict", `URL ${permalink} is already used by ${clash.filePath}.`);
  const gi = model.generatedIndexes.find((g) => canonicalPath(g.permalink) === canonicalPath(permalink));
  if (gi) throw new OpsError("conflict", `URL ${permalink} is already used by the generated index of category "${gi.categoryLabel}".`);
}

function stripPrefix(path: string, version: string, locale: string, defaultLocale: string): string {
  const p = path.trim().replace(/^\/+/, "");
  const loc = locateFile(p);
  if (loc.kind === "doc" && loc.version === version && (loc.locale ?? defaultLocale) === locale) return loc.rel;
  return p;
}

// ─── Writes ─────────────────────────────────────────────────────────────

export async function createDoc(ctx: OpsContext, input: CreateDocInput): Promise<DocDetails> {
  assertCan(ctx, "docs.write");
  const { version, locale, defaultLocale } = scope(ctx.store, input);
  const path = normalizeMarkdownPath(stripPrefix(input.path, version, locale, defaultLocale), { format: input.format });
  const storeId = docStoreId(version, locale, path);
  if (getPage(ctx.store, storeId)) throw new OpsError("conflict", `A doc already exists at ${path} (version ${version}, locale ${locale}).`);
  const frontMatter: Record<string, unknown> = { ...(input.title ? { title: input.title } : {}), ...(input.frontMatter ?? {}) };
  assertFrontMatter(frontMatter);
  const now = ctx.now();
  const page: DocPage = {
    id: storeId,
    version,
    locale,
    path,
    format: path.endsWith(".mdx") ? "mdx" : "md",
    frontMatter,
    body: input.body ?? "",
    createdAt: now,
    updatedAt: now,
    ...(actorId(ctx) ? { updatedBy: actorId(ctx) } : {}),
  };
  assertNoClash(ctx, page, new Set());
  await ctx.store.write([{ op: "set", collection: "docs", doc: page as unknown as StoredDoc }], { message: `Create doc ${path}` });
  await emit(ctx, "doc.created", { doc: page });
  return details(ctx, page);
}

export async function updateDoc(ctx: OpsContext, ref: string, patch: UpdateDocInput, opts?: DocRefOptions): Promise<DocDetails> {
  assertCan(ctx, "docs.write");
  const before = resolveDocRef(ctx, ref, opts);
  if (opts?.locale && before.locale !== opts.locale) {
    throw new OpsError("validation", `"${ref}" has no ${opts.locale} translation yet; create it with saveTranslation.`);
  }
  let frontMatter = plain(before.frontMatter) as Record<string, unknown>;
  if (patch.frontMatter) {
    frontMatter = patch.replaceFrontMatter ? Object.fromEntries(Object.entries(patch.frontMatter).filter(([, v]) => v !== undefined)) : patchFrontMatter(frontMatter, patch.frontMatter);
  }
  assertFrontMatter(frontMatter);
  const body = typeof patch.body === "string" ? patch.body : before.body;
  if (JSON.stringify(frontMatter) === JSON.stringify(before.frontMatter) && body === before.body) return details(ctx, before, opts?.locale);
  const after: DocPage = { ...cleanPage(plain(before)), frontMatter, body, updatedAt: ctx.now(), ...(actorId(ctx) ? { updatedBy: actorId(ctx) } : {}) };
  assertNoClash(ctx, after, new Set([before.id]));
  await ctx.store.write([{ op: "set", collection: "docs", doc: after as unknown as StoredDoc }], { message: `Update doc ${before.path}${before.locale !== siteOf(ctx.store).i18n.defaultLocale ? ` (${before.locale})` : ""}` });
  await emit(ctx, "doc.updated", { doc: after, before });
  return details(ctx, after, opts?.locale);
}

function redirectMutations(ctx: OpsContext, from: string, to: string, reason: string): { mutations: DocMutation[]; redirect: Redirect } {
  const now = ctx.now();
  const mutations: DocMutation[] = [];
  // No chains: redirects that pointed to `from` now point to `to`.
  for (const r of redirectsOf(ctx.store)) {
    if (canonicalPath(r.to) === canonicalPath(from) && r.from !== from) mutations.push({ op: "set", collection: "redirects", doc: { ...plain(r), to } as unknown as StoredDoc });
    if (canonicalPath(r.from) === canonicalPath(to)) mutations.push({ op: "delete", collection: "redirects", id: r.id });
  }
  const redirect: Redirect = { id: from, from, to, createdAt: now, reason };
  mutations.push({ op: "set", collection: "redirects", doc: redirect as unknown as StoredDoc });
  return { mutations, redirect };
}

export async function deleteDoc(ctx: OpsContext, ref: string, opts: DocRefOptions & { redirectTo?: string } = {}): Promise<{ storeId: string; redirect?: string }> {
  assertCan(ctx, "docs.write");
  const page = resolveDocRef(ctx, ref, opts);
  const site = siteOf(ctx.store);
  const mutations: DocMutation[] = [{ op: "delete", collection: "docs", id: page.id }];
  // Deleting a source doc deletes its translations too.
  const removed: DocPage[] = [page];
  if (page.locale === site.i18n.defaultLocale) {
    for (const d of docsOf(ctx.store)) {
      if (d.version === page.version && d.path === page.path && d.id !== page.id) {
        mutations.push({ op: "delete", collection: "docs", id: d.id });
        removed.push(d);
      }
    }
  }
  let redirectFrom: string | undefined;
  if (opts.redirectTo) {
    const { resolved } = resolvedOf(ctx, page);
    let to = opts.redirectTo.trim();
    if (!/^https?:\/\//i.test(to)) {
      try {
        const target = resolveDocRef(ctx, to, { version: page.version, locale: page.locale });
        if (target.id === page.id) throw new OpsError("validation", "A doc can't redirect to itself.");
        to = resolvedOf(ctx, target).resolved.permalink;
      } catch (err) {
        if (err instanceof OpsError && err.code !== "notFound") throw err;
        if (!to.startsWith("/")) throw err;
      }
      to = withoutBase(site, to);
    }
    redirectFrom = withoutBase(site, resolved.permalink);
    mutations.push(...redirectMutations(ctx, redirectFrom, to, "delete").mutations);
  }
  await ctx.store.write(mutations, { message: `Delete doc ${page.path}${removed.length > 1 ? ` and ${removed.length - 1} translation(s)` : ""}` });
  for (const d of removed) await emit(ctx, "doc.deleted", { doc: d });
  return { storeId: page.id, ...(redirectFrom ? { redirect: redirectFrom } : {}) };
}

/** `dryRun`: computes the same result (rewritten links, redirect) without writing. */
export async function moveDoc(ctx: OpsContext, ref: string, newPath: string, opts: DocRefOptions & MoveDocOptions & { dryRun?: boolean } = {}): Promise<MoveDocResult> {
  assertCan(ctx, "docs.write");
  const page = resolveDocRef(ctx, ref, opts);
  const site = siteOf(ctx.store);
  const defaultLocale = site.i18n.defaultLocale;
  if (page.locale !== defaultLocale) throw new OpsError("validation", `Move the source doc (${defaultLocale}); translations follow it.`);
  const target = normalizeMarkdownPath(stripPrefix(newPath, page.version, defaultLocale, defaultLocale));
  if (target === page.path) throw new OpsError("validation", `${page.path} is already at that path.`);
  if (getPage(ctx.store, docStoreId(page.version, defaultLocale, target))) throw new OpsError("conflict", `A doc already exists at ${target}.`);

  const all = docsOf(ctx.store);
  const versionDocs = all.filter((d) => d.version === page.version);
  const moving = versionDocs.filter((d) => d.path === page.path && (d.id === page.id || opts.withTranslations !== false));
  const now = ctx.now();
  const moved = new Map<string, DocPage>();
  for (const d of moving) moved.set(d.id, { ...cleanPage(plain(d)), id: docStoreId(d.version, d.locale, target), path: target, updatedAt: now, ...(actorId(ctx) ? { updatedBy: actorId(ctx) } : {}) });
  const movedSelf = moved.get(page.id)!;
  assertNoClash(ctx, movedSelf, new Set([page.id]));

  // Old / new permalinks per locale.
  const source = projectSource(ctx.store);
  const afterDocs = all.filter((d) => !moved.has(d.id)).concat([...moved.values()]);
  const permalinks = new Map<string, { from: string; to: string }>();
  for (const d of moving) {
    const before = modelFor(ctx.store, d.version, d.locale).docsByPath?.get(page.path);
    const afterModel = buildProjectModel({ ...source, docs: afterDocs }, { version: d.version, locale: d.locale, siteRoutes: false });
    const after = afterModel.docsByPath?.get(target);
    if (before && after) permalinks.set(d.locale, { from: before.permalink, to: after.permalink });
  }

  const mutations: DocMutation[] = [];
  for (const [oldId, d] of moved) {
    mutations.push({ op: "delete", collection: "docs", id: oldId });
    mutations.push({ op: "set", collection: "docs", doc: d as unknown as StoredDoc });
  }

  // Inbound links (and the moved doc's own relative links).
  const rewritten: MoveDocResult["rewritten"] = [];
  if (opts.rewriteLinks !== false) {
    const existingByLocale = new Map<string, Set<string>>();
    const existing = (locale: string) => {
      let set = existingByLocale.get(locale);
      if (!set) {
        set = new Set(versionDocs.filter((d) => d.locale === defaultLocale || d.locale === locale).map((d) => d.path));
        existingByLocale.set(locale, set);
      }
      return set;
    };
    for (const d of versionDocs) {
      const isMoved = moved.has(d.id);
      const current = isMoved ? moved.get(d.id)! : d;
      const links = permalinks.get(d.locale) ?? permalinks.get(defaultLocale);
      const res = rewriteLinksForMove(current.body ?? "", {
        docPath: d.path,
        newDocPath: isMoved ? target : d.path,
        movedFrom: page.path,
        movedTo: target,
        existing: existing(d.locale),
        ...(links ? { oldPermalink: withoutBase(site, links.from), newPermalink: withoutBase(site, links.to) } : {}),
      });
      // Permalink links may also be written with the baseUrl.
      let body = res.body;
      let count = res.count;
      if (links && withoutBase(site, links.from) !== links.from) {
        const again = rewriteLinksForMove(body, { docPath: isMoved ? target : d.path, movedFrom: "\u0000", movedTo: "\u0000", existing: new Set(), oldPermalink: links.from, newPermalink: links.to });
        body = again.body;
        count += again.count;
      }
      if (!count) continue;
      const updated = { ...cleanPage(plain(current)), body, updatedAt: now };
      if (isMoved) moved.set(d.id, updated);
      const idx = mutations.findIndex((m) => m.op === "set" && m.doc.id === updated.id);
      if (idx >= 0) mutations[idx] = { op: "set", collection: "docs", doc: updated as unknown as StoredDoc };
      else mutations.push({ op: "set", collection: "docs", doc: updated as unknown as StoredDoc });
      rewritten.push({ storeId: updated.id, links: count });
    }
  }

  // Redirects from the old URLs.
  let redirect: Redirect | undefined;
  if (opts.redirect !== false) {
    for (const [locale, { from, to }] of permalinks) {
      if (canonicalPath(from) === canonicalPath(to)) continue;
      const r = redirectMutations(ctx, withoutBase(site, from), withoutBase(site, to), "move");
      mutations.push(...r.mutations);
      if (locale === defaultLocale) redirect = r.redirect;
    }
  }

  const fromLinks = permalinks.get(defaultLocale);
  const result: MoveDocResult = {
    from: { storeId: page.id, permalink: fromLinks?.from ?? "" },
    to: { storeId: movedSelf.id, permalink: fromLinks?.to ?? "" },
    rewritten,
    ...(redirect ? { redirect } : {}),
  };
  if (opts.dryRun) return result;
  await ctx.store.write(mutations, { message: `Move doc ${page.path} → ${target}${rewritten.length ? ` (links updated in ${rewritten.length} doc${rewritten.length > 1 ? "s" : ""})` : ""}` });
  for (const [oldId, d] of moved) await emit(ctx, "doc.moved", { from: oldId, to: d.id, doc: d });
  return result;
}

export async function reorderDocs(ctx: OpsContext, dir: string, orderedPaths: string[], opts: DocRefOptions = {}): Promise<{ updated: number }> {
  assertCan(ctx, "docs.write");
  const { version, defaultLocale } = scope(ctx.store, opts);
  const base = normalizeDir(dir ?? "");
  if (!Array.isArray(orderedPaths) || !orderedPaths.length) throw new OpsError("validation", "orderedPaths must list the docs / folders of the folder in their new order.");
  const now = ctx.now();
  const mutations: DocMutation[] = [];
  const seen = new Set<string>();
  orderedPaths.forEach((raw, i) => {
    const position = i + 1;
    // Doc paths and sub-folder paths, docs-relative or relative to `dir`.
    let p = String(raw).trim().replace(/^\/+|\/+$/g, "");
    if (base && !p.startsWith(base + "/")) p = `${base}/${p}`;
    if (seen.has(p)) throw new OpsError("validation", `"${raw}" is listed twice.`);
    seen.add(p);
    const parent = splitDocPath(p).dir;
    if (parent !== base) throw new OpsError("validation", `"${raw}" is not directly inside "${base || "."}".`);
    const docPath = /\.mdx?$/i.test(p) ? p : getPage(ctx.store, docStoreId(version, defaultLocale, `${p}.md`)) ? `${p}.md` : getPage(ctx.store, docStoreId(version, defaultLocale, `${p}.mdx`)) ? `${p}.mdx` : null;
    if (docPath) {
      const page = getPage(ctx.store, docStoreId(version, defaultLocale, docPath));
      if (!page) throw new OpsError("notFound", `Doc ${docPath} not found.`);
      if (page.frontMatter.sidebar_position === position) return;
      mutations.push({ op: "set", collection: "docs", doc: { ...cleanPage(plain(page)), frontMatter: { ...plain(page.frontMatter), sidebar_position: position }, updatedAt: now } as unknown as StoredDoc });
      return;
    }
    // A folder → its category position.
    const hasDocs = docsOf(ctx.store).some((d) => d.version === version && d.locale === defaultLocale && d.path.startsWith(p + "/"));
    if (!hasDocs) throw new OpsError("notFound", `"${raw}" is neither a doc nor a folder with docs.`);
    const id = docStoreId(version, defaultLocale, p);
    const cat = ctx.store.get("categories", id) as unknown as CategoryMeta | undefined;
    if (cat?.position === position) return;
    const next: CategoryMeta = cat ? { ...plain(cat), position } : { id, version, locale: defaultLocale, dir: p, position };
    mutations.push({ op: "set", collection: "categories", doc: next as unknown as StoredDoc });
  });
  if (mutations.length) await ctx.store.write(mutations, { message: `Reorder ${base || "docs root"}` });
  return { updated: mutations.length };
}

