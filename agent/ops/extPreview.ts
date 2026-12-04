import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import type { StoredDoc } from "../../src/data/types";
import type { ExtensionPackage } from "../../src/extensions/types";
import type { OpsContext } from "../../src/ops/context";
import type { DataStore } from "../../src/data/types";
import { nodeImportBundle } from "./extensions";

// `agentdoc ext preview` (and the sandbox of `ext check`): renders the
// starter demo site with one or more extensions to a folder — the exact
// files `agentdoc build` would produce — without any site or account, and
// optionally screenshots it with a local Chrome (agent/ops/extScreenshot.ts,
// from AgentCMS). Themes are selected, components get a demo page, modules
// run their publish hooks.

export interface Sandbox {
  store: DataStore;
  ctx: OpsContext;
}

/** A memory project seeded with the starter site, the packages installed and enabled (a theme is selected). */
export async function setupSandbox(packages: ExtensionPackage[], opts: { title?: string } = {}): Promise<Sandbox> {
  const [{ createMemoryStore }, { createOpsContext }, { createPluginRegistry }, { seedProject }, { updateSiteConfig }] = await Promise.all([
    import("../../src/data/memory"),
    import("../../src/ops/context"),
    import("../../src/core/pluginRegistry"),
    import("../../src/ops/seed"),
    import("../../src/ops/site"),
  ]);
  const store = createMemoryStore();
  await store.ready();
  const ctx = createOpsContext(store, null, { plugins: createPluginRegistry(() => undefined) });
  await seedProject(ctx, { template: "starter", title: opts.title ?? "Extension preview" });
  const now = Date.now();
  for (const pkg of packages) {
    await store.write([{ op: "set", collection: "extensions", doc: { id: pkg.manifest.id, kind: pkg.manifest.kind, manifest: pkg.manifest, enabled: true, files: pkg.files, installedAt: now, updatedAt: now } as unknown as StoredDoc }]);
  }
  const theme = packages.find((p) => p.manifest.kind === "theme");
  if (theme) await updateSiteConfig(ctx, { theme: { id: theme.manifest.id } });
  return { store, ctx };
}

/** Adds docs/extension-demo.mdx using every top-level component (self-closing, no attributes). */
export async function addComponentDemo(ctx: OpsContext, names: string[]): Promise<string | null> {
  const { getMdxComponent } = await import("../../src/publish/components/registry");
  const top = names.filter((n) => !getMdxComponent(n)?.childOf?.length);
  if (!top.length) return null;
  const { createDoc } = await import("../../src/ops/docs");
  const body = ["This page uses every component of the extension with no attributes — check how each one handles defaults.", "", ...top.flatMap((n) => [`## ${n}`, "", `<${n} />`, ""])].join("\n");
  const doc = await createDoc(ctx, { path: "extension-demo.mdx", title: "Extension demo", body });
  return doc.permalink;
}

export interface PreviewResult {
  out: string;
  files: number;
  pages: string[];
  loaded: string[];
  failed: { id: string; error: string }[];
  warnings: string[];
  demoPage: string | null;
  screenshots?: { browser: string | null; shots: { page: string; viewport: string; file: string }[]; errors: string[] };
}

export async function previewExtensions(packages: ExtensionPackage[], opts: { out: string; clean?: boolean; screenshots?: boolean; colorScheme?: string; pages?: string[] }): Promise<PreviewResult> {
  const out = resolve(opts.out);
  const sandbox = await setupSandbox(packages);
  const importBundle = await nodeImportBundle();
  const [loader, registry, publish, { writeProjectFiles }] = await Promise.all([import("../../src/extensions/loader"), import("../../src/extensions/registry"), import("../../src/ops/publish"), import("./projectFiles")]);
  const sync = await loader.syncExtensions(sandbox.store, { importBundle, onError: () => undefined });
  try {
    const components = packages.flatMap((p) => registry.getLoadedExtension(p.manifest.id)?.registered?.components ?? []);
    const demoPage = await addComponentDemo(sandbox.ctx, components);
    const site = await publish.buildSite(sandbox.ctx);
    if (opts.clean !== false) rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    writeProjectFiles(out, site.files);
    const pages = site.routes.filter((r) => r.kind !== "redirect").map((r) => r.path);
    const result: PreviewResult = { out, files: site.files.size, pages, loaded: sync.loaded, failed: sync.failed, warnings: site.warnings, demoPage };
    if (opts.screenshots) {
      const { setScreenshotColorScheme, screenshotPages } = await import("./extScreenshot");
      if (opts.colorScheme) setScreenshotColorScheme(opts.colorScheme);
      const { startPreviewServer } = await import("./preview");
      const server = await startPreviewServer(() => ({ files: site.files, baseUrl: "/", buildId: "static" }), "127.0.0.1", 0);
      try {
        const address = server.address();
        const port = typeof address === "object" && address ? address.port : 0;
        const wanted = opts.pages?.length ? opts.pages : [pages.find((p) => /\/docs\/?$|\/docs\/intro/.test(p)) ?? pages[0], ...(demoPage ? [demoPage] : [])].filter(Boolean);
        const shots: Record<string, string> = {};
        for (const p of wanted) shots[p.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-") || "home"] = p.replace(/^\/+/, "");
        result.screenshots = await screenshotPages(`http://127.0.0.1:${port}`, shots, resolve(out, ".screenshots"));
      } finally {
        server.close();
      }
    }
    return result;
  } finally {
    for (const p of packages) registry.deactivateExtension(p.manifest.id);
  }
}
