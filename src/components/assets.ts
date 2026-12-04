// Asset helpers shared by the editor and the assets page.
import { useEffect, useState } from "react";
import type { AssetMeta } from "../core/types";
import type { OpsContext } from "../ops/context";
import { getAssetBytes, listAssets } from "../ops/assets";

export function isImage(mime: string | undefined, path = ""): boolean {
  return (mime ?? "").startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(path);
}

// Markdown reference to an asset from a project file: `static/**` is
// served at the site root ("/img/x.png"); other assets are linked
// relatively to the file ("./img/x.png").
export function assetHref(asset: Pick<AssetMeta, "path">, fromFile?: string): string {
  if (asset.path.startsWith("static/")) return `/${asset.path.slice("static/".length)}`;
  if (!fromFile) return `/${asset.path}`;
  const from = fromFile.split("/").slice(0, -1);
  const to = asset.path.split("/");
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const up = from.length - i;
  const rel = [...Array(up).fill(".."), ...to.slice(i)].join("/");
  return up === 0 ? `./${rel}` : rel;
}

const urlCache = new Map<string, Promise<string>>();

// Object URL of an asset's bytes (cached per asset id + sha).
export function assetObjectUrl(ctx: OpsContext, asset: AssetMeta): Promise<string> {
  const key = `${asset.id}:${asset.sha256}`;
  let p = urlCache.get(key);
  if (!p) {
    p = getAssetBytes(ctx, asset.id).then((bytes) => URL.createObjectURL(new Blob([bytes as BlobPart], { type: asset.mime || "application/octet-stream" })));
    urlCache.set(key, p);
    p.catch(() => urlCache.delete(key));
  }
  return p;
}

export function useAssetUrl(ctx: OpsContext, asset: AssetMeta | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setUrl(null);
    if (asset && isImage(asset.mime, asset.path) && typeof URL.createObjectURL === "function") {
      assetObjectUrl(ctx, asset).then(
        (u) => alive && setUrl(u),
        () => undefined,
      );
    }
    return () => {
      alive = false;
    };
  }, [ctx, asset]);
  return url;
}

// Project path of the asset an image reference points to, from a project
// file: "/img/x.png" → static/img/x.png (or a baseUrl-less root path),
// "./img/x.png" / "img/x.png" / "../x.png" → relative to the file.
export function assetPathOfRef(ref: string, fromFile?: string): string | null {
  if (!ref || /^(https?:|data:|blob:|mailto:|#)/i.test(ref)) return null;
  const clean = decodeURI(ref.split(/[?#]/)[0]);
  if (clean.startsWith("/")) return `static${clean}`;
  const parts = (fromFile ?? "").split("/").slice(0, -1);
  for (const seg of clean.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg && seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

// Displayable URL (object URL of the stored bytes) of an image reference
// written in a project file — the editor shows real images, not broken
// site-relative links. null when the asset is not in the project.
export function resolveImageRef(ctx: OpsContext, ref: string, fromFile?: string): Promise<string | null> {
  const path = assetPathOfRef(ref, fromFile);
  if (!path) return Promise.resolve(/^(https?:|data:|blob:)/i.test(ref) ? ref : null);
  let asset: AssetMeta | undefined;
  try {
    const all = listAssets(ctx);
    asset = all.find((a) => a.path === path) ?? (path.startsWith("static/") ? all.find((a) => a.path === path.slice("static/".length)) : undefined);
  } catch {
    return Promise.resolve(null);
  }
  return asset ? assetObjectUrl(ctx, asset).catch(() => null) : Promise.resolve(null);
}
