// Public typings of `@agent-doc/runtime` — the API AgentDoc extensions
// (themes, MDX components, modules) import. Self-contained: only depends on
// `react` types. Map the specifier to this file in your tsconfig
// (`"paths": { "@agent-doc/runtime": ["./types/agentdoc-runtime.d.ts"] }`)
// and externalise it (plus react, react/jsx-runtime, react-dom,
// react-i18next) in your bundler — anything else (icons, small libraries)
// is bundled.
//
// Kept identical to the runtime object by src/extensions/runtime.test.ts
// (value exports) and its compile-time checks (signatures).
// API version: see `apiVersion` (src/extensions/api.ts).

import type { ComponentType, ReactElement, ReactNode } from "react";

// ─── Docs domain (subset) ────────────────────────────────────────────────

export type UserRole = "admin" | "editor" | "viewer";

export interface DocUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
  disabled?: boolean;
}

export interface OpsContextLike {
  user: DocUser | null;
  now(): number;
  log?: (msg: string) => void;
}

/** The context every op takes first (store + acting user). Opaque for extensions. */
export interface OpsContext extends OpsContextLike {
  store: unknown;
  plugins?: unknown;
}

export type ResolvedSidebarItem =
  | { type: "doc"; docId: string; label: string; href: string; className?: string; customProps?: Record<string, unknown> }
  | { type: "link"; label: string; href: string; className?: string }
  | { type: "html"; value: string; className?: string; defaultStyle?: boolean }
  | {
      type: "category";
      label: string;
      href?: string;
      collapsible: boolean;
      collapsed: boolean;
      className?: string;
      items: ResolvedSidebarItem[];
    };

export type RouteKind = "doc" | "generatedIndex" | "tag" | "tagsList" | "blogList" | "blogPost" | "blogTag" | "page" | "search" | "redirect" | "notFound";

// ─── Appearance ──────────────────────────────────────────────────────────

export type NeutralName = "zinc" | "slate" | "stone" | "gray" | "neutral";

export type RadiusName = "none" | "sm" | "md" | "lg" | "xl";


export interface SiteAppearance {
  // Preset the values came from ("default", "ocean"… or "custom").
  preset: string;
  // Accent color "#rrggbb" (links, active sidebar item, buttons). A full
  // OKLCH scale is generated from it; light / dark pick readable steps.
  accent: string;
  neutral: NeutralName;
  radius: RadiusName;
  // Font ids (src/appearance/fonts.ts). headingFont defaults to font.
  font: string;
  headingFont?: string;
  // Code highlighting pair id (src/appearance/codeThemes.ts).
  codeTheme: string;
  // Image data URLs (≤ 200 KB) — published as theme-assets/brand/*.
  logo?: string;
  logoDark?: string;
  favicon?: string;
  // Extra CSS appended after the theme (≤ 50 KB, plain CSS).
  customCss?: string;
}

// What is stored: only explicit values.

// ─── Theme contract (templates receive serializable props only) ─────────

export type ThemeStrings = Record<string, string>;

export interface NavLink {
  label: string;
  href: string;
  external?: boolean;
  active?: boolean;
  className?: string;
  target?: string;
}

export type ResolvedNavItem =
  | ({ kind: "link"; position: "left" | "right" } & NavLink)
  | { kind: "dropdown"; label: string; position: "left" | "right"; items: NavLink[]; active?: boolean; className?: string }
  | { kind: "html"; value: string; position: "left" | "right"; className?: string }
  | { kind: "search"; position: "left" | "right" };

export interface FooterColumn {
  title?: string;
  items: (NavLink | { html: string })[];
}

/** Site-wide chrome shared by every page of one version × locale. */
export interface SiteChrome {
  title: string;
  tagline?: string;
  /** <html lang> and dir. */
  lang: string;
  dir: "ltr" | "rtl";
  locale: string;
  baseUrl: string;
  /** Home of the current locale. */
  homeHref: string;
  /** URLs of the theme assets (theme-assets/<id>.css|js). */
  assets: { css: string; js: string };
  favicon?: string;
  navbar: {
    title?: string;
    logo?: { src: string; srcDark?: string; alt: string; href: string; target?: string };
    items: ResolvedNavItem[];
    hideOnScroll?: boolean;
  };
  footer: { style: "light" | "dark"; columns: FooterColumn[]; copyrightHtml?: string; logo?: { src: string; alt: string; href?: string } } | null;
  announcement: { id: string; html: string; backgroundColor?: string; textColor?: string; closeable: boolean } | null;
  colorMode: { defaultMode: "light" | "dark"; disableSwitch: boolean; respectPrefersColorScheme: boolean };
  search: { enabled: boolean; indexUrl: string; pageUrl: string };
  sidebarHideable: boolean;
  strings: ThemeStrings;
}

export interface PageHead {
  /** Full <title>. */
  title: string;
  description?: string;
  keywords?: string[];
  /** Absolute canonical URL. */
  canonical?: string;
  /** Absolute social image URL. */
  image?: string;
  noIndex: boolean;
  ogType: "website" | "article";
  alternates: { hreflang: string; href: string }[];
  meta?: { name?: string; property?: string; content: string }[];
  /** The page contains ```mermaid diagrams (client loads mermaid lazily). */
  hasMermaid: boolean;
}

export interface SidebarView {
  items: ResolvedSidebarItem[];
  /** Permalink of the current page (active item, expanded categories). */
  activeHref: string;
}

export interface Crumb {
  label: string;
  href?: string;
}

export interface PagerLink {
  title: string;
  permalink: string;
}

export interface TocItemView {
  id: string;
  text: string;
  level: number;
}

export interface BaseProps {
  site: SiteChrome;
  head: PageHead;
  /** Site path of the page (baseUrl included). */
  path: string;
  kind: RouteKind;
  /** Sidebar shown in the mobile menu (doc pages). */
  mobileSidebar?: SidebarView | null;
  children?: ReactNode;
}

export interface DocTemplateProps {
  site: SiteChrome;
  title: string;
  /** False when the Markdown starts with its own `# Title` or hide_title is set. */
  showTitle: boolean;
  html: string;
  toc: TocItemView[];
  hideToc: boolean;
  breadcrumbs: Crumb[];
  sidebar: SidebarView | null;
  prev?: PagerLink;
  next?: PagerLink;
  tags: { label: string; href: string }[];
  editUrl?: string;
  lastUpdate?: { date?: string; dateLabel?: string; author?: string };
  banner?: { kind: "unreleased" | "unmaintained"; versionLabel: string; latestHref?: string };
  versionBadge?: string;
  unlisted: boolean;
}

export interface DocIndexTemplateProps {
  site: SiteChrome;
  title: string;
  description?: string;
  cards: DocCard[];
  breadcrumbs: Crumb[];
  sidebar: SidebarView | null;
  prev?: PagerLink;
  next?: PagerLink;
}

export interface TagsListTemplateProps {
  site: SiteChrome;
  title: string;
  tags: { label: string; href: string; count: number }[];
  sidebar: SidebarView | null;
}

export interface TagTemplateProps {
  site: SiteChrome;
  title: string;
  label: string;
  items: { title: string; href: string; description?: string }[];
  allTagsHref: string;
  sidebar: SidebarView | null;
}

export interface AuthorView {
  name: string;
  title?: string;
  url?: string;
  imageUrl?: string;
}

export interface BlogPostCard {
  title: string;
  href: string;
  /** ISO date (YYYY-MM-DD). */
  date?: string;
  dateLabel?: string;
  readingTime?: number;
  authors: AuthorView[];
  tags: { label: string; href: string }[];
  /** Excerpt (before <!-- truncate -->) or full body. */
  html: string;
  truncated: boolean;
}

export interface BlogListTemplateProps {
  site: SiteChrome;
  title: string;
  description?: string;
  /** Heading shown above the list (tag pages). */
  heading?: string;
  posts: BlogPostCard[];
  pagination: { page: number; totalPages: number; prev?: string; next?: string };
  recent: { title: string; href: string }[];
  allTagsHref?: string;
}

export interface BlogPostTemplateProps {
  site: SiteChrome;
  post: BlogPostCard;
  toc: TocItemView[];
  hideToc: boolean;
  prev?: PagerLink;
  next?: PagerLink;
  recent: { title: string; href: string }[];
  unlisted: boolean;
}

export interface PageTemplateProps {
  site: SiteChrome;
  title: string;
  showTitle: boolean;
  html: string;
  toc: TocItemView[];
  hideToc: boolean;
  unlisted: boolean;
}

export interface SearchTemplateProps {
  site: SiteChrome;
  title: string;
}

export interface NotFoundTemplateProps {
  site: SiteChrome;
  title: string;
}

/** Redirect pages are complete documents (no base layout). */
export interface RedirectTemplateProps {
  to: string;
  /** Absolute target URL (canonical). */
  canonical: string;
  title: string;
  lang: string;
}

export interface ThemeTemplates {
  base: ComponentType<BaseProps>;
  doc: ComponentType<DocTemplateProps>;
  docIndex: ComponentType<DocIndexTemplateProps>;
  blogList: ComponentType<BlogListTemplateProps>;
  blogPost: ComponentType<BlogPostTemplateProps>;
  page: ComponentType<PageTemplateProps>;
  notFound: ComponentType<NotFoundTemplateProps>;
  search: ComponentType<SearchTemplateProps>;
  redirect: ComponentType<RedirectTemplateProps>;
  /** Optional: docs tags pages. Fall back to `page` with generated HTML. */
  tagsList?: ComponentType<TagsListTemplateProps>;
  tag?: ComponentType<TagTemplateProps>;
}

export interface ThemeManifest {
  id: string;
  version: string;
  name: string;
  description?: string;
  /** Published as theme-assets/<id>.css. */
  cssText: string;
  /** Published as theme-assets/<id>.js (vanilla, deferred). */
  clientJs: string;
  /** Inline <head> script (no-flash color mode…). Keep it tiny. */
  headScript?: string;
  templates: ThemeTemplates;
  /**
   * CSS for the project's appearance (config/appearance: accent, grays,
   * radius, fonts, code theme) — appended to the theme stylesheet by the
   * publisher (src/extensions/publish.ts). Receives the EXPLICIT values
   * only; return "" to ignore appearance. Built-ins: docsAppearanceCss.
   */
  appearanceCss?: (appearance: Partial<SiteAppearance>) => string;
  /** Default appearance values of this theme (under the project's own). */
  appearanceDefaults?: Partial<SiteAppearance>;
}

// ─── MDX components (rendered at build time to static HTML) ─────────────

export type JsxValue = string | number | boolean | null | JsxValue[] | { [key: string]: JsxValue };

export interface JsxAttr {
  /** Parsed value; `true` for a bare attribute. */
  value: JsxValue | undefined;
  /** Source text of the value (for messages). */
  source: string;
  /** The value is a `{expression}` we could not parse as a literal. */
  unsupported?: boolean;
}

export type MdxNode =
  | { type: "markdown"; text: string; line: number }
  | { type: "directive"; name: string; title?: string; children: MdxNode[]; line: number }
  | {
      type: "component";
      name: string;
      attrs: Record<string, JsxAttr>;
      children: MdxNode[];
      /** Source of the opening tag (messages, inert rendering). */
      raw: string;
      selfClosing: boolean;
      line: number;
    }
  | { type: "truncate"; line: number };

export type MdxComponentNode = Extract<MdxNode, { type: "component" }>;

export interface MarkdownIssue {
  rule: "unsupported-mdx" | "broken-link" | "broken-image" | "mdx-import" | "markdown";
  message: string;
  line?: number;
}

export interface DocCard {
  title: string;
  href: string;
  description?: string;
  kind: "doc" | "category" | "link";
  /** Number of items of a category card. */
  count?: number;
}

/** Theme strings the Markdown output needs (admonition titles, copy button…). */
export type MarkdownStrings = Record<string, string>;

export interface MdxRenderApi {
  /** Renders child nodes (Markdown, directives, components) to HTML. */
  renderChildren(nodes: MdxNode[]): string;
  /** Renders a Markdown string (block level). */
  renderMarkdown(text: string): string;
  /** Renders a Markdown string inline (no wrapping <p>). */
  renderInline(text: string): string;
  /** Renders a code block exactly like a fenced one. */
  renderCode(code: string, info: string): string;
  /** Reports a problem (shown by build warnings / lint). */
  report(issue: MarkdownIssue): void;
  /** Deterministic id unique in the document (tabs, details…). */
  uniqueId(prefix: string): string;
  /** Cards of the current category (DocCardList). */
  docCards?: DocCard[];
  strings: MarkdownStrings;
  /** Marks the page as needing the mermaid runtime. */
  useMermaid(): void;
}

export type MdxBlockRenderer = (node: MdxComponentNode, api: MdxRenderApi) => string;

export interface MdxComponentDef {
  /** "block": `<Name>` on its own line(s), children parsed as MDX. "inline": inside a paragraph. */
  kind: "block" | "inline";
  render?: MdxBlockRenderer;
  /** Inline components: replacement for the opening / closing tag. */
  inline?: (closing: boolean, attrs: Record<string, string | true>) => string;
  /** Child-only element handled by its parent (TabItem, summary): no standalone rendering. */
  childOf?: string[];
}



// ─── Hooks (plugin registry) ─────────────────────────────────────────────

export interface DocPage {
  id: string;
  version: string;
  locale: string;
  path: string;
  frontMatter: Record<string, unknown>;
  body: string;
  [key: string]: unknown;
}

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

export type DocActionHandler<K extends DocActionName> = (ctx: OpsContextLike, payload: DocActionPayloads[K]) => void | Promise<void>;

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


// ─── AI tools ────────────────────────────────────────────────────────────

export type JsonSchema = {
  type?: string | string[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: readonly unknown[];
  additionalProperties?: boolean | JsonSchema;
  default?: unknown;
  minimum?: number;
  maximum?: number;
};

export interface AiTool<I = Record<string, unknown>> {
  name: string;
  description: string;
  inputSchema: JsonSchema & { type: "object" };
  mutating: boolean;
  handler(ctx: OpsContext, input: I): Promise<unknown> | unknown;
}

// ─── Extension definitions ───────────────────────────────────────────────

export type ExtensionKind = "theme" | "component" | "module";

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

export type MdxComponentInput = MdxBlockRenderer | MdxComponentDef;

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

// Admin part of a module (admin only; i18n namespace = module id).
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

// ─── Ops (a curated subset of src/ops; every op takes the context first) ─

export interface SiteConfigLite {
  title: string;
  tagline?: string;
  url: string;
  baseUrl: string;
  i18n: { defaultLocale: string; locales: string[] };
  theme?: { id: string; options?: Record<string, unknown> };
}

export interface RuntimeOps {
  getSiteConfig(ctx: OpsContext): SiteConfigLite;
  listDocs(ctx: OpsContext, opts?: { version?: string; locale?: string }): unknown[];
  getDoc(ctx: OpsContext, ref: string, opts?: { version?: string; locale?: string }): unknown;
  searchDocs(ctx: OpsContext, query: string, opts?: Record<string, unknown>): unknown;
  getModuleConfig<T = unknown>(ctx: OpsContext, id: string): T | undefined;
  setModuleConfig(ctx: OpsContext, id: string, value: unknown): Promise<unknown>;
  isModuleEnabled(ctx: Pick<OpsContext, "store">, id: string): boolean;
  getAppearance(ctx: OpsContext): { appearance: SiteAppearance; explicit: Partial<SiteAppearance>; theme: string };
  listExtensions(ctx: OpsContext, opts?: { kind?: ExtensionKind }): unknown[];
}

// ─── Value exports (keep in lockstep with public/runtime/agentdoc-runtime.js) ─

export declare const apiVersion: string;
export declare const minApiVersion: string;
export declare function defineTheme(def: ThemeDefinition): ThemeDefinition;
export declare function defineComponents(def: ComponentDefinition): ComponentDefinition;
export declare function defineModule(def: ModuleDefinition): ModuleDefinition;
export declare const ops: RuntimeOps;

export declare function addFilter<K extends DocFilterName>(hook: K, fn: DocFilterHandler<K>, priority?: number): () => void;
export declare function addFilter<T = unknown>(hook: string, fn: (value: T, ...args: unknown[]) => T | Promise<T>, priority?: number): () => void;
export declare function removeFilter<T = unknown>(hook: string, fn: (value: T, ...args: unknown[]) => T | Promise<T>): void;
export declare function applyFilters<T>(hook: string, value: T, ...args: unknown[]): Promise<T>;
export declare function addAction(hook: string, fn: (...args: never[]) => void | Promise<void>, priority?: number): () => void;
export declare function removeAction(hook: string, fn: (...args: never[]) => void | Promise<void>): void;
export declare function doAction(hook: string, ...args: unknown[]): Promise<void>;
export declare function registerAiTool(tool: AiTool): () => void;
export declare function registerMdxComponent(name: string, def: MdxComponentInput): () => void;
export declare function listMdxComponents(): string[];

export declare function escapeHtml(value: string): string;
export declare function escapeAttr(value: string): string;
export declare function isSafeUrl(url: string, allowDataImage?: boolean): boolean;
export declare function attrString(attrs: Record<string, JsxAttr>, name: string): string | undefined;
export declare function attrBool(attrs: Record<string, JsxAttr>, name: string): boolean;
export declare function parseLiteral(source: string): { ok: true; value: JsxValue } | { ok: false };
export declare function renderToHtml(element: ReactElement): string;
export declare function renderAdmonition(type: string, titleHtml: string | undefined, bodyHtml: string, strings?: Record<string, string>): string;
export declare function renderDocCards(cards: DocCard[], strings?: Record<string, string>): string;

export declare function Head(props: { site: SiteChrome; head: PageHead; headScript?: string }): ReactElement;
export declare function RawHtml(props: { html: string; as?: string; className?: string; id?: string }): ReactElement;
export declare function RedirectDocument(props: RedirectTemplateProps): ReactElement;
export declare function TocList(props: { items: TocItemView[]; className?: string }): ReactNode;
export declare function tocTree(items: TocItemView[]): (TocItemView & { children: unknown[] })[];
export declare function htmlAttrs(site: SiteChrome): Record<string, string>;
export declare function t(site: SiteChrome, key: string, values?: Record<string, string | number>): string;
export declare function normalizeHref(href: string): string;
export declare function containsActive(item: ResolvedSidebarItem, active: string): boolean;
export declare const isExternalHref: (href: string) => boolean;
export declare function builtinTheme(id: "default" | "minimal"): { cssText: string; clientJs: string; headScript?: string; templates: ThemeTemplates; appearanceCss?: (appearance: Partial<SiteAppearance>) => string };
export declare function listThemes(): { id: string; name: string; version: string; description?: string }[];

export declare function docsAppearanceCss(a: Partial<SiteAppearance>): string;
export declare function accentColors(accent: string, darkBg?: string): {
  scale: Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, string>;
  light: { primary: string; dark: string; light: string; soft: string; highlight: string };
  dark: { primary: string; dark: string; light: string; soft: string; highlight: string };
};
export declare function generateScale(hex: string): Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, string>;
export declare function contrastRatio(a: string, b: string): number;
export declare function foregroundOn(bg: string, dark?: string): string;
export declare function findFont(id: string | undefined): { id: string; label: string; family: string; google?: string; kind: "sans" | "serif" | "mono" };
export declare function googleFontsHref(ids: (string | undefined)[]): string | null;

// ─── Admin only (undefined in the CLI: use them in admin pages only) ────

export declare function useOps(): OpsContext;
export declare function useCan(action: string): boolean;
export declare function useDocsData(): { ctx: OpsContext; user: DocUser; revision: number };
export declare function useSiteConfig(): { data: SiteConfigLite | undefined; error: Error | null };
export declare function useModuleConfig<T = unknown>(id: string): T | undefined;
export declare function useAppearance(): SiteAppearance | undefined;
export declare function runOp<T>(work: () => Promise<T> | T, opts?: { success?: string; quiet?: boolean }): Promise<T | undefined>;
export declare const Button: ComponentType<Record<string, unknown> & { variant?: "primary" | "secondary" | "ghost" | "danger" | "outline"; size?: "xs" | "sm" | "md"; children?: ReactNode; onClick?: () => void; disabled?: boolean; type?: "button" | "submit" }>;
export declare const IconButton: ComponentType<Record<string, unknown> & { label: string; children?: ReactNode; onClick?: () => void }>;
export declare const Input: ComponentType<Record<string, unknown> & { value?: string; onChange?: (e: { target: { value: string } }) => void; placeholder?: string }>;
export declare const Textarea: ComponentType<Record<string, unknown> & { value?: string; onChange?: (e: { target: { value: string } }) => void; rows?: number }>;
export declare const Select: ComponentType<Record<string, unknown> & { value?: string; options: { value: string; label: string }[]; onChange?: (e: { target: { value: string } }) => void }>;
export declare const Label: ComponentType<{ children: ReactNode; htmlFor?: string; className?: string; hint?: ReactNode }>;
export declare const FormField: ComponentType<{ label?: ReactNode; htmlFor?: string; error?: ReactNode; help?: ReactNode; children: ReactNode; className?: string }>;
export declare const FieldRow: ComponentType<{ label: ReactNode; help?: ReactNode; children: ReactNode; className?: string }>;
export declare const SectionCard: ComponentType<{ title: ReactNode; description?: ReactNode; children: ReactNode; actions?: ReactNode }>;
export declare const Note: ComponentType<{ tone?: "info" | "success" | "warning" | "danger"; title?: ReactNode; children: ReactNode; className?: string }>;
export declare const Checkbox: ComponentType<Record<string, unknown> & { checked?: boolean; label?: ReactNode; onChange?: (e: { target: { checked: boolean } }) => void }>;
export declare const Switch: ComponentType<{ checked: boolean; onChange(checked: boolean): void; label?: ReactNode; disabled?: boolean; size?: "sm" | "md"; className?: string; id?: string }>;
export declare const Modal: ComponentType<{ open: boolean; onClose(): void; title?: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: string }>;
export declare const Card: ComponentType<{ title?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; padded?: boolean }>;
export declare const Badge: ComponentType<{ children: ReactNode; color?: string; className?: string; dot?: boolean }>;
export declare const Spinner: ComponentType<{ className?: string; size?: "sm" | "md" | "lg" }>;
export declare const EmptyState: ComponentType<{ icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }>;
export declare const PageHeader: ComponentType<{ title: ReactNode; icon?: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode }>;
export declare const Markdown: ComponentType<{ children?: string; source?: string; className?: string }>;
export declare function confirmDialog(opts: { title: string; description?: ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean }): Promise<boolean>;
export declare const toast: { success(message: string): void; error(message: string): void; info(message: string): void };
export declare function cn(...classes: unknown[]): string;
export declare const i18n: { language: string; t(key: string, options?: Record<string, unknown>): string };
export declare function addBundles(namespace: string, bundles: { en: Record<string, unknown>; fr?: Record<string, unknown> }): void;
export declare function activeLocale(): "en" | "fr";
