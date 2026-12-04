// Live list of the external extensions of this tab (or CLI process) and
// their activation (adapted from AgentCRM src/extensions/registry.ts):
//   theme      → registerTheme() (src/themes) — selectable as site theme.id
//   component  → registerMdxComponent() per component + site CSS / JS
//   module     → admin feature (through the host's feature registrar), AI
//                tools, MDX components, publish hooks, site CSS / JS
// Everything is undone by deactivate() (disable, uninstall, upgrade).

import { registerAiTool } from "../ai/registry";
import "../publish/components/builtins";
import { plugins } from "../core/pluginRegistry";
import { getMdxComponent, registerMdxComponent, unregisterMdxComponent } from "../publish/components/registry";
import { getTheme, hasTheme, registerTheme, unregisterTheme } from "../themes";
import type { ThemeManifest, ThemeTemplates } from "../themes/types";
import { isCompatibleApiVersion } from "./api";
import { setSiteAssets } from "./assets";
import type { ComponentDefinition, ExtensionDoc, ExtensionStatus, LoadedExtension, MdxComponentInput, ModuleApi, ModuleDefinition, ModuleFeature, ThemeDefinition } from "./types";
import type { ComponentType } from "react";

interface Active {
  state: LoadedExtension;
  dispose: () => void;
}

const entries = new Map<string, Active>();
const listeners = new Set<() => void>();
let snapshot: LoadedExtension[] = [];

function notify(): void {
  snapshot = [...entries.values()].map((e) => e.state).sort((a, b) => a.id.localeCompare(b.id));
  for (const l of [...listeners]) l();
}

export function listLoadedExtensions(): LoadedExtension[] {
  return snapshot;
}

export function getLoadedExtension(id: string): LoadedExtension | undefined {
  return entries.get(id)?.state;
}

export function subscribeLoadedExtensions(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ─── Host hooks (admin only) ─────────────────────────────────────────────

export interface ExternalFeature extends ModuleFeature {
  id: string;
}

// The admin installs how a module's feature joins its shell (routes, nav,
// slots, i18n). The CLI has no shell: features are only recorded.
export type FeatureRegistrar = (feature: ExternalFeature) => () => void;
let featureRegistrar: FeatureRegistrar | null = null;

export function setFeatureRegistrar(fn: FeatureRegistrar | null): void {
  featureRegistrar = fn;
}

const settingsPages = new Map<string, ComponentType>();
const features = new Map<string, ExternalFeature>();

/** Settings → Extensions → <module> page of a loaded module. */
export function getModuleSettingsPage(id: string): ComponentType | undefined {
  return settingsPages.get(id);
}

export function getModuleFeature(id: string): ExternalFeature | undefined {
  return features.get(id);
}

// ─── Status ──────────────────────────────────────────────────────────────

// Records a non-loaded state (disabled, skipped, error…).
export function setExtensionStatus(doc: Pick<ExtensionDoc, "id" | "kind" | "manifest">, status: ExtensionStatus, error?: string): void {
  const prev = entries.get(doc.id);
  if (prev) prev.dispose();
  entries.set(doc.id, { state: { id: doc.id, kind: doc.kind, version: doc.manifest.version, status, ...(error ? { error } : {}) }, dispose: () => undefined });
  notify();
}

export function deactivateExtension(id: string): void {
  const e = entries.get(id);
  if (!e) return;
  entries.delete(id);
  try {
    e.dispose();
  } catch (err) {
    console.error(`[extensions] dispose of ${id} failed:`, err);
  }
  notify();
}

export function deactivateAllExtensions(): void {
  for (const id of [...entries.keys()]) deactivateExtension(id);
}

function asDefinition(mod: unknown): Record<string, unknown> | null {
  const m = mod as { default?: unknown } | null;
  const def = m && typeof m === "object" && "default" in m ? m.default : null;
  return def && typeof def === "object" ? (def as Record<string, unknown>) : null;
}

function checkDefinition(doc: ExtensionDoc, def: Record<string, unknown> | null): asserts def is Record<string, unknown> {
  if (!def) throw new Error("bundle.js has no default export (export default defineTheme / defineComponents / defineModule({...})).");
  if (def.id !== doc.id) throw new Error(`bundle id "${String(def.id)}" doesn't match manifest id "${doc.id}".`);
  if (!isCompatibleApiVersion(def.apiVersion)) throw new Error(`bundle apiVersion "${String(def.apiVersion)}" is not supported.`);
}

type Registered = NonNullable<LoadedExtension["registered"]>;

function emptyRegistered(): Registered {
  return { components: [], aiTools: [], filters: [], actions: [] };
}

// A tracker of everything one activation registers (rolled back on error).
function tracker() {
  const disposers: (() => void)[] = [];
  const track = (off: () => void) => {
    disposers.push(off);
    return off;
  };
  const disposeAll = () => {
    for (const d of disposers.splice(0).reverse()) {
      try {
        d();
      } catch (err) {
        console.error("[extensions] cleanup failed:", err);
      }
    }
  };
  return { track, disposers, disposeAll };
}

const COMPONENT_NAME_RE = /^[A-Z][A-Za-z0-9]*$/;

function addComponent(name: string, def: MdxComponentInput, owner: string, registered: Registered): () => void {
  if (!COMPONENT_NAME_RE.test(name)) throw new Error(`MDX component "${name}" must be PascalCase (e.g. ApiEndpoint).`);
  if (getMdxComponent(name)) throw new Error(`MDX component <${name}> already exists (built-in or another extension) — pick another name.`);
  if (typeof def !== "function" && (!def || typeof def !== "object" || (typeof def.render !== "function" && typeof def.inline !== "function" && !def.childOf))) {
    throw new Error(`MDX component <${name}> of ${owner} needs a render(node, api) function.`);
  }
  registerMdxComponent(name, def);
  registered.components.push(name);
  return () => {
    if (getMdxComponent(name)) unregisterMdxComponent(name);
  };
}

function activateComponents(doc: ExtensionDoc, def: ComponentDefinition, registered: Registered): () => void {
  if (!def.components || typeof def.components !== "object" || !Object.keys(def.components).length) throw new Error("defineComponents({ components }) needs at least one component.");
  const t = tracker();
  try {
    for (const [name, c] of Object.entries(def.components)) t.track(addComponent(name, c, doc.id, registered));
    t.track(setSiteAssets(doc.id, { css: [def.css, doc.files["style.css"]].filter(Boolean).join("\n"), js: [def.clientJs, doc.files["client.js"]].filter(Boolean).join("\n") }));
  } catch (err) {
    t.disposeAll();
    throw err;
  }
  return t.disposeAll;
}

function activateModule(doc: ExtensionDoc, def: ModuleDefinition, registered: Registered): () => void {
  const t = tracker();
  const { track } = t;
  try {
    for (const tool of def.aiTools ?? []) {
      track(registerAiTool(tool));
      registered.aiTools.push(tool.name);
    }
    for (const [name, c] of Object.entries(def.components ?? {})) track(addComponent(name, c, doc.id, registered));
    track(setSiteAssets(doc.id, { css: [def.css, doc.files["style.css"]].filter(Boolean).join("\n"), js: [def.clientJs, doc.files["client.js"]].filter(Boolean).join("\n") }));
    const feature: ExternalFeature = { routes: [], i18n: { en: {} }, ...(def.feature ?? {}), id: doc.id };
    features.set(doc.id, feature);
    track(() => features.delete(doc.id));
    registered.routes = (feature.routes ?? []).map((r) => r.path);
    if (featureRegistrar && (def.feature || def.settingsPage)) track(featureRegistrar(feature));
    if (def.settingsPage) {
      settingsPages.set(doc.id, def.settingsPage);
      registered.settingsPage = true;
      track(() => settingsPages.delete(doc.id));
    }
    if (typeof def.register === "function") {
      const api: ModuleApi = {
        moduleId: doc.id,
        addFilter: ((hook: string, fn: (value: unknown, ...args: unknown[]) => unknown, priority?: number) => {
          registered.filters.push(hook);
          return track(plugins.addFilter(hook, fn, priority));
        }) as ModuleApi["addFilter"],
        addAction: ((hook: string, fn: (...args: never[]) => void | Promise<void>, priority?: number) => {
          registered.actions.push(hook);
          return track(plugins.addAction(hook, fn, priority));
        }) as ModuleApi["addAction"],
        registerAiTool: (tool) => {
          registered.aiTools.push(tool.name);
          return track(registerAiTool(tool));
        },
        registerMdxComponent: (name, c) => track(addComponent(name, c, doc.id, registered)),
        onDispose: (fn) => void t.disposers.push(fn),
      };
      const cleanup = def.register(api);
      if (typeof cleanup === "function") t.disposers.push(cleanup);
    }
  } catch (err) {
    t.disposeAll();
    throw err;
  }
  return t.disposeAll;
}

const REQUIRED_TEMPLATES: (keyof ThemeTemplates)[] = ["base", "doc", "docIndex", "blogList", "blogPost", "page", "notFound", "search", "redirect"];

/** The ThemeManifest of a theme extension (parent templates / CSS / JS filled in). */
export function themeManifestOf(doc: Pick<ExtensionDoc, "id" | "manifest" | "files">, def: ThemeDefinition): ThemeManifest {
  if (typeof def.name !== "string" || !def.name) throw new Error("defineTheme({ name }) is required.");
  const parentId = def.extends ?? "default";
  if (!["default", "minimal", "none"].includes(parentId)) throw new Error(`defineTheme({ extends }) must be "default", "minimal" or "none", got "${String(parentId)}".`);
  const parent = parentId === "none" ? null : getTheme(parentId);
  const templates = { ...(parent?.templates ?? {}), ...(def.templates ?? {}) } as Partial<ThemeTemplates>;
  for (const [k, v] of Object.entries(def.templates ?? {})) if (typeof v !== "function") throw new Error(`Template "${k}" must be a React component (function).`);
  const missing = REQUIRED_TEMPLATES.filter((k) => typeof templates[k] !== "function");
  if (missing.length) throw new Error(`The theme misses templates: ${missing.join(", ")} (or extend "default").`);
  const css = [parent?.cssText, def.css, doc.files["style.css"]].filter((x): x is string => !!x).join("\n");
  const js = [parent?.clientJs, def.clientJs, doc.files["client.js"]].filter((x): x is string => !!x).join("\n");
  const appearanceCss = def.appearanceCss ?? parent?.appearanceCss;
  const headScript = def.headScript ?? parent?.headScript;
  return {
    id: doc.id,
    version: doc.manifest.version,
    name: def.name,
    ...(def.description ? { description: def.description } : {}),
    cssText: css,
    clientJs: js,
    ...(headScript ? { headScript } : {}),
    templates: templates as ThemeTemplates,
    ...(appearanceCss ? { appearanceCss } : {}),
    ...(def.appearanceDefaults ? { appearanceDefaults: def.appearanceDefaults } : {}),
  };
}

function activateTheme(doc: ExtensionDoc, def: ThemeDefinition, registered: Registered): () => void {
  if (hasTheme(doc.id)) throw new Error(`A theme "${doc.id}" is already registered.`);
  registerTheme(themeManifestOf(doc, def));
  registered.theme = doc.id;
  return () => unregisterTheme(doc.id);
}

// Registers the default export of an imported bundle. Throws on an invalid
// definition (nothing stays registered).
export function activateExtension(doc: ExtensionDoc, mod: unknown, fingerprint: string): void {
  const def = asDefinition(mod);
  checkDefinition(doc, def);
  deactivateExtension(doc.id);
  const registered = emptyRegistered();
  const dispose =
    doc.kind === "theme"
      ? activateTheme(doc, def as unknown as ThemeDefinition, registered)
      : doc.kind === "component"
        ? activateComponents(doc, def as unknown as ComponentDefinition, registered)
        : activateModule(doc, def as unknown as ModuleDefinition, registered);
  entries.set(doc.id, { state: { id: doc.id, kind: doc.kind, version: doc.manifest.version, status: "loaded", fingerprint, registered }, dispose });
  notify();
}
