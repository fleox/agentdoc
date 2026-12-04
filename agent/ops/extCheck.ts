import { EXTENSION_API_VERSION, EXTENSION_LIMITS, EXTENSION_MIN_API_VERSION, RUNTIME_SPECIFIERS } from "../../src/extensions/api";
import { bundleImports, ExtensionPackageError, validateManifest } from "../../src/extensions/package";
import type { ExtensionDoc, ExtensionKind, ExtensionManifest, LoadedExtension } from "../../src/extensions/types";
import type { RawPackage } from "./extPackage";
import { nodeImportBundle } from "./extensions";

// `agentdoc ext check` (adapted from AgentCRM agent/ops/extCheck.ts) —
// validates an extension exactly as the admin and the CLI will load it:
// manifest (ids, apiVersion range, keys), sizes, bundle imports (runtime
// specifiers only), default export; then installs it in a throw-away
// in-memory project (the starter site), loads it through the real loader
// with the Node importer, reports what it registers (theme, MDX components,
// AI tools, publish hooks, admin routes, settings page) and renders the
// demo site with it (theme selected, one demo page per component).

export interface CheckIssue {
  code: string;
  message: string;
  hint?: string;
}

export interface CheckReport {
  valid: boolean;
  source: string;
  sourceType: RawPackage["sourceType"];
  id: string | null;
  kind: ExtensionKind | null;
  name: string | null;
  version: string | null;
  apiVersion: string | null;
  hostApi: { version: string; min: string };
  size: { bundle: number; style: number; client: number; zip?: number };
  imports: string[];
  errors: CheckIssue[];
  warnings: CheckIssue[];
  loaded: boolean;
  registered?: NonNullable<LoadedExtension["registered"]>;
  toolCalls?: { name: string; ok: boolean; error?: string }[];
  demo?: { pages: number; files: number; warnings: string[] };
}

const bytes = (s: string | undefined) => (s ? new TextEncoder().encode(s).length : 0);

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms).unref?.())]);
}

// CSS shipped to every reader: remote imports and HTML tags have no place in it.
function cssWarnings(css: string, label: string, warnings: CheckIssue[]): void {
  if (/@import\s+(?:url\(\s*)?["']?\s*(?:https?:)?\/\//i.test(css)) warnings.push({ code: "css", message: `${label} @imports a remote stylesheet: every reader's browser would fetch it.`, hint: "Inline the CSS; for fonts use the appearance (font / headingFont): AgentDoc links Google Fonts itself." });
  if (/<\/?(?:style|script)/i.test(css)) warnings.push({ code: "css", message: `${label} contains <style> / <script> tags: it must be plain CSS.` });
}

export async function checkExtension(raw: RawPackage, opts: { kind?: ExtensionKind; callTools?: boolean; demo?: boolean } = {}): Promise<CheckReport> {
  const errors: CheckIssue[] = [...raw.problems];
  const warnings: CheckIssue[] = [];
  const bundle = raw.files["bundle.js"];
  const style = raw.files["style.css"];
  const client = raw.files["client.js"];
  const m = (raw.manifest && typeof raw.manifest === "object" ? raw.manifest : {}) as Record<string, unknown>;
  const report: CheckReport = {
    valid: false,
    source: raw.source,
    sourceType: raw.sourceType,
    id: typeof m.id === "string" ? m.id : null,
    kind: m.kind === "theme" || m.kind === "component" || m.kind === "module" ? m.kind : null,
    name: typeof m.name === "string" ? m.name : null,
    version: typeof m.version === "string" ? m.version : null,
    apiVersion: typeof m.apiVersion === "string" ? m.apiVersion : null,
    hostApi: { version: EXTENSION_API_VERSION, min: EXTENSION_MIN_API_VERSION },
    size: { bundle: bytes(bundle), style: bytes(style), client: bytes(client), ...(raw.zipBytes !== undefined ? { zip: raw.zipBytes } : {}) },
    imports: bundle ? bundleImports(bundle) : [],
    errors,
    warnings,
    loaded: false,
  };

  // 1. Manifest.
  let manifest: ExtensionManifest | null = null;
  if (raw.manifest) {
    try {
      manifest = validateManifest(raw.manifest);
    } catch (err) {
      if (err instanceof ExtensionPackageError) {
        if (err.code === "incompatibleApi") errors.push({ code: "incompatibleApi", message: err.message, hint: `Set "apiVersion" between ${EXTENSION_MIN_API_VERSION} and ${EXTENSION_API_VERSION} (manifest.json and the default export).` });
        else for (const d of err.details?.length ? err.details : [err.message]) errors.push({ code: "manifest", message: d });
      } else throw err;
    }
  }
  if (manifest && opts.kind && manifest.kind !== opts.kind) errors.push({ code: "kind", message: `Expected a ${opts.kind}, the manifest says ${manifest.kind}.` });
  if (manifest && !manifest.description) warnings.push({ code: "description", message: "manifest.json has no description (shown in Settings → Extensions and the install plan)." });
  if (manifest && !manifest.author) warnings.push({ code: "author", message: "manifest.json has no author (shown in the install plan, helps admins trust it)." });

  // 2. Files.
  if (bundle !== undefined) {
    if (!bundle.trim()) errors.push({ code: "missingEntry", message: "bundle.js is empty." });
    if (bytes(bundle) > EXTENSION_LIMITS.bundle) errors.push({ code: "tooLarge", message: `bundle.js is ${(bytes(bundle) / 1024 / 1024).toFixed(2)} MB — the limit is ${EXTENSION_LIMITS.bundle / 1024 / 1024} MB.`, hint: "Keep react, react-dom, react-i18next and @agent-doc/runtime external (vite.config.ts)." });
    const foreign = report.imports.filter((s) => !(RUNTIME_SPECIFIERS as readonly string[]).includes(s));
    if (foreign.length) errors.push({ code: "imports", message: `bundle.js imports modules the host doesn't provide: ${foreign.join(", ")}.`, hint: `Bundle them, or import only from ${RUNTIME_SPECIFIERS.join(", ")}.` });
    if (/\bjsxDEV\b|react\/jsx-dev-runtime/.test(bundle)) errors.push({ code: "devJsx", message: "bundle.js uses the development JSX runtime.", hint: 'Build in production mode (esbuild: { jsx: "automatic", jsxDev: false }).' });
    if (!/\bexport\s*(?:default\b|\{[^}]*\bas\s+default\b)/.test(bundle)) errors.push({ code: "noDefaultExport", message: "bundle.js has no default export.", hint: "export default defineTheme / defineComponents / defineModule({...})." });
  } else if (!errors.some((e) => e.code === "notBuilt")) {
    errors.push({ code: "missingEntry", message: "The package has no bundle.js." });
  }
  if (manifest?.style && style === undefined) errors.push({ code: "missingStyle", message: 'manifest.json declares "style": "style.css" but there is no style.css.', hint: "Add src/style.css (projects) or style.css next to bundle.js." });
  if (manifest?.client && client === undefined) errors.push({ code: "missingClient", message: 'manifest.json declares "client": "client.js" but there is no client.js.', hint: "Add src/client.js (projects) or client.js next to bundle.js." });
  if (style !== undefined && bytes(style) > EXTENSION_LIMITS.style) errors.push({ code: "tooLarge", message: `style.css is larger than ${EXTENSION_LIMITS.style / 1024} KB.` });
  if (client !== undefined && bytes(client) > EXTENSION_LIMITS.client) errors.push({ code: "tooLarge", message: `client.js is larger than ${EXTENSION_LIMITS.client / 1024} KB (it ships to every reader).` });
  if (client !== undefined && /\b(?:import\s*\(|^\s*import\s|^\s*export\s)/m.test(client)) warnings.push({ code: "client", message: "client.js looks like an ES module: it is inlined in the theme's classic script (no import / export)." });
  if (style !== undefined) cssWarnings(style, "style.css", warnings);
  for (const f of raw.ignored) warnings.push({ code: "ignored", message: `${f} is not part of the package (only manifest.json, bundle.js, style.css and client.js are).${/style\.css$/.test(f) ? ' Declare "style": "style.css" in manifest.json to ship it.' : /client\.js$/.test(f) ? ' Declare "client": "client.js" in manifest.json to ship it.' : ""}` });

  // 3. Load it like the admin, in a throw-away project, and render the demo site.
  if (!errors.length && manifest && bundle) {
    const files: ExtensionDoc["files"] = { "bundle.js": bundle, ...(style ? { "style.css": style } : {}), ...(client ? { "client.js": client } : {}) };
    await loadInSandbox(report, manifest, files, opts);
  }
  report.valid = errors.length === 0;
  return report;
}

async function loadInSandbox(report: CheckReport, manifest: ExtensionManifest, files: ExtensionDoc["files"], opts: { callTools?: boolean; demo?: boolean }): Promise<void> {
  const importBundle = await nodeImportBundle();
  const [{ setupSandbox, addComponentDemo }, loader, registry, aiTools, publish] = await Promise.all([import("./extPreview"), import("../../src/extensions/loader"), import("../../src/extensions/registry"), import("../../src/ai/tools"), import("../../src/ops/publish")]);
  const sandbox = await setupSandbox([{ manifest, files }]);
  const sync = await loader.syncExtensions(sandbox.store, { importBundle, onError: () => undefined });
  try {
    const failure = sync.failed.find((f) => f.id === manifest.id);
    const state = registry.getLoadedExtension(manifest.id);
    if (failure || state?.status !== "loaded") {
      const reason = failure?.error ?? state?.error ?? "not loaded";
      report.errors.push({ code: "load", message: `The bundle failed to load: ${reason}`, hint: "Check the default export (id and apiVersion equal to manifest.json), component names (PascalCase, not built-in), AI tool names (snake_case, unique) and theme templates (React components)." });
      return;
    }
    report.loaded = true;
    const r = state.registered ?? { components: [], aiTools: [], filters: [], actions: [] };
    report.registered = r;
    if (manifest.kind === "component" && !r.components.length) report.errors.push({ code: "empty", message: "The component extension registers no MDX component." });
    if (manifest.kind === "module" && !r.components.length && !r.aiTools.length && !r.filters.length && !r.actions.length && !r.routes?.length && !r.settingsPage) {
      report.warnings.push({ code: "empty", message: "The module registers nothing (no hook, AI tool, component, admin route or settings page)." });
    }
    const unknownHooks = r.filters.filter((h) => !["markdown.source", "page.head", "page.bodyEnd", "page.html", "publish.extraFiles"].includes(h));
    if (unknownHooks.length) report.warnings.push({ code: "hooks", message: `Filters on hooks AgentDoc never applies: ${unknownHooks.join(", ")}.`, hint: "Publish filters: markdown.source, page.head, page.bodyEnd, page.html, publish.extraFiles." });
    for (const name of r.aiTools) {
      const t = aiTools.findTool(name);
      const snake = manifest.id.replace(/-/g, "_");
      if (!name.startsWith(snake.split("_")[0])) report.warnings.push({ code: "toolName", message: `AI tool "${name}" doesn't start with the extension id: prefix it to avoid clashes with other extensions.` });
      if ((t?.description ?? "").length < 20) report.warnings.push({ code: "toolDescription", message: `AI tool "${name}" needs a clearer description (the model reads it to decide when to call it).` });
    }
    // Smoke-call the tools that need no input, on the demo project.
    if (opts.callTools !== false && r.aiTools.length) {
      report.toolCalls = [];
      for (const name of r.aiTools) {
        const t = aiTools.findTool(name);
        if (!t || t.inputSchema.required?.length) continue;
        try {
          await withTimeout(Promise.resolve(aiTools.callTool(sandbox.ctx, name, {})), 10_000);
          report.toolCalls.push({ name, ok: true });
        } catch (err) {
          const message = (err as Error)?.message ?? String(err);
          report.toolCalls.push({ name, ok: false, error: message });
          report.warnings.push({ code: "toolCall", message: `AI tool "${name}" failed when called with {} on the demo project: ${message}` });
        }
      }
    }
    // Render the demo site with it.
    if (opts.demo !== false) {
      if (r.components.length) await addComponentDemo(sandbox.ctx, r.components);
      const site = await withTimeout(publish.buildSite(sandbox.ctx), 60_000);
      const pages = [...site.files.keys()].filter((p) => p.endsWith(".html")).length;
      report.demo = { pages, files: site.files.size, warnings: site.warnings };
      for (const w of site.warnings) {
        if (/render failed/.test(w)) report.errors.push({ code: "render", message: `Demo site: ${w}` });
        else if (/extension|Theme|publish\.|unsupported|component/i.test(w)) report.warnings.push({ code: "render", message: `Demo site: ${w}` });
      }
    }
  } finally {
    registry.deactivateExtension(manifest.id);
  }
}
