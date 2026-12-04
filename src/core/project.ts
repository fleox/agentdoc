// ProjectModel: the resolved view of one version × locale of a docs
// project — doc ids, permalinks, titles, sidebars, prev / next, routes.
// Pure (no DOM, no store writes). Built by `buildProjectModel` from the
// raw store documents; shared by ops (getDoc, lint, move) and the
// publisher (src/publish/).
//
// CONTRACT (owned by agent A — see CLAUDE.md). Signatures are stable;
// add optional fields rather than changing existing ones.

import type {
  BlogAuthor,
  BlogPost,
  CategoryMeta,
  DocPage,
  LocaleDef,
  Redirect,
  ResolvedSidebarItem,
  SidebarsDoc,
  SiteConfig,
  StandalonePage,
  VersionDef,
} from "./types";

/** Raw documents a ProjectModel is built from (straight from the store collections). */
export interface ProjectSource {
  site: SiteConfig;
  docs: DocPage[];
  categories: CategoryMeta[];
  sidebars: SidebarsDoc[];
  versions: VersionDef[];
  locales: LocaleDef[];
  blog: BlogPost[];
  authors: BlogAuthor[];
  pages: StandalonePage[];
  redirects: Redirect[];
}

export interface TocItem {
  id: string; // heading anchor
  text: string; // plain text
  level: number; // 2..6
}

export interface ResolvedDoc {
  storeId: string;
  docId: string; // Docusaurus doc id ("guides/install")
  version: string;
  locale: string;
  path: string; // relative to the docs folder
  filePath: string; // project path ("docs/guides/01-install.md")
  permalink: string; // site path incl. baseUrl ("/docs/guides/install")
  title: string; // front matter title > first H1 > id
  sidebarLabel: string;
  description?: string;
  sidebarId?: string; // sidebar that contains it (displayed_sidebar wins)
  breadcrumbs: { label: string; href?: string }[];
  prev?: { title: string; permalink: string };
  next?: { title: string; permalink: string };
  toc: TocItem[];
  tags: { label: string; permalink: string }[];
  draft: boolean;
  unlisted: boolean;
  /** Translation of this doc is older than its source (non-default locales). */
  translationStale?: boolean;
  /** Falls back to the default-locale doc (no translation exists). */
  fallback?: boolean;
  editUrl?: string;
  lastUpdate?: { date?: string; author?: string };
}

export interface GeneratedIndexPage {
  permalink: string;
  title: string;
  description?: string;
  sidebarId: string;
  categoryLabel: string;
  items: ResolvedSidebarItem[]; // the category's children (cards)
  breadcrumbs: { label: string; href?: string }[];
  prev?: { title: string; permalink: string };
  next?: { title: string; permalink: string };
}

export type RouteKind = "doc" | "generatedIndex" | "tag" | "tagsList" | "blogList" | "blogPost" | "blogTag" | "page" | "search" | "redirect" | "notFound";

export interface RouteInfo {
  path: string; // site path incl. baseUrl, no trailing slash ("/" for the home)
  kind: RouteKind;
  version?: string;
  locale: string;
  ref?: string; // storeId of the doc / post / page, or the redirect target
  noIndex?: boolean;
}

export interface ProjectModel {
  site: SiteConfig;
  version: VersionDef;
  locale: LocaleDef;
  /** All versions / locales (for dropdowns). */
  versions: VersionDef[];
  locales: LocaleDef[];
  docs: ResolvedDoc[];
  docsById: Map<string, ResolvedDoc>; // by docId
  docsByStoreId: Map<string, ResolvedDoc>;
  sidebars: Record<string, ResolvedSidebarItem[]>;
  generatedIndexes: GeneratedIndexPage[];
  routes: RouteInfo[];
  /** Problems found while resolving (duplicate ids / routes, unknown doc ids in sidebars…). */
  warnings: string[];
}

/** Builds the model of one version × locale. Throws only on programmer errors; data problems go to `warnings`. */
export function buildProjectModel(source: ProjectSource, opts: { version: string; locale: string }): ProjectModel {
  void source;
  void opts;
  throw new Error("buildProjectModel: not implemented yet (agent A)");
}
