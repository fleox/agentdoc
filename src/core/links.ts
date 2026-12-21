// Link resolution over a ProjectModel: relative `.md` / `.mdx` links
// (Docusaurus resolves them against the linking file, then the docs
// root), site-absolute and page-relative URLs, assets, anchors — and the
// rewriting used by moveDoc. Pure. The publisher calls `resolveDocLink`
// to turn Markdown links into permalinks.

import type { ProjectModel, ResolvedDoc } from "./project";
import { extractLinks, isExternalHref, isImageLink, rewriteLinks, splitHref, type MarkdownLink } from "./markdownScan";
import { canonicalPath, joinUrl, normalizeBaseUrl, normalizeRelPath, relativePath, resolvePathname, splitDocPath, stripBaseUrl } from "./routes";

export type LinkKind = "external" | "anchor" | "doc" | "route" | "asset" | "empty";

export interface LinkResolution {
  /** Href to emit (a permalink for doc file links, the input otherwise). */
  href: string;
  /** The target does not exist (doc file, route or — with `assetExists` — asset). */
  broken: boolean;
  kind: LinkKind;
  /** Target doc (doc file links, routes of docs, same-page anchors). */
  docId?: string;
  storeId?: string;
  /** "#anchor" part, without "#". */
  anchor?: string;
  /** The anchor is not a heading id of the target doc. */
  anchorMissing?: boolean;
  /** Assets: project path of the file ("static/img/a.png", "docs/guides/img/a.png"). */
  assetPath?: string;
}

export interface ResolveLinkOptions {
  /** Checks an asset project path; without it assets are never reported broken. */
  assetExists?: (projectPath: string) => boolean;
  /** Extra known site paths (other versions / locales, static pages built elsewhere). */
  knownRoutes?: Set<string>;
}

type FromDoc = Pick<ResolvedDoc, "path" | "permalink" | "filePath"> & Partial<Pick<ResolvedDoc, "docId" | "anchors">>;

const DOC_FILE_RE = /\.mdx?$/i;
const FILE_EXT_RE = /\.[a-z0-9]{1,8}$/i;

function safeDecode(s: string): string {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

function docsFolderOf(from: FromDoc): string {
  return from.filePath.slice(0, from.filePath.length - from.path.length).replace(/\/$/, "");
}

/** Docs-relative path a `.md` link points to (null when it escapes the docs folder). Tries the linking file's dir, then the docs root. */
export function docLinkCandidates(fromPath: string, linkPath: string): string[] {
  const p = safeDecode(linkPath);
  if (p.startsWith("/")) {
    const n = normalizeRelPath(p);
    return n ? [n] : [];
  }
  const out: string[] = [];
  const { dir } = splitDocPath(fromPath);
  const rel = normalizeRelPath(dir ? `${dir}/${p}` : p);
  if (rel !== null) out.push(rel);
  const root = normalizeRelPath(p);
  if (root !== null && root !== rel) out.push(root);
  return out;
}

function routeSet(model: ProjectModel): Set<string> {
  const cache = routeCache.get(model);
  if (cache) return cache;
  const set = new Set(model.routes.map((r) => canonicalPath(r.path)));
  for (const d of model.docs) set.add(canonicalPath(d.permalink));
  routeCache.set(model, set);
  return set;
}
const routeCache = new WeakMap<ProjectModel, Set<string>>();

/** Every route of a model (pages, generated indexes, doc permalinks), canonical form. */
export function modelRouteSet(model: ProjectModel): Set<string> {
  return routeSet(model);
}

function docByPermalink(model: ProjectModel, path: string): ResolvedDoc | undefined {
  let map = permalinkCache.get(model);
  if (!map) {
    map = new Map(model.docs.map((d) => [canonicalPath(d.permalink), d]));
    permalinkCache.set(model, map);
  }
  return map.get(canonicalPath(path));
}
const permalinkCache = new WeakMap<ProjectModel, Map<string, ResolvedDoc>>();

function withAnchor(res: LinkResolution, target: ResolvedDoc | undefined, hash: string): LinkResolution {
  if (!hash || hash === "#") return res;
  const anchor = safeDecode(hash.slice(1));
  res.anchor = anchor;
  if (target?.anchors && !target.anchors.includes(anchor)) res.anchorMissing = true;
  return res;
}

/** Resolves a link written in `fromDoc`. Never throws. */
export function resolveDocLink(model: ProjectModel, fromDoc: FromDoc, href: string, opts: ResolveLinkOptions = {}): LinkResolution {
  const raw = (href ?? "").trim();
  if (!raw) return { href: raw, broken: false, kind: "empty" };
  if (isExternalHref(raw)) return { href: raw, broken: false, kind: "external" };
  const { path, query, hash } = splitHref(raw);
  if (!path) {
    const self = fromDoc.docId ? model.docsById.get(fromDoc.docId) : undefined;
    return withAnchor({ href: raw, broken: false, kind: "anchor", ...(self ? { docId: self.docId, storeId: self.storeId } : {}) }, self ?? (fromDoc.anchors ? (fromDoc as ResolvedDoc) : undefined), hash);
  }

  if (DOC_FILE_RE.test(path)) {
    const byPath = model.docsByPath ?? new Map(model.docs.map((d) => [d.path, d]));
    for (const candidate of docLinkCandidates(fromDoc.path, path)) {
      const target = byPath.get(candidate);
      if (target) return withAnchor({ href: target.permalink + query + hash, broken: false, kind: "doc", docId: target.docId, storeId: target.storeId }, target, hash);
    }
    return { href: raw, broken: true, kind: "doc" };
  }

  const baseUrl = normalizeBaseUrl(model.site.baseUrl);
  if (FILE_EXT_RE.test(path) && !/\.html?$/i.test(path)) {
    let assetPath: string | null;
    if (path.startsWith("/")) {
      const sitePath = stripBaseUrl(safeDecode(path), baseUrl) ?? safeDecode(path);
      assetPath = normalizeRelPath(`static/${sitePath}`);
    } else {
      const { dir } = splitDocPath(fromDoc.filePath);
      assetPath = normalizeRelPath(dir ? `${dir}/${safeDecode(path)}` : safeDecode(path));
    }
    const broken = assetPath === null || (opts.assetExists ? !opts.assetExists(assetPath) : false);
    return { href: raw, broken, kind: "asset", ...(assetPath ? { assetPath } : {}) };
  }

  // A site route: absolute (baseUrl added like Docusaurus' <Link>) or relative to the page URL.
  let sitePath: string;
  if (path.startsWith("/")) sitePath = baseUrl !== "/" && !path.startsWith(baseUrl) && path !== baseUrl.slice(0, -1) ? joinUrl(baseUrl, path) : path;
  else sitePath = resolvePathname(path, fromDoc.permalink);
  const canon = canonicalPath(sitePath);
  const target = docByPermalink(model, canon);
  const known = !!target || routeSet(model).has(canon) || !!opts.knownRoutes?.has(canon);
  return withAnchor({ href: raw, broken: !known, kind: "route", ...(target ? { docId: target.docId, storeId: target.storeId } : {}) }, target, hash);
}

/**
 * A relative `.md` link written in a blog post to another blog post (Docusaurus resolves
 * them against the blog folder). `fromPath` is the linking post's blog-relative path.
 * Returns the target permalink (+ query / hash), or undefined when it is not a blog post.
 */
export function resolveBlogPostLink(model: ProjectModel, fromPath: string, href: string): string | undefined {
  const { path, query, hash } = splitHref((href ?? "").trim());
  if (!path || !DOC_FILE_RE.test(path) || isExternalHref(path)) return undefined;
  const posts = model.blog ?? [];
  for (const candidate of docLinkCandidates(fromPath, path)) {
    const target = posts.find((p) => p.path === candidate);
    if (target) return target.permalink + query + hash;
  }
  return undefined;
}

/** Permalink of a doc id in this model (undefined when unknown). */
export function docPermalinkById(model: ProjectModel, docId: string): string | undefined {
  return model.docsById.get(docId)?.permalink;
}

/** Every link / image of a doc body with its resolution. */
export function resolveBodyLinks(model: ProjectModel, fromDoc: FromDoc, body: string, opts: ResolveLinkOptions = {}): { link: MarkdownLink; resolution: LinkResolution }[] {
  return extractLinks(body).map((link) => ({ link, resolution: resolveDocLink(model, fromDoc, link.href, opts) }));
}

/** Rewrites every relative `.md` link of a body to its permalink (publisher helper). Broken links are kept as written. */
export function rewriteDocLinksToPermalinks(model: ProjectModel, fromDoc: FromDoc, body: string): { body: string; broken: string[] } {
  const broken: string[] = [];
  const out = rewriteLinks(body, (link) => {
    if (isImageLink(link) || !DOC_FILE_RE.test(splitHref(link.href).path)) return null;
    const r = resolveDocLink(model, fromDoc, link.href);
    if (r.broken) {
      broken.push(link.href);
      return null;
    }
    return r.href;
  });
  return { body: out.body, broken };
}

// ─── Moves ──────────────────────────────────────────────────────────────

function keepStyle(original: string, next: string): string {
  // "./x.md" stays "./…", "x.md" stays without "./" when possible.
  if (!original.startsWith("./") && next.startsWith("./")) return next.slice(2);
  return next;
}

export interface MoveRewriteInput {
  /** Docs-relative path of the doc whose body is rewritten, before the move. */
  docPath: string;
  /** Its path after the move (= docPath unless it is the moved doc). */
  newDocPath?: string;
  /** Moved doc: old / new docs-relative paths. */
  movedFrom: string;
  movedTo: string;
  /** Old / new permalinks of the moved doc (site-absolute links are rewritten too). */
  oldPermalink?: string;
  newPermalink?: string;
  /** Docs-relative paths that existed before the move (to decide which candidate a link resolved to). */
  existing: Set<string>;
}

/**
 * Rewrites the links of one body after a doc move: links to the moved doc
 * follow it; when the body is the moved doc itself, its relative links
 * (docs and images) are re-based on its new folder.
 */
export function rewriteLinksForMove(body: string, input: MoveRewriteInput): { body: string; count: number } {
  const newDocPath = input.newDocPath ?? input.docPath;
  const selfMoved = newDocPath !== input.docPath;
  const newDir = splitDocPath(newDocPath).dir;
  return rewriteLinks(body, (link) => {
    if (isExternalHref(link.href)) return null;
    const { path, query, hash } = splitHref(link.href);
    if (!path) return null;
    if (DOC_FILE_RE.test(path) && !isImageLink(link)) {
      if (path.startsWith("/")) {
        const n = normalizeRelPath(safeDecode(path));
        return n === input.movedFrom ? `/${input.movedTo}${query}${hash}` : null;
      }
      const candidates = docLinkCandidates(input.docPath, path);
      const idx = candidates.findIndex((c) => c === input.movedFrom || input.existing.has(c));
      if (idx === -1) return null;
      const target = candidates[idx];
      const moved = target === input.movedFrom;
      // Unaffected: the target stays and the linking doc stays — or the link
      // went through the docs-root fallback, which still works from anywhere.
      if (!moved && (!selfMoved || idx === 1)) return null;
      return keepStyle(path, relativePath(newDir, moved ? input.movedTo : target)) + query + hash;
    }
    if (selfMoved && !path.startsWith("/") && (isImageLink(link) || (FILE_EXT_RE.test(path) && !/\.html?$/i.test(path)))) {
      // Relative asset next to the doc: same file, new relative path.
      const { dir } = splitDocPath(input.docPath);
      const target = normalizeRelPath(dir ? `${dir}/${safeDecode(path)}` : safeDecode(path));
      if (target === null) return null;
      return keepStyle(path, relativePath(newDir, target)) + query + hash;
    }
    if (input.oldPermalink && input.newPermalink && path.startsWith("/") && canonicalPath(path) === canonicalPath(input.oldPermalink)) {
      return input.newPermalink + query + hash;
    }
    return null;
  });
}

/** Docs that link to `target` (by resolution), with link counts. */
export function inboundLinks(model: ProjectModel, target: ResolvedDoc): { doc: ResolvedDoc; count: number }[] {
  const out: { doc: ResolvedDoc; count: number }[] = [];
  for (const doc of model.docs) {
    const body = model.bodies?.get(doc.storeId);
    if (!body || doc.storeId === target.storeId) continue;
    let count = 0;
    for (const link of extractLinks(body)) {
      if (isImageLink(link)) continue;
      const r = resolveDocLink(model, doc, link.href);
      if (r.docId === target.docId && (r.kind === "doc" || r.kind === "route")) count++;
    }
    if (count) out.push({ doc, count });
  }
  return out;
}

export { docsFolderOf };
