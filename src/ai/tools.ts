// The AI tool catalog — declared ONCE here (CLAUDE.md rule 4). The MCP
// server (agent/mcp/), the in-admin assistant and `agentdoc tools list|call`
// all expose exactly this list. Handlers call src/ops/ only, so roles and
// validation apply to agents too.
//
// Results are JSON-able and kept compact (bodies only where asked for,
// lists capped) so they fit a model's context.

import type { DocPage, LintSeverity } from "../core/types";
import { OpsError, type OpsContext } from "../ops/context";
import type { DocDetails, DocSummary, PublishTarget, SetCategoryInput } from "../ops/contract";
import { listAssets } from "../ops/assets";
import { createBlogPost, listBlogPosts, updateBlogPost } from "../ops/blog";
import { listCategories, setCategory } from "../ops/categories";
import { createDoc, deleteDoc, getDoc, listDocs, moveDoc, reorderDocs, searchDocs, updateDoc } from "../ops/docs";
import { lintProject } from "../ops/lint";
import { listLocales, saveTranslation, translationStatus } from "../ops/locales";
import { createPage, listPages, updatePage } from "../ops/pages";
import { buildSite, publishSite } from "../ops/publish";
import { addRedirect, listRedirects } from "../ops/redirects";
import { getResolvedSidebars, getSidebars, setSidebars } from "../ops/sidebars";
import { getSiteConfig, updateSiteConfig } from "../ops/site";
import { getStats } from "../ops/stats";
import { createVersion, listVersions } from "../ops/versions";
import { CUSTOMIZE_TOOLS } from "./customizeTools";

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
  // Writes data or files (the assistant asks for confirmation, MCP annotates it).
  mutating: boolean;
  handler(ctx: OpsContext, input: I): Promise<unknown> | unknown;
}

// ─── Publish target (set by the front door) ─────────────────────────────

// publish_site needs a place to upload to. The front door that knows the
// hosting (CLI session, admin) installs a resolver; without one the tool
// explains how to publish instead.
export type PublishTargetResolver = (ctx: OpsContext) => Promise<PublishTarget | null> | PublishTarget | null;
let publishTargetResolver: PublishTargetResolver | null = null;

export function setPublishTargetResolver(resolver: PublishTargetResolver | null): void {
  publishTargetResolver = resolver;
}

// ─── Shared schema fragments ────────────────────────────────────────────

const versionProp: JsonSchema = { type: "string", description: 'Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions).' };
const localeProp: JsonSchema = { type: "string", description: "Locale code (default: the site's default locale, see list_locales)." };
const refProp: JsonSchema = {
  type: "string",
  description: 'The doc: its doc id ("guides/install"), project path ("docs/guides/01-install.md"), permalink ("/docs/guides/install") or store id — all returned by list_docs / search_docs.',
};
const frontMatterProp: JsonSchema = {
  type: "object",
  description:
    "Docusaurus front matter keys: title, description, sidebar_label, sidebar_position, slug, tags, keywords, draft, unlisted, hide_table_of_contents, pagination_prev / pagination_next… Unknown keys are kept verbatim.",
  additionalProperties: true,
};
const bodyProp: JsonSchema = {
  type: "string",
  description:
    "Markdown body WITHOUT the front matter block. Start sections at ## (the title is the H1). Admonitions: :::note|tip|info|warning|danger [Title] … :::. Code fences with a language and optional title=\"file.ts\". Link other docs by relative .md path (../guides/install.md). Allowed components: <Tabs>/<TabItem>, <details>, <DocCardList />, ```mermaid fences. No import lines or other JSX.",
};

function str(input: Record<string, unknown>, key: string, required = true): string {
  const v = input[key];
  if (typeof v === "string" && v.trim()) return v.trim();
  if (required) throw new OpsError("validation", `Missing "${key}".`);
  return "";
}

function optStr(input: Record<string, unknown>, key: string): string | undefined {
  const v = input[key];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function optNum(input: Record<string, unknown>, key: string): number | undefined {
  const v = input[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function optObj(input: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const v = input[key];
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

function refOpts(input: Record<string, unknown>): { version?: string; locale?: string } {
  const version = optStr(input, "version");
  const locale = optStr(input, "locale");
  return { ...(version ? { version } : {}), ...(locale ? { locale } : {}) };
}

function cap<T>(list: T[], limit: number | undefined, fallback = 200): { items: T[]; total: number; truncated: boolean } {
  const n = Math.max(1, Math.min(limit ?? fallback, 2000));
  return { items: list.slice(0, n), total: list.length, truncated: list.length > n };
}

// ─── Compact renderings ─────────────────────────────────────────────────

export function summarizeDoc(d: DocSummary): Record<string, unknown> {
  return {
    ref: d.docId,
    storeId: d.storeId,
    title: d.title,
    permalink: d.permalink,
    filePath: d.filePath,
    ...(d.sidebarPosition !== undefined ? { sidebarPosition: d.sidebarPosition } : {}),
    ...(d.description ? { description: d.description } : {}),
    ...(d.draft ? { draft: true } : {}),
    ...(d.unlisted ? { unlisted: true } : {}),
    words: d.words,
    updatedAt: new Date(d.updatedAt).toISOString(),
  };
}

export function docDetails(d: DocDetails, opts: { body?: boolean } = {}): Record<string, unknown> {
  const page: DocPage = d.page;
  return {
    ref: d.docId,
    storeId: d.storeId,
    version: d.version,
    locale: d.locale,
    title: d.title,
    permalink: d.permalink,
    filePath: d.filePath,
    format: page.format,
    frontMatter: page.frontMatter,
    ...(opts.body === false ? {} : { body: page.body }),
    headings: d.resolved.toc.map((h) => ({ level: h.level, text: h.text, id: h.id })),
    sidebarId: d.resolved.sidebarId ?? null,
    breadcrumbs: d.resolved.breadcrumbs.map((b) => b.label),
    prev: d.resolved.prev ?? null,
    next: d.resolved.next ?? null,
    inboundLinks: d.inboundLinks,
    ...(page.translatedFrom ? { translatedFrom: page.translatedFrom, translationStale: d.resolved.translationStale === true } : {}),
    words: d.words,
    updatedAt: new Date(d.updatedAt).toISOString(),
  };
}

function writeResult(d: DocDetails): Record<string, unknown> {
  const { prev: _prev, next: _next, ...rest } = docDetails(d, { body: false });
  void _prev;
  void _next;
  return rest;
}

// Site path of a route → the file buildSite emits for it.
export function routeFileCandidates(route: string, baseUrl = "/"): string[] {
  const clean = (p: string) => p.replace(/^\/+/, "").replace(/\/+$/, "");
  const path = clean(route.split(/[?#]/)[0]);
  const base = clean(baseUrl);
  const withoutBase = base && (path === base || path.startsWith(`${base}/`)) ? clean(path.slice(base.length)) : path;
  const out: string[] = [];
  for (const p of [path, withoutBase]) {
    if (/\.html?$/.test(p)) out.push(p);
    else {
      out.push(p ? `${p}/index.html` : "index.html");
      if (p) out.push(`${p}.html`);
    }
  }
  return [...new Set(out)];
}

const decoder = new TextDecoder();

// ─── Catalog ────────────────────────────────────────────────────────────

export const AI_TOOLS: AiTool[] = [
  // ── Site ──
  {
    name: "get_site_config",
    description:
      "Read the site configuration: title, url / baseUrl, docs routeBasePath, i18n, navbar, footer, blog, theme, llms.txt, and the STYLE GUIDE (styleGuide: tone notes, forbidden terms, title length, required description). Call it before writing so new pages follow the site's conventions.",
    inputSchema: { type: "object", properties: {} },
    mutating: false,
    handler: (ctx) => getSiteConfig(ctx),
  },
  {
    name: "update_site_config",
    description:
      'Patch the site configuration (deep merge; a key set to null resets it to the default). E.g. { "tagline": "…" }, { "navbar": { "items": [...] } }, { "styleGuide": { "forbiddenTerms": [{ "term": "simply" }] } }. Changes every page on the next publish: confirm with the user first.',
    inputSchema: { type: "object", properties: { patch: { type: "object", description: "Partial SiteConfig.", additionalProperties: true } }, required: ["patch"] },
    mutating: true,
    handler: (ctx, input) => updateSiteConfig(ctx, optObj(input, "patch") ?? {}),
  },
  {
    name: "get_stats",
    description: "Counts of the project: docs, words, versions, locales, blog posts, pages, assets, and when the site was last published.",
    inputSchema: { type: "object", properties: {} },
    mutating: false,
    handler: (ctx) => {
      const s = getStats(ctx);
      return { ...s, ...(s.lastPublishedAt ? { lastPublishedAt: new Date(s.lastPublishedAt).toISOString() } : {}) };
    },
  },

  // ── Docs ──
  {
    name: "list_docs",
    description:
      "List the docs of one version × locale (default: current version, default locale) with ref (doc id), title, permalink, file path, sidebar position, draft flag and word count. Filter by folder (dir) or a substring (query). Use it to understand the structure before adding or moving pages.",
    inputSchema: {
      type: "object",
      properties: {
        dir: { type: "string", description: 'Only docs under this folder, relative to the docs folder ("guides").' },
        query: { type: "string", description: "Substring matched on title, id and path." },
        includeDrafts: { type: "boolean", description: "Include draft docs (default true)." },
        version: versionProp,
        locale: localeProp,
        limit: { type: "integer", description: "Maximum docs returned (default 200).", minimum: 1 },
      },
    },
    mutating: false,
    handler: (ctx, input) => {
      const docs = listDocs(ctx, {
        ...refOpts(input),
        ...(optStr(input, "dir") ? { dir: optStr(input, "dir") } : {}),
        ...(optStr(input, "query") ? { query: optStr(input, "query") } : {}),
        ...(typeof input.includeDrafts === "boolean" ? { includeDrafts: input.includeDrafts } : {}),
      });
      const { items, total, truncated } = cap(docs, optNum(input, "limit"));
      return { total, truncated, docs: items.map(summarizeDoc) };
    },
  },
  {
    name: "get_doc",
    description:
      "Read one doc: front matter, Markdown body, permalink, headings (with anchor ids for #links), sidebar, breadcrumbs, prev / next and the inbound links (docs that link to it). Read a doc before updating it.",
    inputSchema: { type: "object", properties: { ref: refProp, version: versionProp, locale: localeProp }, required: ["ref"] },
    mutating: false,
    handler: (ctx, input) => docDetails(getDoc(ctx, str(input, "ref"), refOpts(input))),
  },
  {
    name: "search_docs",
    description: "Full-text search over the docs (title, headings, body) of one version × locale. Returns ranked hits with an excerpt. Search before creating a page to avoid duplicates.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Words to search for." }, limit: { type: "integer", description: "Maximum hits (default 20).", minimum: 1 }, version: versionProp, locale: localeProp },
      required: ["query"],
    },
    mutating: false,
    handler: (ctx, input) => ({ hits: searchDocs(ctx, str(input, "query"), { ...refOpts(input), limit: optNum(input, "limit") ?? 20 }) }),
  },
  {
    name: "create_doc",
    description:
      'Create a doc page. path is relative to the docs folder ("guides/install.md"; ".md" added when missing; number prefixes like "01-" order files). Give a title (written to front matter), a one-sentence description and the Markdown body. Fails with "conflict" when the file exists — then use update_doc.',
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: 'Path relative to the docs folder, e.g. "guides/install.md".' },
        title: { type: "string", description: "Page title (front matter title, also the H1)." },
        frontMatter: frontMatterProp,
        body: bodyProp,
        format: { type: "string", enum: ["md", "mdx"], description: "File format (default md; mdx only when using components such as Tabs)." },
        version: versionProp,
        locale: localeProp,
      },
      required: ["path"],
    },
    mutating: true,
    handler: async (ctx, input) =>
      writeResult(
        await createDoc(ctx, {
          path: str(input, "path"),
          ...refOpts(input),
          ...(optStr(input, "title") ? { title: optStr(input, "title") } : {}),
          ...(optObj(input, "frontMatter") ? { frontMatter: optObj(input, "frontMatter") } : {}),
          ...(typeof input.body === "string" ? { body: input.body } : {}),
          ...(input.format === "md" || input.format === "mdx" ? { format: input.format } : {}),
        }),
      ),
  },
  {
    name: "update_doc",
    description:
      "Update a doc: patch its front matter (a key set to null removes it; replaceFrontMatter: true replaces the whole block) and / or replace its body. Read it with get_doc first and send the COMPLETE new body — there is no partial body edit.",
    inputSchema: {
      type: "object",
      properties: {
        ref: refProp,
        frontMatter: frontMatterProp,
        body: bodyProp,
        replaceFrontMatter: { type: "boolean", description: "Replace the front matter instead of patching it." },
        version: versionProp,
        locale: localeProp,
      },
      required: ["ref"],
    },
    mutating: true,
    handler: async (ctx, input) =>
      writeResult(
        await updateDoc(
          ctx,
          str(input, "ref"),
          {
            ...(optObj(input, "frontMatter") ? { frontMatter: optObj(input, "frontMatter") } : {}),
            ...(typeof input.body === "string" ? { body: input.body } : {}),
            ...(input.replaceFrontMatter === true ? { replaceFrontMatter: true } : {}),
          },
          refOpts(input),
        ),
      ),
  },
  {
    name: "move_doc",
    description:
      "Move / rename a doc to a new path (relative to the docs folder). By default rewrites every inbound relative link, adds a redirect from the old URL and moves its translations. Site-wide change: show the user the plan first.",
    inputSchema: {
      type: "object",
      properties: {
        ref: refProp,
        newPath: { type: "string", description: 'New path relative to the docs folder, e.g. "reference/cli.md".' },
        rewriteLinks: { type: "boolean", description: "Rewrite links in other docs (default true)." },
        redirect: { type: "boolean", description: "Add a redirect from the old URL (default true)." },
        withTranslations: { type: "boolean", description: "Move the translations too (default true)." },
        version: versionProp,
        locale: localeProp,
      },
      required: ["ref", "newPath"],
    },
    mutating: true,
    handler: (ctx, input) =>
      moveDoc(ctx, str(input, "ref"), str(input, "newPath"), {
        ...refOpts(input),
        ...(typeof input.rewriteLinks === "boolean" ? { rewriteLinks: input.rewriteLinks } : {}),
        ...(typeof input.redirect === "boolean" ? { redirect: input.redirect } : {}),
        ...(typeof input.withTranslations === "boolean" ? { withTranslations: input.withTranslations } : {}),
      }),
  },
  {
    name: "delete_doc",
    description:
      "Delete a doc file. Check its inboundLinks with get_doc first (they will break) and pass redirectTo (a site path or another doc's permalink) to keep the old URL working. Destructive: confirm with the user.",
    inputSchema: {
      type: "object",
      properties: { ref: refProp, redirectTo: { type: "string", description: "Redirect the old URL to this site path." }, version: versionProp, locale: localeProp },
      required: ["ref"],
    },
    mutating: true,
    handler: (ctx, input) => deleteDoc(ctx, str(input, "ref"), { ...refOpts(input), ...(optStr(input, "redirectTo") ? { redirectTo: optStr(input, "redirectTo") } : {}) }),
  },
  {
    name: "reorder_docs",
    description:
      "Set the order of the docs of one folder in the autogenerated sidebar: writes sidebar_position 1..n in the given order (only the docs whose position changes are rewritten).",
    inputSchema: {
      type: "object",
      properties: {
        dir: { type: "string", description: 'Folder relative to the docs folder ("" = the root).' },
        orderedPaths: { type: "array", items: { type: "string" }, description: "Doc paths (relative to the docs folder) in the wanted order." },
        version: versionProp,
        locale: localeProp,
      },
      required: ["orderedPaths"],
    },
    mutating: true,
    handler: (ctx, input) => reorderDocs(ctx, typeof input.dir === "string" ? input.dir : "", (input.orderedPaths as unknown[]).map(String), refOpts(input)),
  },

  // ── Structure ──
  {
    name: "list_categories",
    description: "List the docs folders' category metadata (_category_.json): label, position, collapsed, link (doc or generated index), description.",
    inputSchema: { type: "object", properties: { version: versionProp, locale: localeProp } },
    mutating: false,
    handler: (ctx, input) => ({ categories: listCategories(ctx, refOpts(input)) }),
  },
  {
    name: "set_category",
    description:
      'Create or update a folder\'s _category_.json (label, position, collapsed, collapsible, description, link). link: { "type": "generated-index", "title"?, "description"? } gives the category its own index page; { "type": "doc", "id": "<doc id>" } makes a doc its landing page.',
    inputSchema: {
      type: "object",
      properties: {
        dir: { type: "string", description: 'Folder relative to the docs folder ("guides").' },
        label: { type: "string" },
        position: { type: "number" },
        collapsed: { type: "boolean" },
        collapsible: { type: "boolean" },
        description: { type: "string" },
        link: { type: ["object", "null"], description: "Category link, or null to remove it.", additionalProperties: true },
        version: versionProp,
        locale: localeProp,
      },
      required: ["dir"],
    },
    mutating: true,
    handler: (ctx, input) => {
      const { dir, version, locale, ...rest } = input;
      void version;
      void locale;
      return setCategory(ctx, { ...(rest as Record<string, unknown>), dir: String(dir), ...refOpts(input) } as SetCategoryInput);
    },
  },
  {
    name: "get_sidebars",
    description:
      'Read the sidebars of a version as written in sidebars.json (Docusaurus shape: autogenerated / doc / category / link items). resolved: true returns them expanded (labels and hrefs, what readers see).',
    inputSchema: { type: "object", properties: { version: versionProp, locale: localeProp, resolved: { type: "boolean", description: "Return the resolved tree instead of the file content." } } },
    mutating: false,
    handler: (ctx, input) => (input.resolved === true ? { resolved: getResolvedSidebars(ctx, refOpts(input)) } : getSidebars(ctx, optStr(input, "version"))),
  },
  {
    name: "set_sidebars",
    description:
      'Replace the sidebars of a version (sidebars.json). Docusaurus shape: { "<sidebarId>": [ { "type": "autogenerated", "dirName": "." } | "doc-id" | { "type": "category", "label": "…", "items": [...] } | { "type": "link", "label": "…", "href": "…" } ] }. Prefer autogenerated sidebars + _category_.json; read get_sidebars first.',
    inputSchema: {
      type: "object",
      properties: { version: versionProp, sidebars: { type: "object", description: "Sidebar id → items.", additionalProperties: true } },
      required: ["sidebars"],
    },
    mutating: true,
    handler: (ctx, input) => setSidebars(ctx, optStr(input, "version") ?? "current", optObj(input, "sidebars") as never),
  },

  // ── Versions & locales ──
  {
    name: "list_versions",
    description: 'List the docs versions ("current" = the working copy in docs/, then released versions newest first) with label, URL path and banner.',
    inputSchema: { type: "object", properties: {} },
    mutating: false,
    handler: (ctx) => ({ versions: listVersions(ctx) }),
  },
  {
    name: "create_version",
    description:
      'Release a version: snapshot the current docs and sidebars as version <name> (versioned_docs/version-<name>, versions.json), like `docusaurus docs:version`. The new version becomes the default one readers see. Site-wide: confirm with the user first.',
    inputSchema: { type: "object", properties: { name: { type: "string", description: 'Version name, e.g. "2.0".' }, label: { type: "string", description: "Display label." } }, required: ["name"] },
    mutating: true,
    handler: (ctx, input) => createVersion(ctx, str(input, "name"), optStr(input, "label") ? { label: optStr(input, "label") } : {}),
  },
  {
    name: "list_locales",
    description: "List the site's locales (code, label, direction). The first / default locale is the source of every translation.",
    inputSchema: { type: "object", properties: {} },
    mutating: false,
    handler: (ctx) => ({ locales: listLocales(ctx), defaultLocale: getSiteConfig(ctx).i18n.defaultLocale }),
  },
  {
    name: "translation_status",
    description:
      'Translation coverage of a locale: for each source doc, "missing" (no translation), "stale" (the source changed since it was translated) or "upToDate". Work through missing and stale docs with get_doc (source) + save_translation.',
    inputSchema: { type: "object", properties: { locale: { type: "string", description: "Target locale code." }, version: versionProp, onlyPending: { type: "boolean", description: "Only missing and stale docs." } }, required: ["locale"] },
    mutating: false,
    handler: (ctx, input) => {
      const all = translationStatus(ctx, str(input, "locale"), optStr(input, "version") ? { version: optStr(input, "version") } : {});
      const count = (s: string) => all.filter((e) => e.status === s).length;
      return {
        locale: str(input, "locale"),
        summary: { total: all.length, missing: count("missing"), stale: count("stale"), upToDate: count("upToDate") },
        entries: input.onlyPending === true ? all.filter((e) => e.status !== "upToDate") : all,
      };
    },
  },
  {
    name: "save_translation",
    description:
      "Save the translation of a source doc into a locale (creates or replaces i18n/<locale>/…/<path>, records the source hash so staleness is tracked). Translate the title and description too; keep code blocks, link targets, anchors and front matter keys unchanged.",
    inputSchema: {
      type: "object",
      properties: {
        source: { ...refProp, description: "The SOURCE doc (default locale): doc id, path, permalink or store id." },
        locale: { type: "string", description: "Target locale code." },
        title: { type: "string", description: "Translated title." },
        frontMatter: { ...frontMatterProp, description: "Translated front matter values (description, sidebar_label…)." },
        body: { ...bodyProp, description: "The translated Markdown body." },
        version: versionProp,
      },
      required: ["source", "locale", "body"],
    },
    mutating: true,
    handler: async (ctx, input) =>
      writeResult(
        await saveTranslation(ctx, {
          source: str(input, "source"),
          locale: str(input, "locale"),
          body: String(input.body),
          ...(optStr(input, "version") ? { version: optStr(input, "version") } : {}),
          ...(optStr(input, "title") ? { title: optStr(input, "title") } : {}),
          ...(optObj(input, "frontMatter") ? { frontMatter: optObj(input, "frontMatter") } : {}),
        }),
      ),
  },

  // ── Blog & pages ──
  {
    name: "list_blog_posts",
    description: "List blog posts (newest first) with id, title, date, authors, tags and draft flag.",
    inputSchema: { type: "object", properties: { locale: localeProp, includeDrafts: { type: "boolean" }, limit: { type: "integer", minimum: 1 } } },
    mutating: false,
    handler: (ctx, input) => {
      const posts = listBlogPosts(ctx, { ...(optStr(input, "locale") ? { locale: optStr(input, "locale") } : {}), ...(typeof input.includeDrafts === "boolean" ? { includeDrafts: input.includeDrafts } : {}) });
      const { items, total, truncated } = cap(posts, optNum(input, "limit"), 50);
      return {
        total,
        truncated,
        posts: items.map((p) => ({ id: p.id, path: p.path, title: p.frontMatter.title, date: p.frontMatter.date, authors: p.frontMatter.authors, tags: p.frontMatter.tags, ...(p.frontMatter.draft ? { draft: true } : {}) })),
      };
    },
  },
  {
    name: "create_blog_post",
    description: "Create a blog post (blog/<date>-<slug>.md). Put a <!-- truncate --> line after the intro paragraph so the list shows an excerpt. authors are ids from blog/authors.yml.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: 'URL slug, e.g. "release-1-0".' },
        title: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD (default: today)." },
        authors: { type: "array", items: { type: "string" } },
        tags: { type: "array", items: { type: "string" } },
        body: bodyProp,
        frontMatter: frontMatterProp,
        locale: localeProp,
      },
      required: ["slug", "title", "body"],
    },
    mutating: true,
    handler: (ctx, input) =>
      createBlogPost(ctx, {
        slug: str(input, "slug"),
        title: str(input, "title"),
        body: String(input.body ?? ""),
        ...(optStr(input, "date") ? { date: optStr(input, "date") } : {}),
        ...(Array.isArray(input.authors) ? { authors: input.authors.map(String) } : {}),
        ...(Array.isArray(input.tags) ? { tags: input.tags.map(String) } : {}),
        ...(optObj(input, "frontMatter") ? { frontMatter: optObj(input, "frontMatter") } : {}),
        ...(optStr(input, "locale") ? { locale: optStr(input, "locale") } : {}),
      }),
  },
  {
    name: "update_blog_post",
    description: "Update a blog post: patch its front matter (null removes a key) and / or replace its body.",
    inputSchema: { type: "object", properties: { ref: { type: "string", description: "Post id or path (list_blog_posts)." }, frontMatter: frontMatterProp, body: bodyProp, locale: localeProp }, required: ["ref"] },
    mutating: true,
    handler: (ctx, input) =>
      updateBlogPost(
        ctx,
        str(input, "ref"),
        { ...(optObj(input, "frontMatter") ? { frontMatter: optObj(input, "frontMatter") } : {}), ...(typeof input.body === "string" ? { body: input.body } : {}) },
        optStr(input, "locale") ? { locale: optStr(input, "locale") } : {},
      ),
  },
  {
    name: "list_pages",
    description: "List the standalone Markdown pages (src/pages/*.md: home, about, changelog…) with id, path and title.",
    inputSchema: { type: "object", properties: { locale: localeProp } },
    mutating: false,
    handler: (ctx, input) => ({ pages: listPages(ctx, optStr(input, "locale") ? { locale: optStr(input, "locale") } : {}).map((p) => ({ id: p.id, path: p.path, title: p.frontMatter.title, format: p.format })) }),
  },
  {
    name: "create_page",
    description: 'Create a standalone Markdown page in src/pages/ (path "about.md" → /about). Not part of any sidebar.',
    inputSchema: { type: "object", properties: { path: { type: "string" }, title: { type: "string" }, body: bodyProp, frontMatter: frontMatterProp, locale: localeProp }, required: ["path", "body"] },
    mutating: true,
    handler: (ctx, input) =>
      createPage(ctx, {
        path: str(input, "path"),
        body: String(input.body ?? ""),
        ...(optStr(input, "title") ? { title: optStr(input, "title") } : {}),
        ...(optObj(input, "frontMatter") ? { frontMatter: optObj(input, "frontMatter") } : {}),
        ...(optStr(input, "locale") ? { locale: optStr(input, "locale") } : {}),
      }),
  },
  {
    name: "update_page",
    description: "Update a standalone page: patch its front matter and / or replace its body.",
    inputSchema: { type: "object", properties: { ref: { type: "string", description: "Page id or path." }, frontMatter: frontMatterProp, body: bodyProp, locale: localeProp }, required: ["ref"] },
    mutating: true,
    handler: (ctx, input) =>
      updatePage(
        ctx,
        str(input, "ref"),
        { ...(optObj(input, "frontMatter") ? { frontMatter: optObj(input, "frontMatter") } : {}), ...(typeof input.body === "string" ? { body: input.body } : {}) },
        optStr(input, "locale") ? { locale: optStr(input, "locale") } : {},
      ),
  },

  // ── Assets & redirects ──
  {
    name: "list_assets",
    description: 'List static files (images, downloads) with project path, MIME type and size. Reference an image from a doc by a relative path or by its site path ("/img/logo.svg" for static/img/logo.svg).',
    inputSchema: { type: "object", properties: { prefix: { type: "string", description: 'Only paths starting with this ("static/img/").' }, limit: { type: "integer", minimum: 1 } } },
    mutating: false,
    handler: (ctx, input) => {
      const { items, total, truncated } = cap(listAssets(ctx, optStr(input, "prefix") ? { prefix: optStr(input, "prefix") } : {}), optNum(input, "limit"));
      return { total, truncated, assets: items.map((a) => ({ id: a.id, path: a.path, mime: a.mime, size: a.size })) };
    },
  },
  {
    name: "list_redirects",
    description: "List the redirects (old site path → new path or URL), including those added automatically when docs moved.",
    inputSchema: { type: "object", properties: {} },
    mutating: false,
    handler: (ctx) => ({ redirects: listRedirects(ctx) }),
  },
  {
    name: "add_redirect",
    description: 'Add a redirect from an old site path ("/old/page") to a new site path or absolute URL. Published as a small HTML page with a canonical link.',
    inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" }, reason: { type: "string" } }, required: ["from", "to"] },
    mutating: true,
    handler: (ctx, input) => addRedirect(ctx, { from: str(input, "from"), to: str(input, "to"), ...(optStr(input, "reason") ? { reason: optStr(input, "reason") } : {}) }),
  },

  // ── Quality & publishing ──
  {
    name: "lint_docs",
    description:
      "Check the docs: broken links and anchors, missing images, front matter problems, duplicate titles / routes, orphan pages, unsupported MDX, stale or missing translations, style guide violations. Each issue has a rule, severity, file, line and often a fix. ALWAYS run it after writing and before publishing; fix every error.",
    inputSchema: {
      type: "object",
      properties: {
        all: { type: "boolean", description: "Every version and locale (default: current version, default locale)." },
        rules: { type: "array", items: { type: "string" }, description: "Only these rules." },
        minSeverity: { type: "string", enum: ["error", "warning", "info"], description: "Drop issues below this severity (default info)." },
        version: versionProp,
        locale: localeProp,
        limit: { type: "integer", description: "Maximum issues returned (default 200).", minimum: 1 },
      },
    },
    mutating: false,
    handler: (ctx, input) => {
      const report = lintProject(ctx, {
        ...refOpts(input),
        ...(input.all === true ? { all: true } : {}),
        ...(Array.isArray(input.rules) ? { rules: input.rules.map(String) } : {}),
        ...(typeof input.minSeverity === "string" ? { minSeverity: input.minSeverity as LintSeverity } : {}),
      });
      const { items, total, truncated } = cap(report.issues, optNum(input, "limit"));
      return { stats: report.stats, total, truncated, issues: items };
    },
  },
  {
    name: "build_preview",
    description:
      'Render ONE page exactly as it will be published and return its HTML (route = site path like "/docs/guides/install", or ref = a doc). Use it to check how Markdown, admonitions, tabs and code blocks render. Nothing is uploaded.',
    inputSchema: {
      type: "object",
      properties: {
        route: { type: "string", description: "Site path of the page." },
        ref: { ...refProp, description: "A doc instead of a route." },
        version: versionProp,
        locale: localeProp,
        maxChars: { type: "integer", description: "Truncate the HTML (default 60000).", minimum: 1000 },
      },
    },
    mutating: false,
    handler: async (ctx, input) => {
      let route = optStr(input, "route");
      if (!route) {
        const ref = optStr(input, "ref");
        if (!ref) throw new OpsError("validation", 'Give "route" or "ref".');
        route = getDoc(ctx, ref, refOpts(input)).permalink;
      }
      const site = getSiteConfig(ctx);
      const build = await buildSite(ctx, { only: [route], ...(optStr(input, "version") ? { versions: [optStr(input, "version")!] } : {}), ...(optStr(input, "locale") ? { locales: [optStr(input, "locale")!] } : {}) });
      const file = routeFileCandidates(route, site.baseUrl).find((f) => build.files.has(f));
      if (!file) throw new OpsError("notFound", `No page is published at ${route}.`, { routes: build.routes.slice(0, 20).map((r) => r.path) });
      const raw = build.files.get(file)!;
      const html = typeof raw === "string" ? raw : decoder.decode(raw);
      const max = optNum(input, "maxChars") ?? 60000;
      return { route, file, html: html.length > max ? `${html.slice(0, max)}\n<!-- truncated: ${html.length - max} more characters -->` : html, warnings: build.warnings };
    },
  },
  {
    name: "publish_site",
    description:
      "Build the whole site and publish it to the site's hosting. By DEFAULT it is a dry run returning the plan (files to upload, unchanged, to delete) — show it to the user, and only after they agree call again with confirm: true. Run lint_docs first: publishing is refused while lint reports errors unless allowLintErrors: true.",
    inputSchema: {
      type: "object",
      properties: {
        confirm: { type: "boolean", description: "Actually publish (default false = plan only)." },
        force: { type: "boolean", description: "Re-upload every file, ignoring the unchanged-file cache." },
        allowLintErrors: { type: "boolean", description: "Publish even when lint reports errors." },
      },
    },
    mutating: true,
    handler: async (ctx, input) => {
      const confirm = input.confirm === true;
      const lint = lintProject(ctx, { minSeverity: "error" });
      if (confirm && lint.stats.errors > 0 && input.allowLintErrors !== true) {
        throw new OpsError("validation", `Lint reports ${lint.stats.errors} error(s): fix them (lint_docs) or pass allowLintErrors: true.`, { issues: lint.issues.slice(0, 20) });
      }
      const target = publishTargetResolver ? await publishTargetResolver(ctx) : null;
      if (!target) throw new OpsError("invalid", "No hosting is configured for this site: publish from the CLI (`agentdoc publish --out <dir>`) or configure a hosting target first.");
      const report = await publishSite(ctx, target, { dryRun: !confirm, ...(input.force === true ? { force: true } : {}) });
      return {
        ...(confirm ? {} : { needsConfirmation: true }),
        lintErrors: lint.stats.errors,
        dryRun: report.dryRun,
        siteUrl: report.siteUrl ?? target.siteUrl ?? null,
        plan: { upload: report.plan.upload.length, uploadSample: report.plan.upload.slice(0, 30), unchanged: report.plan.skip, delete: report.plan.delete },
        uploaded: report.uploaded,
        deleted: report.deleted,
        failedDeletes: report.failedDeletes,
        warnings: report.warnings,
      };
    },
  },

  // ── Appearance & extensions (src/ai/customizeTools.ts) ──
  ...CUSTOMIZE_TOOLS,
];

// ─── Registry ───────────────────────────────────────────────────────────

const TOOL_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;
const extraTools = new Map<string, AiTool>();
const toolListeners = new Set<() => void>();

// Extension modules add tools (unregister with the returned function).
// They are mutating unless they say otherwise.
export function registerAiTool(tool: AiTool): () => void {
  if (!tool || typeof tool.name !== "string" || !TOOL_NAME_RE.test(tool.name)) throw new Error(`Invalid AI tool name "${String(tool?.name)}" (snake_case, ≤ 64 chars).`);
  if (typeof tool.handler !== "function") throw new Error(`AI tool "${tool.name}" needs a handler.`);
  if (!tool.inputSchema || tool.inputSchema.type !== "object") throw new Error(`AI tool "${tool.name}" needs an object inputSchema.`);
  if (AI_TOOLS.some((t) => t.name === tool.name) || extraTools.has(tool.name)) throw new Error(`AI tool "${tool.name}" already exists.`);
  extraTools.set(tool.name, { ...tool, mutating: tool.mutating !== false });
  for (const l of [...toolListeners]) l();
  return () => {
    if (extraTools.delete(tool.name)) for (const l of [...toolListeners]) l();
  };
}

// Built-in tools followed by the tools of loaded extension modules.
export function listAiTools(): AiTool[] {
  return extraTools.size ? [...AI_TOOLS, ...extraTools.values()] : AI_TOOLS;
}

export function subscribeAiTools(listener: () => void): () => void {
  toolListeners.add(listener);
  return () => toolListeners.delete(listener);
}

export function findTool(name: string): AiTool | undefined {
  return AI_TOOLS.find((t) => t.name === name) ?? extraTools.get(name);
}

function jsonTypeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

// Checks (and lightly coerces) a value against a tool schema fragment:
// types, enums, required keys, array items and nested objects. Numeric
// strings ("5") and "true" / "false" are coerced; anything else of the
// wrong shape is a validation error naming the path, so the model can
// correct itself.
export function checkToolInput(schema: JsonSchema, value: unknown, path: string): unknown {
  const types = schema.type === undefined ? [] : Array.isArray(schema.type) ? schema.type : [schema.type];
  let v = value;
  if (types.length && v !== null && v !== undefined) {
    const actual = jsonTypeOf(v);
    const accepts = (t: string) => t === actual || (t === "integer" && actual === "number" && Number.isInteger(v));
    if (!types.some(accepts)) {
      if ((types.includes("number") || types.includes("integer")) && typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) v = Number(v);
      else if (types.includes("boolean") && (v === "true" || v === "false")) v = v === "true";
      else
        throw new OpsError(
          "validation",
          `${path} must be ${types.map((t) => (t === "array" || t === "object" || t === "integer" ? `an ${t}` : `a ${t}`)).join(" or ")}, got ${actual === "array" || actual === "object" ? `an ${actual}` : `${actual} ${JSON.stringify(v)}`.slice(0, 80)}.`,
        );
    }
  }
  if (v === null || v === undefined) return v;
  if (schema.enum && !schema.enum.includes(v)) {
    throw new OpsError("validation", `${path} must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}, got ${JSON.stringify(v).slice(0, 80)}.`);
  }
  if (Array.isArray(v) && schema.items) {
    const items = schema.items;
    return v.map((item, i) => checkToolInput(items, item, `${path}[${i}]`));
  }
  if (jsonTypeOf(v) === "object" && (schema.properties || schema.required)) {
    const obj = { ...(v as Record<string, unknown>) };
    for (const key of schema.required ?? []) {
      if (obj[key] === undefined || obj[key] === null) throw new OpsError("validation", `${path}: missing required "${key}".`);
    }
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (obj[key] !== undefined) obj[key] = checkToolInput(sub, obj[key], `${path}.${key}`);
    }
    return obj;
  }
  return v;
}

// Runs a tool by name after checking the input against its JSON schema.
export async function callTool(ctx: OpsContext, name: string, input: unknown): Promise<unknown> {
  const tool = findTool(name);
  if (!tool) throw new OpsError("notFound", `Unknown tool "${name}". Tools: ${listAiTools().map((t) => t.name).join(", ")}.`);
  if (input !== undefined && input !== null && jsonTypeOf(input) !== "object") {
    throw new OpsError("validation", `${name}: the input must be a JSON object, got ${jsonTypeOf(input) === "array" ? "an array" : `a ${jsonTypeOf(input)}`}.`);
  }
  const raw = (input ?? {}) as Record<string, unknown>;
  for (const key of tool.inputSchema.required ?? []) {
    if (raw[key] === undefined || raw[key] === null) throw new OpsError("validation", `${name}: missing required "${key}".`);
  }
  const args = checkToolInput({ ...tool.inputSchema, required: [] }, raw, name) as Record<string, unknown>;
  return tool.handler(ctx, args);
}
