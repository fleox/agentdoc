// Project lint: links, anchors, images, sidebars, front matter, titles,
// routes, MDX subset, translations, freshness and the style guide. Pure
// read — every issue points at a file (+ line when known).

import { serializeFrontMatter, validateBlogFrontMatter, validateDocFrontMatter } from "../core/frontMatter";
import { modelRouteSet, resolveDocLink } from "../core/links";
import { extractLinks, fencedLines, isImageLink, splitHref } from "../core/markdownScan";
import { isMdxParsed, scanUnsupportedMdx } from "../core/mdx";
import type { ProjectModel, ResolvedDoc } from "../core/project";
import { blogFolder, pagesFolder, relativePath, splitDocPath } from "../core/routes";
import type { LintIssue, LintSeverity, SiteConfig } from "../core/types";
import { assertCan, type OpsContext } from "./context";
import type { LintOptions, LintReport } from "./contract";
import { referencedAssetPaths } from "./assets";
import { blogOf, getPage, localeCodes, modelFor, pagesOf, scope, siteOf, versionNames } from "./helpers";

export const LINT_RULES: { id: string; severity: LintSeverity; description: string }[] = [
  { id: "broken-link", severity: "error", description: "A link points to a doc file, page or route that does not exist." },
  { id: "broken-anchor", severity: "warning", description: "A link's #anchor is not a heading of the target page." },
  { id: "missing-image", severity: "error", description: "An image or file reference points to an asset that does not exist." },
  { id: "orphan-page", severity: "warning", description: "A published doc that no sidebar shows." },
  { id: "front-matter", severity: "error", description: "Front matter is not valid YAML or a known key has the wrong type." },
  { id: "duplicate-title", severity: "warning", description: "Several docs share the same title." },
  { id: "duplicate-route", severity: "error", description: "Two pages resolve to the same URL, or two docs to the same id." },
  { id: "unsupported-mdx", severity: "warning", description: "MDX imports / exports or JSX components AgentDoc renders as inert text." },
  { id: "stale-translation", severity: "warning", description: "The source doc changed since this translation was made." },
  { id: "missing-translation", severity: "info", description: "A doc has no translation in this locale (the default-locale page is shown)." },
  { id: "stale-page", severity: "info", description: "A doc was not updated for longer than styleGuide.staleAfterDays." },
  { id: "style", severity: "warning", description: "Style guide: forbidden terms, title length, required description." },
  { id: "sidebar", severity: "warning", description: "Sidebar or category configuration problems (unknown doc ids, empty categories…)." },
];

const SEVERITY_RANK: Record<LintSeverity, number> = { error: 0, warning: 1, info: 2 };

/** File line where the body starts, for a page written with `frontMatter`. */
function bodyOffset(fm: Record<string, unknown>): number {
  const yaml = serializeFrontMatter(fm);
  if (!yaml && !Object.keys(fm).length) return 0;
  return yaml.split("\n").length - 1 + 2;
}

function keyLine(fm: Record<string, unknown>, key: string): number | undefined {
  const lines = serializeFrontMatter(fm).split("\n");
  const i = lines.findIndex((l) => l.startsWith(`${key}:`));
  return i === -1 ? undefined : i + 2;
}

interface Ctx {
  issues: LintIssue[];
  seen: Set<string>;
  rules: Set<string> | null;
  site: SiteConfig;
  assetPaths: Set<string>;
  now: number;
  store: OpsContext["store"];
  /** Routes of EVERY version × locale (built on first need): an absolute link
   *  from the "next" docs to a released version's URL is not broken. */
  siteRoutes: () => Set<string>;
}

function add(c: Ctx, issue: LintIssue): void {
  if (c.rules && !c.rules.has(issue.rule)) return;
  const key = `${issue.rule}|${issue.file ?? ""}|${issue.line ?? ""}|${issue.message}`;
  if (c.seen.has(key)) return;
  c.seen.add(key);
  c.issues.push(issue);
}

function suggestDoc(model: ProjectModel, from: ResolvedDoc, href: string): { description: string; patch: { find: string; replace: string } } | undefined {
  const { path, hash } = splitHref(href);
  const base = path.split("/").pop()!.replace(/\.mdx?$/i, "").toLowerCase();
  const candidates = model.docs.filter((d) => d.path.split("/").pop()!.replace(/\.mdx?$/i, "").replace(/^\d+[-_.\s]+/, "").toLowerCase() === base.replace(/^\d+[-_.\s]+/, ""));
  if (candidates.length !== 1) return undefined;
  const rel = relativePath(splitDocPath(from.path).dir, candidates[0].path);
  return { description: `Did you mean ${candidates[0].filePath}?`, patch: { find: `](${href})`, replace: `](${rel}${hash})` } };
}

function lintDocContent(c: Ctx, model: ProjectModel, doc: ResolvedDoc): void {
  const page = getPage(c.store, doc.storeId);
  if (!page) return;
  const fm = (page.frontMatter ?? {}) as Record<string, unknown>;
  const file = doc.filePath;
  const offset = bodyOffset(fm);
  const fmError = (page as unknown as { frontMatterError?: { message: string; line?: number } }).frontMatterError;
  if (fmError) add(c, { rule: "front-matter", severity: "error", message: `Invalid front matter: ${fmError.message}`, file, ...(fmError.line ? { line: fmError.line } : {}), docId: doc.storeId });
  for (const i of validateDocFrontMatter(fm)) add(c, { rule: "front-matter", severity: i.severity, message: i.message, file, ...(keyLine(fm, i.key) ? { line: keyLine(fm, i.key) } : {}), docId: doc.storeId });

  const assetExists = (p: string) => c.assetPaths.has(p);
  const body = page.body ?? "";
  for (const link of extractLinks(body)) {
    let r = resolveDocLink(model, doc, link.href, { assetExists });
    if (r.broken && r.kind === "route") r = resolveDocLink(model, doc, link.href, { assetExists, knownRoutes: c.siteRoutes() });
    const line = link.line + offset;
    if (isImageLink(link) || r.kind === "asset") {
      if (r.broken) add(c, { rule: "missing-image", severity: "error", message: `${isImageLink(link) ? "Image" : "File"} not found: ${link.href}${r.assetPath ? ` (${r.assetPath})` : ""}.`, file, line, docId: doc.storeId });
      continue;
    }
    if (r.broken) {
      const fix = r.kind === "doc" ? suggestDoc(model, doc, link.href) : undefined;
      add(c, { rule: "broken-link", severity: "error", message: `Broken link: ${link.href}.`, file, line, docId: doc.storeId, ...(fix ? { fix } : {}) });
    } else if (r.anchorMissing) {
      add(c, { rule: "broken-anchor", severity: "warning", message: `Anchor #${r.anchor} not found in ${r.docId ? (model.docsById.get(r.docId)?.filePath ?? r.docId) : "the target page"}.`, file, line, docId: doc.storeId });
    }
  }

  for (const m of scanUnsupportedMdx(body, { expressions: isMdxParsed(file, (c.site.extra?.markdown as { format?: unknown } | undefined)?.format) })) add(c, { rule: "unsupported-mdx", severity: "warning", message: m.message, file, line: m.line + offset, docId: doc.storeId });

  const guide = c.site.styleGuide;
  if (guide?.staleAfterDays && guide.staleAfterDays > 0) {
    const last = fm.last_update && typeof fm.last_update === "object" && typeof (fm.last_update as { date?: unknown }).date === "string" ? Date.parse((fm.last_update as { date: string }).date) : page.updatedAt;
    if (last && c.now - last > guide.staleAfterDays * 86_400_000) {
      add(c, { rule: "stale-page", severity: "info", message: `Not updated for ${Math.floor((c.now - last) / 86_400_000)} days (limit ${guide.staleAfterDays}).`, file, docId: doc.storeId });
    }
  }
  if (guide?.forbiddenTerms?.length) {
    const lines = body.split("\n");
    const fenced = fencedLines(lines);
    for (const { term, replacement } of guide.forbiddenTerms) {
      if (!term) continue;
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=$|[^\\p{L}\\p{N}])`, "iu");
      const check = (text: string, line?: number) => {
        const m = re.exec(text);
        if (!m) return;
        add(c, {
          rule: "style",
          severity: "warning",
          message: `Forbidden term "${m[2]}"${replacement ? ` — use "${replacement}"` : ""}.`,
          file,
          ...(line ? { line } : {}),
          docId: doc.storeId,
          ...(replacement ? { fix: { description: `Replace with "${replacement}"`, patch: { find: m[2], replace: replacement } } } : {}),
        });
      };
      check(doc.title, keyLine(fm, "title"));
      lines.forEach((l, i) => !fenced[i] && check(l.replace(/`[^`]*`/g, ""), i + 1 + offset));
    }
  }
  if (guide?.maxTitleLength && doc.title.length > guide.maxTitleLength) {
    add(c, { rule: "style", severity: "warning", message: `Title is ${doc.title.length} characters (max ${guide.maxTitleLength}).`, file, ...(keyLine(fm, "title") ? { line: keyLine(fm, "title") } : {}), docId: doc.storeId });
  }
  if (guide?.requireDescription && typeof fm.description !== "string") {
    add(c, { rule: "style", severity: "warning", message: "Missing description in the front matter.", file, line: 1, docId: doc.storeId });
  }
}

function lintModel(c: Ctx, model: ProjectModel): number {
  let count = 0;
  const titles = new Map<string, ResolvedDoc>();
  for (const doc of model.docs) {
    if (doc.fallback) {
      add(c, { rule: "missing-translation", severity: "info", message: `No ${model.locale.code} translation of ${doc.filePath}.`, file: doc.filePath, docId: doc.storeId });
      continue;
    }
    count++;
    lintDocContent(c, model, doc);
    if (doc.translationStale) add(c, { rule: "stale-translation", severity: "warning", message: `The source of this translation changed since it was translated.`, file: doc.filePath, docId: doc.storeId });
    if (!doc.draft && !doc.unlisted && !doc.sidebarId && doc.frontMatter?.displayed_sidebar !== null && Object.keys(model.sidebars).length) {
      add(c, { rule: "orphan-page", severity: "warning", message: `${doc.docId} is published but no sidebar contains it.`, file: doc.filePath, docId: doc.storeId });
    }
    if (!doc.draft) {
      const key = doc.title.trim().toLowerCase();
      const first = titles.get(key);
      if (first) add(c, { rule: "duplicate-title", severity: "warning", message: `Same title as ${first.filePath}: "${doc.title}".`, file: doc.filePath, docId: doc.storeId });
      else titles.set(key, doc);
    }
  }
  for (const w of model.warnings) {
    if (/^Duplicate (route|doc id)/.test(w)) add(c, { rule: "duplicate-route", severity: "error", message: w, file: /\(([^ )]+\.mdx?)/.exec(w)?.[1] });
    else if (/sidebar|category|Category|Autogenerated|displayed_sidebar|pagination_/.test(w)) add(c, { rule: "sidebar", severity: "warning", message: w, file: /^([^:]+\.mdx?):/.exec(w)?.[1] });
  }
  return count;
}

export function lintProject(ctx: OpsContext, opts: LintOptions = {}): LintReport {
  assertCan(ctx, "docs.read");
  const site = siteOf(ctx.store);
  let allRoutes: Set<string> | null = null;
  const c: Ctx = {
    issues: [],
    seen: new Set(),
    rules: opts.rules?.length ? new Set(opts.rules) : null,
    site,
    assetPaths: new Set((ctx.store.list("assets") as unknown as { path: string }[]).map((a) => a.path)),
    now: ctx.now(),
    store: ctx.store,
    siteRoutes: () => {
      if (!allRoutes) {
        allRoutes = new Set();
        for (const v of versionNames(ctx.store)) for (const l of localeCodes(ctx.store)) for (const r of modelRouteSet(modelFor(ctx.store, v, l))) allRoutes.add(r);
      }
      return allRoutes;
    },
  };
  let docs = 0;
  const pairs: [string, string][] = [];
  if (opts.all) {
    for (const v of versionNames(ctx.store)) for (const l of localeCodes(ctx.store)) pairs.push([v, l]);
  } else {
    const { version, locale } = scope(ctx.store, opts);
    pairs.push([version, locale]);
  }
  for (const [v, l] of pairs) docs += lintModel(c, modelFor(ctx.store, v, l));

  // Blog posts and pages (default locale run, or --all).
  const def = site.i18n.defaultLocale;
  const lintSimple = (kind: "blog" | "page", items: { id: string; locale: string; path: string; frontMatter: Record<string, unknown>; body: string; frontMatterError?: { message: string; line?: number } }[]) => {
    for (const item of items) {
      if (!opts.all && item.locale !== (opts.locale ?? def)) continue;
      const file = `${kind === "blog" ? blogFolder(item.locale, def) : pagesFolder(item.locale, def)}/${item.path}`;
      const offset = bodyOffset(item.frontMatter ?? {});
      if (item.frontMatterError) add(c, { rule: "front-matter", severity: "error", message: `Invalid front matter: ${item.frontMatterError.message}`, file, ...(item.frontMatterError.line ? { line: item.frontMatterError.line } : {}), docId: item.id });
      if (kind === "blog") for (const i of validateBlogFrontMatter(item.frontMatter ?? {})) add(c, { rule: "front-matter", severity: "error", message: i.message, file, docId: item.id });
      for (const ref of referencedAssetPaths(item.body ?? "", file, site.baseUrl)) {
        if (!c.assetPaths.has(ref.path)) add(c, { rule: "missing-image", severity: "error", message: `File not found: ${ref.path}.`, file, line: ref.line + offset, docId: item.id });
      }
      for (const m of scanUnsupportedMdx(item.body ?? "", { expressions: isMdxParsed(file, (c.site.extra?.markdown as { format?: unknown } | undefined)?.format) })) add(c, { rule: "unsupported-mdx", severity: "warning", message: m.message, file, line: m.line + offset, docId: item.id });
    }
  };
  if (!opts.version || opts.version === "current" || opts.all) {
    lintSimple("blog", blogOf(ctx.store) as never);
    lintSimple("page", pagesOf(ctx.store) as never);
  }

  const min = opts.minSeverity ? SEVERITY_RANK[opts.minSeverity] : 2;
  const issues = c.issues
    .filter((i) => SEVERITY_RANK[i.severity] <= min)
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || (a.file ?? "").localeCompare(b.file ?? "") || (a.line ?? 0) - (b.line ?? 0));
  return {
    issues,
    stats: {
      docs,
      errors: issues.filter((i) => i.severity === "error").length,
      warnings: issues.filter((i) => i.severity === "warning").length,
      infos: issues.filter((i) => i.severity === "info").length,
    },
  };
}
