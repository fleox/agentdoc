// The runtime API of external extensions — `@agent-doc/runtime` (adapted
// from AgentCRM src/extensions/runtime.ts).
//
// External bundles can't import AgentDoc's modules directly (they would ship
// their own React, ops, theme helpers…). The host (admin tab or CLI process)
// publishes ONE object on globalThis.__AGENTDOC_RUNTIME__: `api` (the named
// exports of `@agent-doc/runtime`) and `modules` (react, react/jsx-runtime,
// react-dom, react-i18next). The stubs in public/runtime/*.js re-export
// them; the loader rewrites a bundle's bare imports to the stubs → one
// React instance, the same theme helpers the built-in themes use.
//
// This file is Node-safe (the CLI builds with extensions too): it carries
// the publishing API. The admin adds the UI kit and React hooks with
// extendRuntime() (src/extensions/adminRuntime.ts) before loading bundles;
// in the CLI those names are undefined (settings pages never render there).
//
// Adding an export = add it here (core or ADMIN_RUNTIME_KEYS) +
// public/runtime/agentdoc-runtime.js + types/agentdoc-runtime.d.ts + bump
// EXTENSION_API_VERSION (src/extensions/api.ts). runtime.test.ts keeps the
// three lists identical.

import * as React from "react";
import * as ReactJsxRuntime from "react/jsx-runtime";
import * as ReactDom from "react-dom";
import * as ReactI18next from "react-i18next";
import { renderToStaticMarkup } from "react-dom/server";
import * as opsModule from "../ops";
import { plugins, type DocFilterHandler, type DocFilterName } from "../core/pluginRegistry";
import { registerAiTool as registerTool, type AiTool } from "../ai/registry";
import { getMdxComponent, listMdxComponents, registerMdxComponent as registerComponent, unregisterMdxComponent } from "../publish/components/registry";
import { renderAdmonition, renderDocCards } from "../publish/components/builtins";
import { attrBool, attrString, parseLiteral } from "../publish/markdown/jsx";
import { escapeAttr, escapeHtml, isSafeUrl } from "../publish/html";
import { containsActive, Head, htmlAttrs, isExternalHref, normalizeHref, RawHtml, RedirectDocument, t, TocList, tocTree } from "../themes/shared";
import { getTheme, listThemes } from "../themes";
import { accentColors, docsAppearanceCss, findFont, generateScale, googleFontsHref, contrastRatio, foregroundOn } from "../appearance";
import { EXTENSION_API_VERSION, EXTENSION_MIN_API_VERSION, RUNTIME_GLOBAL } from "./api";
import type { ComponentDefinition, MdxComponentInput, ModuleDefinition, ThemeDefinition } from "./types";

function defineTheme(def: ThemeDefinition): ThemeDefinition {
  return def;
}

function defineComponents(def: ComponentDefinition): ComponentDefinition {
  return def;
}

function defineModule(def: ModuleDefinition): ModuleDefinition {
  return def;
}

function addFilter<K extends DocFilterName>(hook: K, fn: DocFilterHandler<K>, priority?: number): () => void;
function addFilter<T = unknown>(hook: string, fn: (value: T, ...args: unknown[]) => T | Promise<T>, priority?: number): () => void;
function addFilter(hook: string, fn: (value: unknown, ...args: unknown[]) => unknown, priority?: number): () => void {
  return plugins.addFilter(hook, fn, priority);
}
function removeFilter<T = unknown>(hook: string, fn: (value: T, ...args: unknown[]) => T | Promise<T>): void {
  plugins.removeFilter(hook, fn);
}
function applyFilters<T>(hook: string, value: T, ...args: unknown[]): Promise<T> {
  return plugins.applyFilters(hook, value, ...args);
}
function addAction(hook: string, fn: (...args: never[]) => void | Promise<void>, priority?: number): () => void {
  return plugins.addAction(hook, fn, priority);
}
function removeAction(hook: string, fn: (...args: never[]) => void | Promise<void>): void {
  plugins.removeAction(hook, fn);
}
function doAction(hook: string, ...args: unknown[]): Promise<void> {
  return plugins.doAction(hook, ...args);
}
function registerAiTool(tool: AiTool): () => void {
  return registerTool(tool);
}
function registerMdxComponent(name: string, def: MdxComponentInput): () => void {
  registerComponent(name, def);
  return () => {
    if (getMdxComponent(name)) unregisterMdxComponent(name);
  };
}

/** Renders a React element to static HTML (theme templates, component bodies). */
function renderToHtml(element: React.ReactElement): string {
  return renderToStaticMarkup(element);
}

/** The stylesheet / client script / templates of a built-in theme ("default" | "minimal"). */
function builtinTheme(id: "default" | "minimal") {
  const theme = getTheme(id);
  return { cssText: theme.cssText, clientJs: theme.clientJs, headScript: theme.headScript, templates: theme.templates, appearanceCss: theme.appearanceCss };
}

// Names provided by the admin only (extendRuntime). Undefined in the CLI.
export const ADMIN_RUNTIME_KEYS = [
  "useOps",
  "useCan",
  "useDocsData",
  "useSiteConfig",
  "useModuleConfig",
  "useAppearance",
  "runOp",
  "Button",
  "IconButton",
  "Input",
  "Textarea",
  "Select",
  "Label",
  "FormField",
  "FieldRow",
  "SectionCard",
  "Note",
  "Checkbox",
  "Switch",
  "Modal",
  "Card",
  "Badge",
  "Spinner",
  "EmptyState",
  "PageHeader",
  "Markdown",
  "confirmDialog",
  "toast",
  "cn",
  "i18n",
  "addBundles",
  "activeLocale",
] as const;

export type AdminRuntimeKey = (typeof ADMIN_RUNTIME_KEYS)[number];

// The named exports of `@agent-doc/runtime` (keep in lockstep with
// public/runtime/agentdoc-runtime.js and types/agentdoc-runtime.d.ts).
export const coreRuntimeApi = {
  // Versioning + definitions
  apiVersion: EXTENSION_API_VERSION,
  minApiVersion: EXTENSION_MIN_API_VERSION,
  defineTheme,
  defineComponents,
  defineModule,
  // The whole business engine (src/ops/): listDocs, getDoc, getSiteConfig,
  // getModuleConfig, setModuleConfig, getAppearance…
  ops: opsModule,
  // Plugin registry (docs actions + publish filters)
  addFilter,
  removeFilter,
  applyFilters,
  addAction,
  removeAction,
  doAction,
  registerAiTool,
  registerMdxComponent,
  listMdxComponents,
  // HTML helpers (build-time rendering)
  escapeHtml,
  escapeAttr,
  isSafeUrl,
  attrString,
  attrBool,
  parseLiteral,
  renderToHtml,
  renderAdmonition,
  renderDocCards,
  // Theme helpers (src/themes/shared.tsx) and built-in themes
  Head,
  RawHtml,
  RedirectDocument,
  TocList,
  tocTree,
  htmlAttrs,
  t,
  normalizeHref,
  containsActive,
  isExternalHref,
  builtinTheme,
  listThemes,
  // Appearance (src/appearance)
  docsAppearanceCss,
  accentColors,
  generateScale,
  contrastRatio,
  foregroundOn,
  findFont,
  googleFontsHref,
};

export type CoreRuntimeApi = typeof coreRuntimeApi;
export type RuntimeApi = CoreRuntimeApi & { [K in AdminRuntimeKey]?: unknown };

export const runtimeApi: RuntimeApi = { ...coreRuntimeApi };
for (const k of ADMIN_RUNTIME_KEYS) runtimeApi[k] = undefined;

/** The admin adds its UI kit and hooks (before any bundle is imported). */
export function extendRuntime(extra: { [K in AdminRuntimeKey]?: unknown }): void {
  for (const [k, v] of Object.entries(extra)) {
    if (!(ADMIN_RUNTIME_KEYS as readonly string[]).includes(k)) throw new Error(`extendRuntime: "${k}" is not an admin runtime key.`);
    runtimeApi[k as AdminRuntimeKey] = v;
  }
}

export interface RuntimeGlobal {
  apiVersion: string;
  api: RuntimeApi;
  // Modules behind the bare-specifier stubs.
  modules: {
    react: typeof React;
    "react/jsx-runtime": typeof ReactJsxRuntime;
    "react-dom": typeof ReactDom;
    "react-i18next": typeof ReactI18next;
  };
  // Loads optional modules a bundle needs before it is imported (none yet).
  prepare(specifiers: string[]): Promise<void>;
}

let installed: RuntimeGlobal | null = null;

export function installRuntime(): RuntimeGlobal {
  const g = globalThis as unknown as Record<string, RuntimeGlobal | undefined>;
  if (installed && g[RUNTIME_GLOBAL] === installed) return installed;
  const runtime: RuntimeGlobal = {
    apiVersion: EXTENSION_API_VERSION,
    api: runtimeApi,
    modules: { react: React, "react/jsx-runtime": ReactJsxRuntime, "react-dom": ReactDom, "react-i18next": ReactI18next },
    async prepare() {
      // Every runtime module is preloaded.
    },
  };
  g[RUNTIME_GLOBAL] = runtime;
  installed = runtime;
  return runtime;
}

installRuntime();
