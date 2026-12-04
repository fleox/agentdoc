// Reading an existing Docusaurus project into `ProjectFiles` (path →
// text | bytes) for importDocusaurus(): from a folder picked in the
// browser (<input webkitdirectory> FileList or a File System Access
// handle) or from a storage connector (git repo, local folder, bucket).

import type { ProjectFiles } from "../ops/contract";
import type { StorageConnector } from "../shared/storage/types";

const SKIP_DIRS = new Set(["node_modules", ".git", "build", ".docusaurus", ".cache", "dist", ".github", ".vscode", ".idea"]);
const TEXT_EXT = /\.(md|mdx|markdown|json|ya?ml|js|cjs|mjs|ts|tsx|jsx|txt|css|scss|html?|svg|xml|toml)$/i;

export const DOCUSAURUS_CONFIG_FILES = ["docusaurus.config.ts", "docusaurus.config.js", "docusaurus.config.mjs", "docusaurus.config.cjs"];

export function isTextPath(path: string): boolean {
  return TEXT_EXT.test(path);
}

export function shouldSkip(path: string): boolean {
  return path.split("/").some((seg) => SKIP_DIRS.has(seg));
}

export function hasDocusaurusConfig(paths: Iterable<string>): boolean {
  for (const p of paths) if (DOCUSAURUS_CONFIG_FILES.includes(p)) return true;
  return false;
}

// FileList from <input type="file" webkitdirectory>: every path starts
// with the picked folder's name, stripped here.
export async function readFileList(list: FileList | File[]): Promise<ProjectFiles> {
  const files: ProjectFiles = new Map();
  for (const file of Array.from(list)) {
    const rel = ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name).split("/").slice(1).join("/") || file.name;
    if (!rel || shouldSkip(rel)) continue;
    files.set(rel, isTextPath(rel) ? await file.text() : new Uint8Array(await file.arrayBuffer()));
  }
  return files;
}

// A .zip of a Docusaurus project (works in every browser, no folder
// picker). A single top-level folder (zip of the project folder itself) is
// stripped; macOS metadata entries are ignored. JSZip loads on demand.
export async function readZip(data: Blob | ArrayBuffer | Uint8Array): Promise<ProjectFiles> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(data);
  const entries = Object.values(zip.files).filter((e) => !e.dir && !e.name.startsWith("__MACOSX/") && !/(^|\/)\.DS_Store$/.test(e.name));
  const tops = new Set(entries.map((e) => (e.name.includes("/") ? e.name.split("/")[0] : "")));
  const strip = tops.size === 1 && !tops.has("") && !entries.some((e) => DOCUSAURUS_CONFIG_FILES.includes(e.name)) ? `${[...tops][0]}/` : "";
  const files: ProjectFiles = new Map();
  for (const entry of entries) {
    const rel = entry.name.slice(strip.length);
    if (!rel || shouldSkip(rel)) continue;
    files.set(rel, isTextPath(rel) ? await entry.async("string") : await entry.async("uint8array"));
  }
  return files;
}

// File System Access directory handle (Chromium).
export async function readDirectoryHandle(handle: FileSystemDirectoryHandle, prefix = "", into: ProjectFiles = new Map()): Promise<ProjectFiles> {
  const entries = (handle as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries();
  for await (const [name, entry] of entries) {
    const path = prefix ? `${prefix}/${name}` : name;
    if (shouldSkip(path)) continue;
    if (entry.kind === "directory") await readDirectoryHandle(entry as FileSystemDirectoryHandle, path, into);
    else {
      const file = await (entry as FileSystemFileHandle).getFile();
      into.set(path, isTextPath(path) ? await file.text() : new Uint8Array(await file.arrayBuffer()));
    }
  }
  return into;
}

// Every file under `root` of a connector (that can list).
export async function listConnectorFiles(connector: StorageConnector, root = ""): Promise<string[]> {
  const prefix = root ? `${root.replace(/\/+$/, "")}/` : "";
  if (connector.listPrefix) return (await connector.listPrefix(prefix)).filter((p) => !shouldSkip(p.slice(prefix.length)));
  if (connector.list) {
    const out: string[] = [];
    for (let page = 1; page < 200; page++) {
      const res = await connector.list(page, 500);
      out.push(...res.items.filter((i) => i.type === "file" && i.path.startsWith(prefix)).map((i) => i.path));
      if (res.items.length < 500) break;
    }
    return out.filter((p) => !shouldSkip(p.slice(prefix.length)));
  }
  throw new Error(`The "${connector.id}" storage can't list files.`);
}

export async function readConnectorProject(connector: StorageConnector, root = "", onProgress?: (done: number, total: number) => void): Promise<ProjectFiles> {
  const prefix = root ? `${root.replace(/\/+$/, "")}/` : "";
  const paths = await listConnectorFiles(connector, root);
  const files: ProjectFiles = new Map();
  let done = 0;
  for (const full of paths) {
    const rel = full.slice(prefix.length);
    if (isTextPath(rel)) files.set(rel, await connector.get(full));
    else if (connector.getBytes) {
      const bytes = await connector.getBytes(full);
      if (bytes) files.set(rel, bytes);
    }
    onProgress?.(++done, paths.length);
  }
  return files;
}
