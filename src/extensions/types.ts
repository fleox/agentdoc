// Types of the extension system. Type-only: safe to import from src/ops/,
// src/publish/ and the CLI. Adapted from AgentCRM src/extensions/types.ts.
//
// Three kinds:
//   theme      a full theme for the PUBLISHED site (ThemeManifest templates,
//              CSS, client JS) — selectable as `theme.id` in the site config
//   component  safe MDX components rendered at build time to static HTML
//              (+ optional CSS / client JS published with the site)
//   module     admin feature (pages, settings page), AI tools, publish hooks
//              (page.head, page.bodyEnd, page.html, markdown.source,
//              publish.extraFiles), MDX components

import type { ComponentType, ReactNode } from "react";
import type { AiTool } from "../ai/registry";
import type { SiteAppearance } from "../appearance/types";
import type { DocActionHandler, DocActionName, DocFilterHandler, DocFilterName } from "../core/pluginRegistry";
import type { UserRole } from "../core/types";
import type { MdxBlockRenderer, MdxComponentDef } from "../publish/components/registry";
import type { ThemeTemplates } from "../themes/types";

export type ExtensionKind = "theme" | "component" | "module";
export const EXTENSION_KINDS: readonly ExtensionKind[] = ["theme", "component", "module"];

// manifest.json at the root of the ZIP.
export interface ExtensionManifest {
  id: string;
  kind: ExtensionKind;
  name: string;
  version: string;
  apiVersion: string;
  description: string;
  author?: string;
  homepage?: string;
  // Always "bundle.js" (ESM, default-exports defineTheme / defineComponents / defineModule).
  entry: "bundle.js";
  // CSS published with the site (theme stylesheet / theme-assets/extensions.css).
  style?: "style.css";
  // Vanilla JS published with the site (deferred, every page).
  client?: "client.js";
  // lucide icon name (PascalCase) shown in Settings → Extensions.
  icon?: string;
}

export interface ExtensionFiles {
  "bundle.js": string;
  "style.css"?: string;
  "client.js"?: string;
}

// What a ZIP contains once read (src/extensions/package.ts).
export interface ExtensionPackage {
  manifest: ExtensionManifest;
  files: ExtensionFiles;
}

// Document of the `extensions` collection (.agentdoc/extensions/<id>.json).
export interface ExtensionDoc {
  id: string;
  kind: ExtensionKind;
  manifest: ExtensionManifest;
  enabled: boolean;
  files: ExtensionFiles;
  installedAt: number;
  installedBy?: string;
  updatedAt: number;
  previousVersion?: string;
}

export type MdxComponentInput = MdxBlockRenderer | MdxComponentDef;

// ─── Theme ───────────────────────────────────────────────────────────────

// Default export of a theme bundle (`defineTheme({...})`).
export interface ThemeDefinition {
  id: string;
  apiVersion: string;
  name: string;
  description?: string;
  // Built-in theme whose templates, CSS, client JS and appearanceCss fill
  // what this theme doesn't define. "none": every template is required and
  // nothing is inherited. Default "default".
  extends?: "default" | "minimal" | "none";
  templates?: Partial<ThemeTemplates>;
  // CSS appended after the parent's (+ style.css of the package).
  css?: string;
  // Vanilla JS appended after the parent's (+ client.js of the package).
  clientJs?: string;
  // Inline <head> script (replaces the parent's when set).
  headScript?: string;
  // Appearance → CSS (default: the parent's, i.e. `--ad-*` variables).
  appearanceCss?: (appearance: Partial<SiteAppearance>) => string;
  // Appearance values this theme suggests (under the project's own).
  appearanceDefaults?: Partial<SiteAppearance>;
}

// ─── Components ──────────────────────────────────────────────────────────

// Default export of a component bundle (`defineComponents({...})`).
export interface ComponentDefinition {
  id: string;
  apiVersion: string;
  // MDX tag name (PascalCase) → renderer: (node, api) => static HTML.
  components: Record<string, MdxComponentInput>;
  // Extra CSS / client JS published with the site (besides style.css / client.js).
  css?: string;
  clientJs?: string;
}

// ─── Module ──────────────────────────────────────────────────────────────

// What `register(api)` of a module receives. Everything registered through
// it is removed when the module is disabled, upgraded or uninstalled.
export interface ModuleApi {
  readonly moduleId: string;
  addFilter<K extends DocFilterName>(hook: K, fn: DocFilterHandler<K>, priority?: number): () => void;
  addFilter<T = unknown>(hook: string, fn: (value: T, ...args: unknown[]) => T | Promise<T>, priority?: number): () => void;
  addAction<K extends DocActionName>(hook: K, fn: DocActionHandler<K>, priority?: number): () => void;
  addAction(hook: string, fn: (...args: never[]) => void | Promise<void>, priority?: number): () => void;
  registerAiTool(tool: AiTool): () => void;
  registerMdxComponent(name: string, def: MdxComponentInput): () => void;
  // Runs when the module is unloaded.
  onDispose(fn: () => void): void;
}

// Admin part of a module: routes, nav items, slots (settings sections,
// palette commands…), i18n (namespace = module id). Admin only — the
// admin's feature registry receives it as a Feature (src/features/types.ts).
export interface ModuleFeature {
  routes?: { path: string; element: ReactNode; roles?: UserRole[] }[];
  navItems?: { id: string; label: string; icon: ComponentType<{ className?: string }>; to: string; section?: "content" | "structure" | "quality" | "bottom"; order?: number; roles?: UserRole[] }[];
  i18n?: { en: Record<string, unknown>; fr?: Record<string, unknown> };
  slots?: {
    settingsSections?: { id: string; label: string; order?: number; component: ComponentType }[];
    paletteCommands?: { id: string; label: string; order?: number; run(): void }[];
  };
}

// Default export of a module bundle (`defineModule({...})`).
export interface ModuleDefinition {
  id: string;
  apiVersion: string;
  feature?: ModuleFeature;
  // Settings → Extensions → <module> (module config: ops.getModuleConfig / setModuleConfig).
  settingsPage?: ComponentType;
  register?(api: ModuleApi): void | (() => void);
  aiTools?: AiTool[];
  components?: Record<string, MdxComponentInput>;
  css?: string;
  clientJs?: string;
}

export type ExtensionDefinition = ThemeDefinition | ComponentDefinition | ModuleDefinition;

export type ExtensionStatus = "loaded" | "error" | "disabled" | "skipped" | "incompatible";

// Live state of one installed extension in this tab / CLI process.
export interface LoadedExtension {
  id: string;
  kind: ExtensionKind;
  version: string;
  status: ExtensionStatus;
  error?: string;
  // Fingerprint of what was loaded (version + files hash).
  fingerprint?: string;
  // What it registered (for `ext check`, Settings → Extensions).
  registered?: { components: string[]; aiTools: string[]; filters: string[]; actions: string[]; theme?: string; settingsPage?: boolean; routes?: string[] };
}
