// Site assets contributed by loaded component / module extensions (CSS and
// vanilla client JS published with the site) and the host hooks the build
// needs. Dependency-free on purpose: src/ops/publish.ts reaches it through
// src/extensions/publish.ts without importing the extension registry (which
// imports the AI tool catalog → ops → publish: a cycle).

export interface SiteAssetContribution {
  id: string;
  css?: string;
  js?: string;
}

const contributions = new Map<string, SiteAssetContribution>();

export function setSiteAssets(id: string, assets: Omit<SiteAssetContribution, "id">): () => void {
  const entry: SiteAssetContribution = { id, ...(assets.css?.trim() ? { css: assets.css } : {}), ...(assets.js?.trim() ? { js: assets.js } : {}) };
  if (!entry.css && !entry.js) return () => undefined;
  contributions.set(id, entry);
  return () => {
    if (contributions.get(id) === entry) contributions.delete(id);
  };
}

/** Contributions in id order (deterministic output). */
export function listSiteAssets(): SiteAssetContribution[] {
  return [...contributions.values()].sort((a, b) => a.id.localeCompare(b.id));
}

// ─── Extension sync before a build ───────────────────────────────────────
// The front door (admin boot, CLI) installs how enabled extensions get
// loaded for a store; every build calls it first, so the admin and the CLI
// render the same site. Without a loader (tests, plain library use) builds
// use whatever is registered.

export type ExtensionSync = (store: unknown) => Promise<void>;
let sync: ExtensionSync | null = null;

export function setExtensionSync(fn: ExtensionSync | null): void {
  sync = fn;
}

export async function syncExtensionsForBuild(store: unknown): Promise<void> {
  if (sync) await sync(store);
}
