// Theme contract (CLAUDE.md "Publish contract").
//
// A theme is a manifest of React templates rendered with
// renderToStaticMarkup, plus a CSS string and a tiny vanilla client
// script. Templates receive SERIALIZABLE props only — everything is
// resolved by the publisher (src/publish/render.tsx) beforehand: URLs
// include the baseUrl, Markdown is already HTML, strings are translated.
// Zero framework JS reaches the reader.

import type { ComponentType, ReactNode } from "react";
import type { ResolvedSidebarItem } from "../core/types";
import type { RouteKind } from "../core/project";
import type { DocCard } from "../publish/markdown/types";
import type { SiteAppearance } from "../appearance/types";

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
