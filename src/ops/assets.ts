// Assets: static files (static/**) and files next to docs. Metadata in
// the `assets` collection, bytes in DataStore.files (docs-fs: the file at
// its project path).

import { assetIdForPath, mimeForPath } from "../core/assets";
import { extractLinks, isExternalHref, splitHref } from "../core/markdownScan";
import { normalizeBaseUrl, normalizeRelPath, splitDocPath, stripBaseUrl } from "../core/routes";
import { sha256Hex } from "../core/sha256";
import type { AssetMeta } from "../core/types";
import { fileStoreOf } from "../data/files";
import type { StoredDoc } from "../data/types";
import { isAssetPath } from "../data/docsFs/layout";
import { assertCan, OpsError, type OpsContext } from "./context";
import { blogOf, docsOf, pagesOf, siteOf } from "./helpers";
import { blogFolder, docFilePath, pagesFolder } from "../core/routes";

export const MAX_ASSET_BYTES = 25 * 1024 * 1024;

function assetsOf(ctx: OpsContext): AssetMeta[] {
  return ctx.store.list("assets") as unknown as AssetMeta[];
}

export function listAssets(ctx: OpsContext, opts: { prefix?: string } = {}): AssetMeta[] {
  assertCan(ctx, "docs.read");
  const prefix = (opts.prefix ?? "").replace(/^\/+/, "");
  return assetsOf(ctx)
    .filter((a) => a.path.startsWith(prefix))
    .sort((a, b) => a.path.localeCompare(b.path));
}

function findAsset(ctx: OpsContext, ref: string): AssetMeta {
  const r = (ref ?? "").trim();
  const byId = ctx.store.get("assets", r) as unknown as AssetMeta | undefined;
  if (byId) return byId;
  const path = r.replace(/^\/+/, "");
  const all = assetsOf(ctx);
  const hit = all.find((a) => a.path === path) ?? all.find((a) => a.path === `static/${path}`);
  if (!hit) throw new OpsError("notFound", `Asset "${ref}" not found.`);
  return hit;
}

export async function uploadAsset(ctx: OpsContext, input: { path: string; bytes: Uint8Array; mime?: string }): Promise<AssetMeta> {
  assertCan(ctx, "assets.write");
  const path = normalizeRelPath((input.path ?? "").trim().replace(/^\/+/, ""));
  if (!path || !isAssetPath(path)) throw new OpsError("validation", `Invalid asset path "${input.path}": use static/… or a folder of the docs (e.g. static/img/logo.png, docs/guides/img/a.png).`);
  if (!(input.bytes instanceof Uint8Array)) throw new OpsError("validation", "bytes must be a Uint8Array.");
  if (input.bytes.length > MAX_ASSET_BYTES) throw new OpsError("validation", `Asset too large (${input.bytes.length} bytes, max ${MAX_ASSET_BYTES}).`);
  const files = fileStoreOf(ctx.store);
  const id = assetIdForPath(path);
  const existing = ctx.store.get("assets", id) as unknown as AssetMeta | undefined;
  const now = ctx.now();
  const meta: AssetMeta = { id, path, mime: input.mime ?? mimeForPath(path), size: input.bytes.length, sha256: sha256Hex(input.bytes), createdAt: existing?.createdAt ?? now, updatedAt: now };
  if (existing && existing.sha256 === meta.sha256) return existing;
  await files.put(id, input.bytes, { name: path, mime: meta.mime });
  await ctx.store.write([{ op: "set", collection: "assets", doc: meta as unknown as StoredDoc }], { message: `${existing ? "Replace" : "Upload"} ${path}` });
  return meta;
}

export async function getAssetBytes(ctx: OpsContext, ref: string): Promise<Uint8Array> {
  assertCan(ctx, "docs.read");
  const asset = findAsset(ctx, ref);
  const bytes = await fileStoreOf(ctx.store).get(asset.id);
  if (!bytes) throw new OpsError("notFound", `The bytes of ${asset.path} are missing.`);
  return bytes;
}

/** Project paths of the assets a Markdown body references (relative to `filePath`, or site-absolute → static/). */
export function referencedAssetPaths(body: string, filePath: string, baseUrl: string): { path: string; line: number }[] {
  const out: { path: string; line: number }[] = [];
  const base = normalizeBaseUrl(baseUrl);
  for (const link of extractLinks(body)) {
    if (isExternalHref(link.href)) continue;
    let p = splitHref(link.href).path;
    if (!p || /\.mdx?$/i.test(p) || !/\.[a-z0-9]{1,8}$/i.test(p) || /\.html?$/i.test(p)) continue;
    try {
      p = decodeURI(p);
    } catch {
      // keep
    }
    let resolved: string | null;
    if (p.startsWith("/")) resolved = normalizeRelPath(`static/${stripBaseUrl(p, base) ?? p}`);
    else {
      const { dir } = splitDocPath(filePath);
      resolved = normalizeRelPath(dir ? `${dir}/${p}` : p);
    }
    if (resolved) out.push({ path: resolved, line: link.line });
  }
  return out;
}

export function assetUsage(ctx: OpsContext, ref: string): { storeId: string; title: string }[] {
  assertCan(ctx, "docs.read");
  const asset = findAsset(ctx, ref);
  const site = siteOf(ctx.store);
  const def = site.i18n.defaultLocale;
  const out: { storeId: string; title: string }[] = [];
  const check = (id: string, title: string, body: string, filePath: string) => {
    if (referencedAssetPaths(body ?? "", filePath, site.baseUrl).some((r) => r.path === asset.path)) out.push({ storeId: id, title });
  };
  for (const d of docsOf(ctx.store)) check(d.id, String(d.frontMatter?.title ?? d.path), d.body, docFilePath(d, def));
  for (const p of blogOf(ctx.store)) check(p.id, String(p.frontMatter?.title ?? p.path), p.body, `${blogFolder(p.locale, def)}/${p.path}`);
  for (const p of pagesOf(ctx.store)) check(p.id, String(p.frontMatter?.title ?? p.path), p.body, `${pagesFolder(p.locale, def)}/${p.path}`);
  // Config references (logo, favicon, social card).
  const cfg = JSON.stringify(site);
  const sitePath = asset.path.startsWith("static/") ? asset.path.slice("static/".length) : null;
  if (sitePath && (cfg.includes(`"${sitePath}"`) || cfg.includes(`"/${sitePath}"`))) out.push({ storeId: "config:site", title: "Site settings" });
  return out;
}

export async function deleteAsset(ctx: OpsContext, ref: string, opts: { force?: boolean } = {}): Promise<void> {
  assertCan(ctx, "assets.write");
  const asset = findAsset(ctx, ref);
  if (!opts.force) {
    const used = assetUsage(ctx, asset.id);
    if (used.length) throw new OpsError("conflict", `${asset.path} is used by ${used.length} page(s): ${used.slice(0, 5).map((u) => u.title).join(", ")}. Pass force to delete anyway.`, { usage: used });
  }
  await ctx.store.write([{ op: "delete", collection: "assets", id: asset.id }], { message: `Delete ${asset.path}` });
  // docs-fs deletes the file in the same batch as the metadata; other backends drop the blob here.
  if (ctx.store.kind !== "docs-fs") await fileStoreOf(ctx.store).delete(asset.id);
}
