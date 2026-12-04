// End to end: the example extensions of external/ (paper theme,
// api-endpoint components, feedback module) are built with Vite (their own
// config, like `npm run build:examples`), packed to a ZIP, read back,
// installed in a memory project through src/ops/extensions.ts, loaded with
// the Node importBundle (the CLI path, through the build hook) — then the
// built site uses them, and the appearance changes the published CSS.

import "./runtime";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";
import JSZip from "jszip";
import { callTool, findTool } from "../ai/tools";
import { setAppearance } from "../ops/appearance";
import { createDoc } from "../ops/docs";
import { installExtension, listExtensions, selectTheme, setExtensionEnabled, uninstallExtension } from "../ops/extensions";
import { setModuleConfig } from "../ops/modules";
import { buildSite, renderPreview } from "../ops/publish";
import { setupTestDocs } from "../ops/testing";
import { getMdxComponent } from "../publish/components/registry";
import { setCodeThemes } from "../publish/highlight";
import { hasTheme } from "../themes";
import { setExtensionSync } from "./assets";
import { syncExtensions } from "./loader";
import { createNodeImportBundle } from "./nodeImport";
import { packExtension, readExtensionZip } from "./package";
import { deactivateAllExtensions, getLoadedExtension } from "./registry";
import type { ExtensionPackage } from "./types";

const root = resolve(__dirname, "../..");
const importBundle = createNodeImportBundle({ runtimeDir: resolve(root, "public/runtime") });

async function buildPackage(dir: string): Promise<ExtensionPackage> {
  const abs = resolve(root, dir);
  type Out = { output: { type: string; fileName: string; code?: string }[] };
  const result = (await build({ root: abs, configFile: resolve(abs, "vite.config.ts"), mode: "production", logLevel: "silent", build: { write: false } })) as Out | Out[];
  const out = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
  const bundle = out.find((o) => o.type === "chunk" && o.fileName === "bundle.js")!.code!;
  const manifest = JSON.parse(readFileSync(resolve(abs, "manifest.json"), "utf8"));
  const zip = new JSZip();
  zip.file("manifest.json", JSON.stringify(manifest));
  zip.file("bundle.js", bundle);
  if (manifest.style) zip.file("style.css", readFileSync(resolve(abs, "src/style.css"), "utf8"));
  if (manifest.client) zip.file("client.js", readFileSync(resolve(abs, "src/client.js"), "utf8"));
  // Through the real ZIP reader (validation included) and packExtension.
  const pkg = await readExtensionZip(await zip.generateAsync({ type: "uint8array" }));
  expect(await readExtensionZip(await packExtension(pkg))).toEqual(pkg);
  return pkg;
}

const text = (v: string | Uint8Array | undefined) => (typeof v === "string" ? v : v ? new TextDecoder().decode(v) : "");

afterAll(async () => {
  setExtensionSync(null);
  deactivateAllExtensions();
  await setCodeThemes(null);
});

describe("example extensions, end to end", () => {
  it("builds, packs, installs and publishes a site with the paper theme, <ApiEndpoint> and the feedback widget", async () => {
    const [paper, endpoint, feedback] = await Promise.all([buildPackage("external/themes/paper"), buildPackage("external/components/api-endpoint"), buildPackage("external/modules/feedback")]);
    expect([paper.manifest.kind, endpoint.manifest.kind, feedback.manifest.kind]).toEqual(["theme", "component", "module"]);
    expect(feedback.files["client.js"]).toContain("adoc-feedback");

    const t = await setupTestDocs({ fixture: "starter" });
    // The build loads the enabled extensions itself (as the CLI does).
    setExtensionSync(async (store) => void (await syncExtensions(store as typeof t.store, { importBundle, onError: () => undefined })));

    for (const pkg of [paper, endpoint, feedback]) await installExtension(t.admin, pkg);
    await selectTheme(t.admin, "paper");
    expect(listExtensions(t.admin).map((e) => [e.id, e.enabled, e.selected ?? null])).toEqual([
      ["api-endpoint", true, null],
      ["feedback", true, null],
      ["paper", true, true],
    ]);
    await setModuleConfig(t.admin, "feedback", { question: "Did this help?" });
    await createDoc(t.admin, {
      path: "reference/deploy.mdx",
      title: "Deploy API",
      body: '## Endpoint\n\n<ApiEndpoint method="post" path="/v1/sites/{siteId}/deploys" summary="Start a deploy" auth="Bearer token">\n\nStarts a deploy of the site.\n\n<Param name="siteId" in="path" type="string" required>The site id.</Param>\n<Param name="force" in="query" type="boolean" default="false">Upload every file.</Param>\n</ApiEndpoint>\n',
    });

    const site = await buildSite(t.admin);
    expect(getLoadedExtension("paper")?.status).toBe("loaded");
    expect(hasTheme("paper")).toBe(true);
    expect(getMdxComponent("ApiEndpoint")).toBeTruthy();
    expect(site.warnings.filter((w) => /extension|Theme/i.test(w))).toEqual([]);

    const pagePath = [...site.files.keys()].find((p) => /reference\/deploy\/index\.html$/.test(p))!;
    expect(pagePath).toBeTruthy();
    const html = text(site.files.get(pagePath));
    // Theme: paper templates + its stylesheet.
    expect(html).toContain('class="paper-layout');
    expect(html).toContain("theme-assets/paper.css");
    const css = text(site.files.get("theme-assets/paper.css"));
    expect(css).toContain(".paper-contents");
    expect(css).toContain(".api-endpoint-method"); // component style.css
    expect(css).toContain(".adoc-feedback"); // module style.css
    expect(css).toContain("--ad-primary: "); // appearanceCss (paper's defaults)
    expect(html).toMatch(/fonts\.googleapis\.com\/css2\?family=Source\+Serif\+4/);
    // Component: static HTML, escaped, no script.
    expect(html).toContain('<span class="api-endpoint-method">POST</span>');
    expect(html).toContain('<span class="api-endpoint-path-param">{siteId}</span>');
    expect(html).toMatch(/<code>siteId<\/code> <span class="api-endpoint-required">required<\/span>/);
    // Module: widget at the end of doc pages + client.js in the theme script.
    expect(html).toContain('<aside class="adoc-feedback"');
    expect(html).toContain("Did this help?");
    expect(text(site.files.get("theme-assets/paper.js"))).toContain("adoc-feedback:");
    // Not on non-doc pages.
    expect(text(site.files.get("404.html"))).not.toContain("adoc-feedback");

    // AI tool of the module.
    expect(findTool("feedback_settings")).toBeTruthy();
    expect(await callTool(t.admin, "feedback_settings", {})).toMatchObject({ config: { question: "Did this help?" }, collectsAnswers: false });

    // Appearance: explicit accent + custom CSS reach the stylesheet.
    await setAppearance(t.admin, { accent: "#0f766e", customCss: ".x-custom { color: red; }" });
    const preview = await renderPreview(t.admin, { path: "/docs/reference/deploy" });
    expect(preview.html).toContain(".x-custom { color: red; }");
    expect(preview.html).toContain("--ad-primary: #0f766e");

    // Disable the module: the next build has no widget, no AI tool.
    await setExtensionEnabled(t.admin, "feedback", false);
    const again = await buildSite(t.admin);
    expect(text(again.files.get(pagePath))).not.toContain("adoc-feedback");
    expect(findTool("feedback_settings")).toBeUndefined();

    // Uninstall the theme: the site falls back to the default theme with a warning.
    await uninstallExtension(t.admin, "paper");
    const fallback = await buildSite(t.admin);
    expect(fallback.warnings.some((w) => /Theme "paper" is not available/.test(w))).toBe(true);
    expect(text(fallback.files.get(pagePath))).toContain("theme-assets/default.css");
  }, 120_000);
});
