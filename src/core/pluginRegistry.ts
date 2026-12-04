// WordPress-style filter/action registry (adapted from cms-ia
// src/core/pluginRegistry.ts via AgentCRM, see SHARED.md). Ops emit
// actions at well-known points (doc.created, site.published…); extensions
// and the UI subscribe to them. Filters let a subscriber alter a value the
// engine is about to use.
//
// Lower priority runs first, ties broken by registration order. A
// failing callback never stops the others (logged, then swallowed) —
// a broken extension must not make a doc write fail.
//
// There is one default registry (`plugins`) shared by the process; tests
// and multi-tenant callers create their own with createPluginRegistry()
// and pass it in the OpsContext.

import type { DocPage } from "./types";
import type { OpsContextLike } from "./opsContextLike";

type FilterFn<T = unknown> = (value: T, ...args: unknown[]) => T | Promise<T>;
type ActionFn = (...args: never[]) => void | Promise<void>;

interface Entry<F> {
  fn: F;
  priority: number;
  order: number;
}

// Payloads of the actions emitted by src/ops/. The first argument of every
// action callback is the OpsContext the op ran with (so a subscriber can
// write through the same store / user).
export interface DocActionPayloads {
  "doc.created": { doc: DocPage };
  "doc.updated": { doc: DocPage; before: DocPage };
  "doc.deleted": { doc: DocPage };
  // Store ids before / after a move or rename.
  "doc.moved": { from: string; to: string; doc: DocPage };
  // Files uploaded / deleted on the hosting by a publish.
  "site.published": { files: number; deleted: number };
  // A config document changed (config/site, config/appearance…).
  "config.updated": { id: string };
}

export type DocActionName = keyof DocActionPayloads;

// ─── Publish filters (extensions — src/extensions/publish.ts) ───────────
// Applied by every build (buildSite, publishSite, renderPreview; admin and
// CLI alike) on the process-wide registry AND the context's registry.
// Each filter receives the current value and one info object, and returns
// the new value (sync or async). A failing filter is skipped (logged).

/** What a page-level filter knows about the page. */
export interface PageHookInfo {
  /** Output file ("guides/install/index.html"). */
  file: string;
  /** Route path, baseUrl included ("/docs/guides/install"). */
  path: string;
  /** Route kind: doc, docIndex, blogPost, blogList, page, search, notFound, tag, tagsList… */
  kind: string;
  locale: string;
  /** Store id of the doc / post / page when the route has one. */
  ref?: string;
  /** True for a single-page preview (admin live preview, `agentdoc serve`). */
  preview: boolean;
  /** The ops context of the build (read module config: ops.getModuleConfig(ctx, id)). */
  ctx: OpsContextLike;
}

export interface MarkdownHookInfo {
  kind: "doc" | "blog" | "page";
  /** Store id. */
  id: string;
  locale?: string;
  version?: string;
  ctx: OpsContextLike;
}

export interface ExtraFilesHookInfo {
  /** Site config of the build (title, url, baseUrl…). */
  site: { title: string; url: string; baseUrl: string };
  /** Files already produced (read-only): don't overwrite them. */
  existing: ReadonlySet<string>;
  preview: boolean;
  ctx: OpsContextLike;
}

export interface DocFilterPayloads {
  /** Raw Markdown body (no front matter) of a doc / blog post / page, before rendering. */
  "markdown.source": { value: string; info: MarkdownHookInfo };
  /** Extra tags for <head> (strings of HTML: <meta>, <link>, <script>…). */
  "page.head": { value: string[]; info: PageHookInfo };
  /** HTML inserted just before </body> (widgets, scripts). */
  "page.bodyEnd": { value: string[]; info: PageHookInfo };
  /** The final HTML document of a page. */
  "page.html": { value: string; info: PageHookInfo };
  /** Additional files of the site (path relative to the site root → content). */
  "publish.extraFiles": { value: Record<string, string | Uint8Array>; info: ExtraFilesHookInfo };
}

export type DocFilterName = keyof DocFilterPayloads;

export type DocFilterHandler<K extends DocFilterName> = (value: DocFilterPayloads[K]["value"], info: DocFilterPayloads[K]["info"]) => DocFilterPayloads[K]["value"] | Promise<DocFilterPayloads[K]["value"]>;

export const DOC_FILTERS: readonly DocFilterName[] = ["markdown.source", "page.head", "page.bodyEnd", "page.html", "publish.extraFiles"];

export type DocActionHandler<K extends DocActionName> = (
  ctx: OpsContextLike,
  payload: DocActionPayloads[K],
) => void | Promise<void>;

export interface PluginRegistry {
  addFilter<T = unknown>(hook: string, fn: FilterFn<T>, priority?: number): () => void;
  removeFilter<T = unknown>(hook: string, fn: FilterFn<T>): void;
  applyFilters<T>(hook: string, value: T, ...args: unknown[]): Promise<T>;
  applyFiltersSync<T>(hook: string, value: T, ...args: unknown[]): T;
  // Typed docs actions…
  addAction<K extends DocActionName>(hook: K, fn: DocActionHandler<K>, priority?: number): () => void;
  // …and free-form ones (features may define their own hooks).
  addAction(hook: string, fn: (...args: never[]) => void | Promise<void>, priority?: number): () => void;
  removeAction(hook: string, fn: ActionFn): void;
  doAction<K extends DocActionName>(hook: K, ctx: OpsContextLike, payload: DocActionPayloads[K]): Promise<void>;
  doAction(hook: string, ...args: unknown[]): Promise<void>;
  hasAction(hook: string): boolean;
  reset(): void;
  listHooks(): { filters: string[]; actions: string[] };
}

export function createPluginRegistry(onError: (hook: string, err: unknown) => void = defaultOnError): PluginRegistry {
  const filters = new Map<string, Entry<FilterFn>[]>();
  const actions = new Map<string, Entry<ActionFn>[]>();
  let counter = 0;

  const sorted = <T extends { priority: number; order: number }>(list: T[]) =>
    [...list].sort((a, b) => a.priority - b.priority || a.order - b.order);

  const registry: PluginRegistry = {
    addFilter(hook, fn, priority = 10) {
      const list = filters.get(hook) ?? [];
      list.push({ fn: fn as FilterFn, priority, order: counter++ });
      filters.set(hook, list);
      return () => registry.removeFilter(hook, fn);
    },
    removeFilter(hook, fn) {
      const list = filters.get(hook);
      if (list) filters.set(hook, list.filter((e) => e.fn !== (fn as FilterFn)));
    },
    async applyFilters<T>(hook: string, value: T, ...args: unknown[]): Promise<T> {
      let current = value;
      for (const e of sorted(filters.get(hook) ?? [])) {
        try {
          current = (await e.fn(current, ...args)) as T;
        } catch (err) {
          onError(hook, err);
        }
      }
      return current;
    },
    applyFiltersSync<T>(hook: string, value: T, ...args: unknown[]): T {
      let current = value;
      for (const e of sorted(filters.get(hook) ?? [])) {
        const next = e.fn(current, ...args);
        if (next instanceof Promise) throw new Error(`Filter "${hook}" must be synchronous; got a Promise.`);
        current = next as T;
      }
      return current;
    },
    addAction(hook: string, fn: ActionFn, priority = 10) {
      const list = actions.get(hook) ?? [];
      list.push({ fn, priority, order: counter++ });
      actions.set(hook, list);
      return () => registry.removeAction(hook, fn);
    },
    removeAction(hook, fn) {
      const list = actions.get(hook);
      if (list) actions.set(hook, list.filter((e) => e.fn !== fn));
    },
    async doAction(hook: string, ...args: unknown[]) {
      for (const e of sorted(actions.get(hook) ?? [])) {
        try {
          await (e.fn as (...a: unknown[]) => void | Promise<void>)(...args);
        } catch (err) {
          onError(hook, err);
        }
      }
    },
    hasAction(hook) {
      return (actions.get(hook)?.length ?? 0) > 0;
    },
    reset() {
      filters.clear();
      actions.clear();
      counter = 0;
    },
    listHooks() {
      return { filters: [...filters.keys()], actions: [...actions.keys()] };
    },
  } as PluginRegistry;
  return registry;
}

function defaultOnError(hook: string, err: unknown): void {
  console.error(`[plugins] "${hook}" callback failed:`, err);
}

// Process-wide default registry.
export const plugins: PluginRegistry = createPluginRegistry();
