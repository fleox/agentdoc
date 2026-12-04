import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync, type Dirent } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { BatchOp, ListItem, StorageConnector } from "../../src/shared/storage/types";

// A folder of this computer as a storage connector (Node only). The
// browser's "local-folder" connector works on a File System Access
// handle; the CLI reads and writes the same folder through node:fs.
//
// Listing is scoped: `listPrefix` walks only the prefix folder, and every
// walk skips dependency / VCS / build-output folders (node_modules, .git,
// build, …), so opening a project inside a real repository stays cheap.
// `revision()` is a fingerprint of (path, size, mtime) of the files the
// walk sees: the docs-fs backend polls it (no file is read).

/** Folder names skipped at any depth. */
export const IGNORED_DIRS = new Set(["node_modules", ".git", ".hg", ".svn", ".docusaurus", ".cache", ".vite", ".turbo", ".next", "__pycache__"]);
/** Folder names skipped at the root only (build outputs). */
export const IGNORED_ROOT_DIRS = new Set(["build", "dist", "coverage", ".agentdoc-build"]);

export interface FsConnectorSettings {
  path?: unknown;
  id?: string;
  /** Walk every folder (no ignore list) — a hosting folder, where everything is ours. */
  listAll?: boolean;
}

export function createFsConnector(settings: FsConnectorSettings): StorageConnector & { revision(): Promise<string> } {
  const raw = typeof settings.path === "string" ? settings.path.trim() : "";
  if (!raw) throw new Error("local-folder: settings.path (absolute folder) is required.");
  const root = resolve(raw);
  const abs = (p: string) => {
    const file = resolve(root, p.replace(/^\/+/, ""));
    if (file !== root && !file.startsWith(root + sep)) throw new Error(`Path escapes the folder: ${p}`);
    return file;
  };
  const rel = (file: string) => relative(root, file).split(sep).join("/");
  const skip = (dir: string, name: string) => !settings.listAll && (IGNORED_DIRS.has(name) || (dir === root && IGNORED_ROOT_DIRS.has(name)));

  // Files under `dir` with their stats (only when asked: list() / revision()).
  // `want(relDir)` prunes folders that can't hold a wanted file.
  function walk(dir: string, out: Array<{ file: string; size: number; mtime: number }>, withStats: boolean, want: (relDir: string) => boolean = () => true): void {
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (!skip(dir, e.name) && want(rel(p))) walk(p, out, withStats, want);
      } else if (e.isFile() || e.isSymbolicLink()) {
        if (!withStats) {
          out.push({ file: p, size: 0, mtime: 0 });
          continue;
        }
        try {
          const s = statSync(p);
          if (s.isFile()) out.push({ file: p, size: s.size, mtime: s.mtimeMs });
        } catch {
          /* vanished between readdir and stat */
        }
      }
    }
  }
  const walkFrom = (start: string, withStats: boolean, want?: (relDir: string) => boolean) => {
    const out: Array<{ file: string; size: number; mtime: number }> = [];
    walk(start, out, withStats, want);
    return out;
  };

  // Walk only the deepest folder the prefix names ("docs/" → docs/, "docs/gu" → docs/),
  // and only the sub-folders that can match ("sidebars.json" reads the root alone).
  async function scoped(prefix: string, withStats: boolean): Promise<ListItem[]> {
    const p = prefix.replace(/^\/+/, "");
    const slash = p.lastIndexOf("/");
    const start = slash >= 0 ? abs(p.slice(0, slash)) : root;
    return walkFrom(start, withStats, (d) => `${d}/`.startsWith(p) || p.startsWith(`${d}/`))
      .map((f) => ({ path: rel(f.file), type: "file" as const, ...(withStats ? { size: f.size } : {}) }))
      .filter((f) => f.path.startsWith(p))
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  const connector: StorageConnector & { revision(): Promise<string> } = {
    id: settings.id ?? "local-folder",
    model: "files",
    capabilities: { list: true, rename: false, renameFolder: false, folders: true, deletePrefix: true },
    async put(input) {
      const file = abs(input.path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, input.encoding === "base64" ? Buffer.from(input.content, "base64") : input.content);
    },
    async get(path) {
      return readFileSync(abs(path), "utf8");
    },
    async getBytes(path) {
      const file = abs(path);
      return existsSync(file) ? new Uint8Array(readFileSync(file)) : null;
    },
    async delete(path) {
      const file = abs(path);
      if (existsSync(file)) unlinkSync(file);
      // Like git: a folder left empty by a delete / move disappears.
      for (let dir = dirname(file); dir !== root && dir.startsWith(root + sep); dir = dirname(dir)) {
        try {
          if (readdirSync(dir).length) break;
          rmdirSync(dir);
        } catch {
          break;
        }
      }
    },
    async deletePrefix(path) {
      rmSync(abs(path), { recursive: true, force: true });
    },
    async list(page, perPage) {
      const all: ListItem[] = walkFrom(root, true)
        .map((f) => ({ path: rel(f.file), type: "file" as const, size: f.size }))
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
      return { items: all.slice((page - 1) * perPage, page * perPage), page, per_page: perPage, total: all.length };
    },
    async listPrefix(prefix) {
      return (await scoped(prefix, false)).map((i) => i.path);
    },
    async listPrefixItems(prefix) {
      return scoped(prefix, true);
    },
    async revision() {
      const h = createHash("sha1");
      const files = walkFrom(root, true).sort((a, b) => (a.file < b.file ? -1 : 1));
      for (const f of files) h.update(`${rel(f.file)}\0${f.size}\0${Math.round(f.mtime)}\n`);
      return `${files.length}:${h.digest("hex")}`;
    },
    async publicUrl(path) {
      return pathToFileURL(abs(path)).href;
    },
    async commitBatch(ops: BatchOp[]) {
      for (const op of ops) {
        if (op.type === "put") await connector.put(op);
        else if (op.type === "delete") await connector.delete(op.path);
        else await connector.deletePrefix!(op.path);
      }
    },
  };
  return connector;
}
