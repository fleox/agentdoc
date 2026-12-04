// Live preview: builds ONE route with the real publisher (buildSite with
// `only`), against a scratch in-memory copy of the dataset holding the
// unsaved draft — the real store is never written. The page's CSS / JS /
// images are inlined so it renders inside an iframe srcdoc.

import { CURRENT_VERSION } from "../../core/types";
import { createMemoryStore } from "../../data/memory";
import { COLLECTIONS, type CollectionName, type StoredDoc } from "../../data/types";
import { createOpsContext, type OpsContext } from "../../ops/context";
import { buildSite } from "../../ops/publish";
import { getProject } from "../../ops/project";
import { bytesToBase64 } from "../../shared/git/encoding";
import { mimeOf } from "./mime";
import { getAssetBytes, listAssets } from "../../ops/assets";
import type { AssetMeta } from "../../core/types";

export interface DraftPatch {
  collection: CollectionName;
  doc: StoredDoc;
}

async function draftContext(ctx: OpsContext, patch?: DraftPatch): Promise<OpsContext> {
  if (!patch) return ctx;
  const initial = Object.fromEntries(COLLECTIONS.map((c) => [c, ctx.store.list(c)])) as Record<CollectionName, StoredDoc[]>;
  initial[patch.collection] = [...initial[patch.collection].filter((d) => d.id !== patch.doc.id), patch.doc];
  const copy = createMemoryStore({ initial, identity: null });
  await copy.ready();
  return createOpsContext(copy, ctx.user, { now: ctx.now });
}

// Site path of a store document (doc, blog post, page) in the project model.
export function routeOf(ctx: OpsContext, storeId: string, scope: { version?: string; locale?: string }): string | null {
  const project = getProject(ctx, { version: scope.version ?? CURRENT_VERSION, locale: scope.locale });
  return project.routes.find((r) => r.ref === storeId)?.path ?? project.docsByStoreId.get(storeId)?.permalink ?? null;
}

function stripBase(path: string, baseUrl: string): string {
  let p = path.split(/[?#]/)[0];
  if (baseUrl && baseUrl !== "/" && p.startsWith(baseUrl)) p = p.slice(baseUrl.length);
  return p.replace(/^(\.\.\/|\.\/)+/, "").replace(/^\/+/, "");
}

export function htmlFileFor(files: Map<string, string | Uint8Array>, route: string, baseUrl: string): string | null {
  const rel = stripBase(route, baseUrl).replace(/\/+$/, "");
  const withBase = route.replace(/^\/+/, "").replace(/\/+$/, "");
  const candidates = [rel ? `${rel}/index.html` : "index.html", `${rel}.html`, withBase ? `${withBase}/index.html` : "index.html", `${withBase}.html`];
  for (const c of candidates) if (files.has(c)) return c;
  return null;
}

function findFile(files: Map<string, string | Uint8Array>, ref: string, baseUrl: string): string | null {
  if (/^(https?:|data:|blob:|#|mailto:)/.test(ref)) return null;
  const rel = stripBase(ref, baseUrl);
  if (files.has(rel)) return rel;
  for (const key of files.keys()) if (rel && key.endsWith(`/${rel}`)) return key;
  return null;
}

const text = (v: string | Uint8Array) => (typeof v === "string" ? v : new TextDecoder().decode(v));

export function inlineAssets(html: string, files: Map<string, string | Uint8Array>, baseUrl: string): string {
  let out = html.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, (tag) => {
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
    const key = href ? findFile(files, href, baseUrl) : null;
    return key ? `<style data-href="${key}">${text(files.get(key)!)}</style>` : tag;
  });
  // Inline scripts ignore `defer`: deferred ones move to the end of <body>
  // so they still run once the document is parsed.
  const deferred: string[] = [];
  out = out.replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, a: string, src: string, b: string) => {
    const key = findFile(files, src, baseUrl);
    if (!key) return tag;
    const attrs = `${a}${b}`;
    const inline = `<script${attrs.replace(/\s+(defer|async)\b(=["'][^"']*["'])?/gi, "").trimEnd()}>${text(files.get(key)!).replace(/<\/script/gi, "<\\/script")}</script>`;
    if (!/\b(defer|type=["']?module)/i.test(attrs)) return inline;
    deferred.push(inline);
    return "";
  });
  if (deferred.length) out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, () => `${deferred.join("")}</body>`) : out + deferred.join("");
  out = out.replace(/\b(src)=["']([^"']+)["']/gi, (attr, name: string, src: string) => {
    const key = findFile(files, src, baseUrl);
    if (!key) return attr;
    const v = files.get(key)!;
    const bytes = typeof v === "string" ? new TextEncoder().encode(v) : v;
    if (bytes.length > 4_000_000) return attr;
    return `${name}="data:${mimeOf(key)};base64,${bytesToBase64(bytes)}"`;
  });
  // Links must not navigate the preview frame away.
  return out.replace(/<head>/i, '<head><base target="_blank">');
}

// Project asset served at a site path: `static/<p>`, or (copied doc-adjacent
// assets) the only asset whose path ends with it.
export function assetForSitePath(assets: AssetMeta[], sitePath: string): AssetMeta | undefined {
  if (!sitePath) return undefined;
  const exact = assets.find((a) => a.path === `static/${sitePath}` || a.path === sitePath);
  if (exact) return exact;
  const tail = assets.filter((a) => a.path.endsWith(`/${sitePath}`));
  return tail.length === 1 ? tail[0] : undefined;
}

// A one-route build does not copy static files: inline the images the page
// references straight from the project's stored assets.
export async function inlineStoreImages(html: string, ctx: OpsContext, baseUrl: string): Promise<string> {
  let assets: AssetMeta[];
  try {
    assets = listAssets(ctx);
  } catch {
    return html;
  }
  if (!assets.length) return html;
  const refs = new Set<string>();
  html.replace(/\b(?:src|href)=["']([^"']+)["']/gi, (_m, ref: string) => {
    if (!/^(https?:|data:|blob:|#|mailto:)/i.test(ref) && /\.(png|jpe?g|gif|webp|svg|avif|ico)([?#].*)?$/i.test(ref)) refs.add(ref);
    return "";
  });
  const urls = new Map<string, string>();
  for (const ref of refs) {
    const asset = assetForSitePath(assets, stripBase(ref, baseUrl));
    if (!asset || (asset.size ?? 0) > 4_000_000) continue;
    try {
      const bytes = await getAssetBytes(ctx, asset.id);
      urls.set(ref, `data:${asset.mime || mimeOf(asset.path)};base64,${bytesToBase64(bytes)}`);
    } catch {
      // Missing bytes: leave the reference.
    }
  }
  if (!urls.size) return html;
  return html.replace(/\b(src|href)=(["'])([^"']+)\2/gi, (attr, name: string, q: string, ref: string) => (urls.has(ref) ? `${name}=${q}${urls.get(ref)}${q}` : attr));
}

// The preview iframe is sandboxed without same-origin: localStorage throws
// and the theme's color-mode script would bail out. Give it an in-memory
// storage seeded with the color mode to show.
export function withColorMode(html: string, mode: "light" | "dark"): string {
  const shim = `<script>(function(){var m={theme:${JSON.stringify(mode)}};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}};try{window.localStorage.getItem("x")}catch(e){try{Object.defineProperty(window,"localStorage",{value:s,configurable:true})}catch(e2){}}})();</script>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => h + shim) : shim + html;
}

export async function buildPreviewHtml(ctx: OpsContext, opts: { storeId: string; version?: string; locale?: string; patch?: DraftPatch; baseUrl: string; colorMode?: "light" | "dark" }): Promise<string> {
  const draft = await draftContext(ctx, opts.patch);
  const route = routeOf(draft, opts.storeId, opts);
  if (!route) throw new Error("No route for this page (draft or unlisted pages may be excluded from the build).");
  const build = await buildSite(draft, { only: [route], versions: opts.version ? [opts.version] : undefined, locales: opts.locale ? [opts.locale] : undefined });
  const file = htmlFileFor(build.files, route, opts.baseUrl) ?? [...build.files.keys()].find((k) => k.endsWith(".html") && k !== "404.html") ?? null;
  if (!file) throw new Error(`The build produced no HTML for ${route}.`);
  const html = await inlineStoreImages(inlineAssets(text(build.files.get(file)!), build.files, opts.baseUrl), ctx, opts.baseUrl);
  return opts.colorMode ? withColorMode(html, opts.colorMode) : html;
}
