// Asset helpers shared by the docs-fs layout and the asset ops. Pure.

import { sha256Hex } from "./sha256";

/** Deterministic, path-safe FileStore id of an asset project path ([A-Za-z0-9_-], ≤ 80 chars). */
export function assetIdForPath(path: string): string {
  const readable = path
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-50);
  return `${readable ? readable + "_" : ""}${sha256Hex(path).slice(0, 16)}`;
}

const MIME: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  bmp: "image/bmp",
  pdf: "application/pdf",
  zip: "application/zip",
  json: "application/json",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  css: "text/css",
  js: "text/javascript",
  html: "text/html",
  xml: "application/xml",
  yml: "text/yaml",
  yaml: "text/yaml",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};

export function mimeForPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return MIME[ext] ?? "application/octet-stream";
}

export function isImagePath(path: string): boolean {
  return /\.(svg|png|jpe?g|gif|webp|avif|ico|bmp)$/i.test(path);
}
