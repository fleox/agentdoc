// Shared input / output types of src/ops/ (CONTRACT — see CLAUDE.md
// "Ops contract"). Front doors (admin, CLI, MCP, AI tools) code against
// these. Owned by agent A; agent B owns the publish types at the end.
// Add optional fields rather than changing existing ones.

import type {
  CategoryMeta,
  DocFrontMatter,
  DocPage,
  LintIssue,
  LintSeverity,
  Redirect,
} from "../core/types";
import type { ResolvedDoc, RouteInfo } from "../core/project";

/** A doc reference: store id, doc id, project path ("docs/x.md") or permalink. */
export interface DocRefOptions {
  version?: string; // default: current
  locale?: string; // default: site default locale
}

export interface DocSummary {
  storeId: string;
  docId: string;
  version: string;
  locale: string;
  path: string;
  filePath: string;
  permalink: string;
  title: string;
  sidebarLabel: string;
  sidebarPosition?: number;
  description?: string;
  draft: boolean;
  unlisted: boolean;
  updatedAt: number;
  words: number;
}

export interface DocDetails extends DocSummary {
  page: DocPage;
  resolved: ResolvedDoc;
  /** Docs linking to this one (store ids). */
  inboundLinks: { storeId: string; title: string; count: number }[];
}

export interface ListDocsOptions extends DocRefOptions {
  dir?: string; // only under this docs-relative folder
  includeDrafts?: boolean; // default true
  query?: string; // substring on title / id / path
}

export interface CreateDocInput extends DocRefOptions {
  path: string; // docs-relative, ".md" added when missing
  title?: string; // written to front matter
  frontMatter?: DocFrontMatter;
  body?: string;
  format?: "md" | "mdx";
}

export interface UpdateDocInput {
  /** Patch: a key set to null removes it. */
  frontMatter?: Record<string, unknown>;
  body?: string;
  /** Replace the whole front matter instead of patching. */
  replaceFrontMatter?: boolean;
}

export interface MoveDocOptions {
  rewriteLinks?: boolean; // default true
  redirect?: boolean; // default true
  /** Move translations / other versions of the same path too. Default: translations yes, versions no. */
  withTranslations?: boolean;
}

export interface MoveDocResult {
  from: { storeId: string; permalink: string };
  to: { storeId: string; permalink: string };
  rewritten: { storeId: string; links: number }[];
  redirect?: Redirect;
}

export interface SearchHit {
  storeId: string;
  docId: string;
  title: string;
  permalink: string;
  score: number;
  excerpt: string;
}

export interface SetCategoryInput extends DocRefOptions, Partial<Omit<CategoryMeta, "id" | "version" | "locale" | "dir">> {
  dir: string;
}

export interface TranslationStatusEntry {
  docId: string;
  sourceStoreId: string;
  translationStoreId?: string;
  status: "missing" | "stale" | "upToDate";
}

export interface LintOptions extends DocRefOptions {
  rules?: string[];
  /** All versions / locales when true. */
  all?: boolean;
  minSeverity?: LintSeverity;
}

export interface LintReport {
  issues: LintIssue[];
  stats: { docs: number; errors: number; warnings: number; infos: number };
}

/** Project files as path → content (UTF-8 text or bytes). Paths relative to the project root, "/" separators. */
export type ProjectFiles = Map<string, string | Uint8Array>;

export interface ImportOptions {
  dryRun?: boolean;
  /** Replace existing content (default: refuse when the project is not empty). */
  overwrite?: boolean;
  /** Evaluated docusaurus.config / sidebars objects, when the caller (CLI) could evaluate the TS/JS files. */
  evaluated?: { config?: unknown; sidebars?: unknown };
}

export interface ImportReport {
  docs: number;
  categories: number;
  versions: string[];
  locales: string[];
  blog: number;
  pages: number;
  assets: number;
  sidebars: number;
  warnings: string[];
  /** Config keys we kept verbatim but do not model. */
  unmodeledConfig: string[];
  dryRun: boolean;
}

// ─── Publish (owned by agent B) ──────────────────────────────────────────

export interface BuildOptions {
  versions?: string[];
  locales?: string[];
  /** Only these routes (site paths) — preview. */
  only?: string[];
}

export interface SiteBuild {
  files: Map<string, string | Uint8Array>; // site path without leading slash ("guides/install/index.html")
  routes: RouteInfo[];
  warnings: string[];
}

export interface PublishOptions extends BuildOptions {
  dryRun?: boolean;
  /** Re-upload everything, ignoring the hash cache. */
  force?: boolean;
}

export interface PublishPlan {
  upload: string[];
  skip: number;
  delete: string[];
}

export interface PublishReport {
  plan: PublishPlan;
  uploaded: number;
  skipped: number;
  deleted: number;
  failedDeletes: string[];
  dryRun: boolean;
  warnings: string[];
  siteUrl?: string;
}

/** Where a build is published: the minimal subset of a StorageConnector. */
export interface PublishTarget {
  id: string; // connector id, informational
  siteUrl?: string;
  uploadMany(files: { path: string; content: string | Uint8Array }[]): Promise<void>;
  deleteMany(paths: string[]): Promise<{ failed: string[] }>;
  /**
   * Optional (agent B): applies buffered writes in one go — git hosts stage
   * every upload / delete of a publish and commit them here (one commit).
   * Called once by publishSite after all uploads and deletes.
   */
  flush?(): Promise<void>;
}
