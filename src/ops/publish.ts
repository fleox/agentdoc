// Publish ops (owned by agent B — CLAUDE.md "Publish contract").
//
//   buildSite(ctx, opts)            store → SiteBuild (every file of the static site, in memory)
//   publishSite(ctx, target, opts)  build + upload what changed (sha256 vs config/publish-state),
//                                   delete what is no longer produced, ONE store.write of the state
//
// Rendering itself lives in src/publish/ (build.ts → render.tsx → themes).

import { buildProjectModel, type ProjectSource } from "../core/project";
import { sha256Hex } from "../core/sha256";
import type { AssetMeta, DocPage, PublishState } from "../core/types";
import { buildSiteFiles, type BuildAsset } from "../publish/build";
import { inlineThemeAssets } from "../publish/preview";
import { preparePublish } from "../extensions/publish";
import { actorId, assertCan, emit, OpsError, type OpsContext } from "./context";
import { projectSource } from "./helpers";
import type { BuildOptions, PublishOptions, PublishPlan, PublishReport, PublishTarget, SiteBuild } from "./contract";

export const PUBLISH_STATE_ID = "publish-state";
/** Files per uploadMany call. */
export const PUBLISH_CHUNK_SIZE = 50;

function list<T>(ctx: OpsContext, collection: Parameters<OpsContext["store"]["list"]>[0]): T[] {
  return ctx.store.list(collection) as unknown as T[];
}

/** The raw project (site config merged over DEFAULT_SITE_CONFIG), as buildProjectModel wants it. */
export function readProjectSource(ctx: OpsContext): ProjectSource {
  return projectSource(ctx.store);
}

function codeStrings(ctx: OpsContext, locales: string[]): Record<string, Record<string, unknown> | null> {
  const out: Record<string, Record<string, unknown> | null> = {};
  for (const l of locales) out[l] = (ctx.store.get("config", `code-${l}`) as Record<string, unknown> | undefined) ?? null;
  return out;
}

async function loadAssets(ctx: OpsContext, metas: AssetMeta[]): Promise<{ assets: BuildAsset[]; warnings: string[] }> {
  const assets: BuildAsset[] = [];
  const warnings: string[] = [];
  const files = ctx.store.files;
  if (!files) {
    if (metas.length) warnings.push(`${metas.length} asset(s) not copied: this backend has no file storage.`);
    return { assets, warnings };
  }
  for (const meta of [...metas].sort((a, b) => a.path.localeCompare(b.path))) {
    try {
      const bytes = await files.get(meta.id);
      if (bytes) assets.push({ path: meta.path, bytes });
      else warnings.push(`${meta.path}: asset bytes missing (${meta.id}); not published.`);
    } catch (err) {
      warnings.push(`${meta.path}: asset could not be read — ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { assets, warnings };
}

/** Builds the whole static site in memory (or only some routes for a preview). */
export async function buildSite(ctx: OpsContext, opts: BuildOptions = {}): Promise<SiteBuild> {
  assertCan(ctx, "docs.read");
  const metas = list<AssetMeta>(ctx, "assets");
  const preview = !!opts.only?.length;
  // Extensions + appearance (src/extensions/publish.ts): theme, CSS, hooks.
  const prepared = await preparePublish(ctx, readProjectSource(ctx), { preview });
  const source = prepared.source;
  const loaded = preview ? { assets: [], warnings: [] } : await loadAssets(ctx, metas);
  const locales = source.site.i18n?.locales?.length ? source.site.i18n.locales : [source.site.i18n?.defaultLocale ?? "en"];
  const result = await buildSiteFiles({
    source,
    theme: prepared.theme,
    assets: loaded.assets,
    assetPaths: metas.map((m) => m.path),
    codeStrings: codeStrings(ctx, [...new Set([...locales, ...source.locales.map((l) => l.code)])]),
    versions: opts.versions,
    locales: opts.locales,
    only: opts.only,
  });
  const hookWarnings = await prepared.finish(result.files, result.routes);
  return { files: result.files, routes: result.routes, warnings: [...prepared.warnings, ...loaded.warnings, ...result.warnings, ...hookWarnings] };
}

function hashOf(content: string | Uint8Array): string {
  return sha256Hex(content);
}

function readState(ctx: OpsContext): PublishState {
  const stored = ctx.store.get("config", PUBLISH_STATE_ID) as unknown as PublishState | undefined;
  return { id: PUBLISH_STATE_ID, files: {}, ...(stored ?? {}) } as PublishState;
}

/**
 * Builds and publishes the site to `target`:
 *   - uploads only files whose sha256 differs from config/publish-state (all with `force`),
 *   - deletes files published before but no longer produced (+ retries `pendingDeletes`),
 *   - `dryRun` returns the plan without touching the target or the store,
 *   - then ONE store.write of the new publish state, and `site.published`.
 * Partial builds (`versions` / `locales` / `only`) never delete anything and keep the
 * hashes of the files they did not produce.
 */
export async function publishSite(ctx: OpsContext, target: PublishTarget, opts: PublishOptions = {}): Promise<PublishReport> {
  assertCan(ctx, "publish");
  const build = await buildSite(ctx, opts);
  const partial = !!(opts.only?.length || opts.versions?.length || opts.locales?.length);
  const state = readState(ctx);
  const previous = state.files ?? {};

  const hashes = new Map<string, string>();
  for (const [path, content] of build.files) hashes.set(path, hashOf(content));

  const upload = [...hashes.keys()].filter((p) => opts.force || previous[p] !== hashes.get(p)).sort();
  const stale = partial ? [] : Object.keys(previous).filter((p) => !hashes.has(p));
  const retry = (state.pendingDeletes ?? []).filter((p) => !hashes.has(p));
  const toDelete = [...new Set([...stale, ...retry])].sort();
  const plan: PublishPlan = { upload, skip: hashes.size - upload.length, delete: toDelete };

  const report: PublishReport = {
    plan,
    uploaded: 0,
    skipped: plan.skip,
    deleted: 0,
    failedDeletes: [],
    dryRun: !!opts.dryRun,
    warnings: build.warnings,
    siteUrl: target.siteUrl,
  };
  if (opts.dryRun) return report;

  // Upload in chunks; remember what made it even when a later chunk fails.
  const uploaded: string[] = [];
  let uploadError: unknown = null;
  for (let i = 0; i < upload.length; i += PUBLISH_CHUNK_SIZE) {
    const chunk = upload.slice(i, i + PUBLISH_CHUNK_SIZE);
    try {
      await target.uploadMany(chunk.map((path) => ({ path, content: build.files.get(path)! })));
      uploaded.push(...chunk);
    } catch (err) {
      uploadError = err;
      break;
    }
  }

  let failedDeletes: string[] = [];
  if (!uploadError && toDelete.length) {
    try {
      failedDeletes = (await target.deleteMany(toDelete)).failed;
    } catch {
      failedDeletes = toDelete;
    }
  }

  if (target.flush) {
    try {
      await target.flush();
    } catch (err) {
      // Nothing was applied on the target (staged commit failed): keep the old state.
      throw new OpsError("conflict", `Publish failed: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
    }
  }

  const deletesAttempted = !uploadError;
  const deletedSet = new Set(deletesAttempted ? toDelete.filter((p) => !failedDeletes.includes(p)) : []);
  const pendingDeletes = deletesAttempted ? failedDeletes : toDelete;
  const uploadedSet = new Set(uploaded);
  const pending = new Set(upload);
  const files: Record<string, string> = {};
  // Partial builds keep the hashes of the files they did not produce.
  if (partial) for (const [p, h] of Object.entries(previous)) files[p] = h;
  for (const [p, h] of hashes) {
    if (uploadedSet.has(p) || !pending.has(p)) files[p] = h;
    else if (previous[p] !== undefined) files[p] = previous[p]; // not uploaded: retried next time
    else delete files[p];
  }
  const sortedFiles = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
  const nextState: PublishState = {
    id: PUBLISH_STATE_ID,
    files: sortedFiles,
    ...(pendingDeletes.length ? { pendingDeletes } : {}),
    lastPublishedAt: ctx.now(),
    ...(actorId(ctx) ? { lastPublishedBy: actorId(ctx) } : {}),
    target: [target.id, target.siteUrl].filter(Boolean).join(" "),
  };
  await ctx.store.write([{ op: "set", collection: "config", doc: nextState as unknown as { id: string } }], { message: "Publish site" });

  report.uploaded = uploaded.length;
  report.deleted = deletedSet.size;
  report.failedDeletes = deletesAttempted ? failedDeletes : [];
  if (uploadError) {
    throw new OpsError("conflict", `Publish interrupted after ${uploaded.length}/${upload.length} files: ${uploadError instanceof Error ? uploadError.message : String(uploadError)}`, {
      report,
    });
  }
  await emit(ctx, "site.published", { files: uploaded.length, deleted: report.deleted });
  return report;
}

export interface PreviewOptions {
  /** Site path of the page to render (permalink, baseUrl included). */
  path?: string;
  /** Render this doc, optionally with unsaved edits (live editor preview). */
  doc?: { storeId: string; body?: string; frontMatter?: DocPage["frontMatter"] };
  /** Inline the theme CSS / JS (iframe `srcdoc`). Default true. */
  inlineAssets?: boolean;
}

export interface PreviewResult {
  path: string;
  html: string;
  warnings: string[];
}

/**
 * Renders ONE page exactly as it will be published — for the admin's live
 * preview (unsaved edits through `doc`) and `agentdoc serve`. Never writes.
 */
export async function renderPreview(ctx: OpsContext, opts: PreviewOptions): Promise<PreviewResult> {
  assertCan(ctx, "docs.read");
  // Extensions + appearance (src/extensions/publish.ts): theme, CSS, hooks.
  const prepared = await preparePublish(ctx, readProjectSource(ctx), { preview: true });
  const source = prepared.source;
  let path = opts.path;
  if (opts.doc) {
    const original = source.docs.find((d) => d.id === opts.doc!.storeId);
    if (!original) throw new OpsError("notFound", `Doc not found: ${opts.doc.storeId}`);
    const edited = {
      ...original,
      ...(opts.doc.body !== undefined ? { body: opts.doc.body } : {}),
      ...(opts.doc.frontMatter !== undefined ? { frontMatter: opts.doc.frontMatter } : {}),
    };
    source.docs = source.docs.map((d) => (d.id === original.id ? edited : d));
    // Drafts are previewable: the preview never publishes anything.
    if (edited.frontMatter.draft === true) edited.frontMatter = { ...edited.frontMatter, draft: false };
    const model = buildProjectModel(source, { version: edited.version, locale: edited.locale });
    path ??= model.docsByStoreId.get(edited.id)?.permalink;
    if (!path) throw new OpsError("notFound", `No page for doc ${edited.id}`);
  }
  if (!path) throw new OpsError("validation", "renderPreview needs a path or a doc.");
  const theme = prepared.theme;
  const result = await buildSiteFiles({
    source,
    theme,
    assetPaths: list<AssetMeta>(ctx, "assets").map((m) => m.path),
    codeStrings: codeStrings(ctx, [...new Set([...(source.site.i18n?.locales ?? []), ...source.locales.map((l) => l.code)])]),
    only: [path],
  });
  const hookWarnings = await prepared.finish(result.files, result.routes);
  const file = [...result.files.entries()].find(([p]) => p.endsWith(".html"));
  if (!file) throw new OpsError("notFound", `No page at ${path}`);
  const html = String(file[1]);
  return { path, html: opts.inlineAssets === false ? html : inlineThemeAssets(html, theme), warnings: [...prepared.warnings, ...result.warnings, ...hookWarnings] };
}
