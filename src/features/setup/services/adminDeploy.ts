// Hosting the admin itself (mirror of AgentCRM / cms-ia adminDeploy). A
// browser can't list the folder it was served from, so the build writes
// admin-files.json (scripts/write-admin-manifest.mjs); the running admin
// fetches each listed file and copies it — plus a config.js describing
// the data backend (never a secret) — into /admin/ of the hosting target,
// or packs them as a ZIP.

import { buildConfigJsSource, type RuntimeConfig } from "../../../lib/runtimeConfig";
import { bytesToBase64 } from "../../../shared/git/encoding";
import { uploadFile, withStorageBatch } from "../../../shared/siteFiles";
import { setStorageConfigSource, type StorageConfig } from "../../../shared/storage/registry";

export const DEFAULT_ADMIN_FOLDER = "admin";
export const ADMIN_MANIFEST = "admin-files.json";

export interface AdminManifest {
  version: string;
  files: string[];
}

export function cleanFolder(folder: string): string {
  return folder.trim().replace(/^\/+|\/+$/g, "");
}

export function adminUrlOn(settings: Record<string, unknown>, folder: string): string | null {
  const siteUrl = typeof settings.siteUrl === "string" ? settings.siteUrl.trim().replace(/\/+$/, "") : "";
  if (!siteUrl) return null;
  const dir = cleanFolder(folder);
  return dir ? `${siteUrl}/${dir}/` : `${siteUrl}/`;
}

export async function readAdminManifest(): Promise<AdminManifest | null> {
  try {
    const res = await fetch(new URL(ADMIN_MANIFEST, document.baseURI).href, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as AdminManifest;
    return Array.isArray(data.files) ? data : null;
  } catch {
    return null;
  }
}

async function fetchAdminFile(file: string, bust: string): Promise<Uint8Array> {
  const url = new URL(file, document.baseURI);
  url.searchParams.set("v", bust);
  const res = await fetch(url.href, { cache: "no-store" });
  if (!res.ok) throw new Error(`Could not read admin file ${file} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

async function loadManifest(): Promise<AdminManifest> {
  const manifest = await readAdminManifest();
  if (!manifest) throw new Error("admin-files.json not found — deploy from a built admin (npm run build / preview), not npm run dev.");
  return manifest;
}

// Copies every admin file + config.js into `folder` of `target` as one
// batch (one commit on git targets); index.html goes last.
export async function deployAdmin(target: StorageConfig, folder: string, runtime: RuntimeConfig, onProgress?: (done: number, total: number) => void): Promise<{ files: number; url: string | null }> {
  const bust = String(Date.now());
  const manifest = await loadManifest();
  const dir = cleanFolder(folder);
  const at = (p: string) => (dir ? `${dir}/${p}` : p);
  setStorageConfigSource(async () => target);
  await withStorageBatch(async () => {
    let done = 0;
    const ordered = [...manifest.files.filter((f) => f !== "index.html"), "index.html"];
    for (const file of ordered) {
      const bytes = await fetchAdminFile(file, bust);
      await uploadFile({ path: at(file), content: bytesToBase64(bytes), encoding: "base64" });
      onProgress?.(++done, ordered.length);
    }
    await uploadFile({ path: at(ADMIN_MANIFEST), content: JSON.stringify(manifest, null, 2) + "\n" });
    await uploadFile({ path: at("config.js"), content: buildConfigJsSource(runtime) });
  });
  return { files: manifest.files.length, url: adminUrlOn(target.settings, folder) };
}

export async function uploadConfigJs(target: StorageConfig, folder: string, runtime: RuntimeConfig): Promise<void> {
  const dir = cleanFolder(folder);
  setStorageConfigSource(async () => target);
  await withStorageBatch(() => uploadFile({ path: dir ? `${dir}/config.js` : "config.js", content: buildConfigJsSource(runtime) }));
}

export async function buildAdminZip(runtime: RuntimeConfig): Promise<Blob> {
  const bust = String(Date.now());
  const manifest = await loadManifest();
  const zip = new (await import("jszip")).default(); // loaded on demand
  for (const file of manifest.files) zip.file(file, await fetchAdminFile(file, bust));
  zip.file(ADMIN_MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  zip.file("config.js", buildConfigJsSource(runtime));
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

export function configJsBlob(runtime: RuntimeConfig): Blob {
  return new Blob([buildConfigJsSource(runtime)], { type: "text/javascript" });
}
