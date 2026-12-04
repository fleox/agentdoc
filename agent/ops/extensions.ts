import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { DataStore } from "../../src/data/types";
import type { SyncReport } from "../../src/extensions/loader";
import { setExtensionSync } from "../../src/extensions/assets";
import { distRoot, ownPackageRoot, packageRoot } from "../paths";

// Extensions in the CLI / MCP process (adapted from AgentCRM
// agent/ops/extensions.ts): the enabled themes, components and modules of a
// project are loaded in this Node process exactly like the admin loads them
// (src/extensions/loader.ts) with the Node importer
// (src/extensions/nodeImport.ts) — so `agentdoc build` / `publish` / `serve`
// render the same site as the admin.
//
// installCliExtensionSync() (called when the command registry loads) plugs
// the loader into every build (src/extensions/assets.ts → setExtensionSync).
// Nothing is imported when the project has no enabled extension (the
// runtime pulls React & co.). AGENTDOC_SAFE=1 skips them all.

// Folder of the runtime stubs (react.js, agentdoc-runtime.js…):
// $AGENTDOC_RUNTIME_DIR, the admin build shipped with the CLI
// (dist/admin/runtime), else the sources (public/runtime, repo checkouts).
export function runtimeDir(): string {
  const own = ownPackageRoot();
  const candidates = [...new Set([process.env.AGENTDOC_RUNTIME_DIR, join(distRoot(), "admin", "runtime"), join(packageRoot(), "public", "runtime"), join(own, "dist", "admin", "runtime"), join(own, "public", "runtime")].filter((p): p is string => !!p))];
  for (const dir of candidates) if (existsSync(join(dir, "agentdoc-runtime.js"))) return resolve(dir);
  throw new Error(`Runtime stubs not found (looked in ${candidates.join(", ")}). Set AGENTDOC_RUNTIME_DIR to an admin build's runtime/ folder.`);
}

export function safeModeFromEnv(): boolean {
  const v = process.env.AGENTDOC_SAFE?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

let tmpBase: string | null = null;

function tmpFolder(): string {
  if (!tmpBase) tmpBase = mkdtempSync(join(tmpdir(), "agentdoc-cli-ext-"));
  return tmpBase;
}

// The Node importBundle of this process (the runtime is installed first).
export async function nodeImportBundle() {
  await import("../../src/extensions/runtime");
  const { createNodeImportBundle } = await import("../../src/extensions/nodeImport");
  return createNodeImportBundle({ runtimeDir: runtimeDir(), tmpDir: tmpFolder() });
}

export function hasEnabledExtensions(store: DataStore): boolean {
  return store.list("extensions").some((d) => (d as { enabled?: unknown }).enabled === true);
}

const loadedStores = new WeakSet<object>();

// Loads (syncs) the enabled extensions of a store. Never throws: failures
// are in the report.
export async function syncStoreExtensions(store: DataStore, opts: { force?: boolean } = {}): Promise<SyncReport | null> {
  if (safeModeFromEnv()) return null;
  if (!opts.force && !loadedStores.has(store) && !hasEnabledExtensions(store)) return null;
  try {
    const importBundle = await nodeImportBundle();
    const { syncExtensions } = await import("../../src/extensions/loader");
    loadedStores.add(store);
    return await syncExtensions(store, { importBundle, onError: () => undefined });
  } catch (err) {
    return { loaded: [], unloaded: [], failed: [{ id: "*", error: (err as Error).message }], skipped: [] };
  }
}

// Notes for stderr about a sync report.
export function extensionNotes(report: SyncReport | null): string[] {
  if (!report) return [];
  return report.failed.map((f) => (f.id === "*" ? `extensions could not be loaded: ${f.error}` : `extension ${f.id} failed to load: ${f.error} (\`agentdoc ext disable ${f.id}\`, or AGENTDOC_SAFE=1 to skip extensions)`));
}

let installed = false;

// Every build of this process loads the project's enabled extensions first
// (failures are printed on stderr once per extension and error).
export function installCliExtensionSync(): void {
  if (installed) return;
  installed = true;
  const printed = new Set<string>();
  setExtensionSync(async (store) => {
    const report = await syncStoreExtensions(store as DataStore);
    for (const note of extensionNotes(report)) {
      if (printed.has(note)) continue;
      printed.add(note);
      process.stderr.write(`note: ${note}\n`);
    }
  });
}
