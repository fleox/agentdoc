import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import type { ProjectFiles } from "../../src/ops/contract";

// Reads a project folder (a Docusaurus site to import) into ProjectFiles
// and writes ProjectFiles back to a folder (export, build output).

// Never part of a docs project.
export const SKIPPED_DIRS = new Set(["node_modules", ".git", ".docusaurus", "build", ".cache-loader", ".turbo", ".next", ".vercel", ".netlify", "dist"]);

const TEXT_EXT = /\.(md|mdx|markdown|json|ya?ml|js|cjs|mjs|jsx|ts|tsx|css|scss|txt|html?|svg|xml|toml|csv)$/i;

export function isTextPath(path: string): boolean {
  return TEXT_EXT.test(path);
}

export function readProjectFiles(dir: string, opts: { maxBytes?: number } = {}): { files: ProjectFiles; skipped: string[] } {
  const root = resolve(dir);
  const files: ProjectFiles = new Map();
  const skipped: string[] = [];
  const max = opts.maxBytes ?? 50 * 1024 * 1024;
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (name === ".DS_Store") continue;
      const abs = join(d, name);
      const st = statSync(abs);
      const rel = relative(root, abs).split(sep).join("/");
      if (st.isDirectory()) {
        if (SKIPPED_DIRS.has(name)) continue;
        walk(abs);
      } else if (st.size > max) skipped.push(rel);
      else files.set(rel, isTextPath(rel) ? readFileSync(abs, "utf8") : new Uint8Array(readFileSync(abs)));
    }
  };
  walk(root);
  return { files, skipped };
}

export function isEmptyDir(dir: string): boolean {
  return !existsSync(dir) || readdirSync(dir).filter((n) => n !== ".DS_Store").length === 0;
}

// Writes every file under `dir`; returns the number written.
export function writeProjectFiles(dir: string, files: Map<string, string | Uint8Array>): number {
  const root = resolve(dir);
  let n = 0;
  for (const [path, content] of files) {
    const file = resolve(root, path.replace(/^\/+/, ""));
    if (file !== root && !file.startsWith(root + sep)) throw new Error(`Path escapes the folder: ${path}`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    n++;
  }
  return n;
}

// Newest modification time under a folder (preview rebuild polling).
export function treeSignature(dir: string): string {
  const root = resolve(dir);
  let latest = 0;
  let count = 0;
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      if (SKIPPED_DIRS.has(name) || name === ".DS_Store") continue;
      const abs = join(d, name);
      const st = statSync(abs);
      if (st.isDirectory()) walk(abs);
      else {
        count++;
        latest = Math.max(latest, st.mtimeMs);
      }
    }
  };
  if (existsSync(root)) walk(root);
  return `${count}:${latest}`;
}
