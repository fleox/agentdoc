// docs-fs layout (CLAUDE.md "File layout"): pure mapping between the
// project files of a Docusaurus-compatible project and a DataStore
// snapshot. No I/O — src/data/docsFs/index.ts reads / writes the files.
//
// Round-trip guarantees:
//   - files we don't model are ignored (never listed, never written);
//   - a file whose parsed content equals the document is written back
//     byte for byte (the index keeps the last known text);
//   - changed Markdown files keep their front matter formatting for the
//     untouched keys (core/frontMatter.ts), JSON / YAML files keep their key
//     order and indentation.
//
// docusaurus.config.* and sidebars.js / .ts are NOT read here: importing a
// Docusaurus project is ops/importExport.ts's job; this layout only knows
// agentdoc.config.json and sidebars.json.

import { isMap, isScalar, parseDocument, stringify } from "yaml";
import { deepEqual, joinFrontMatter, splitFrontMatter } from "../../core/frontMatter";
import { assetIdForPath, mimeForPath } from "../../core/assets";
import { blogFolder, categoryStoreId, docsFolder, docStoreId, isDocFile, localizedStoreId, orderVersions, pagesFolder } from "../../core/routes";
import { sha256Hex } from "../../core/sha256";
import { CURRENT_VERSION } from "../../core/types";
import { emptySnapshot, type Snapshot } from "../core";
import type { CollectionName, StoredDoc } from "../types";

export const CONFIG_FILE = "agentdoc.config.json";
export const VERSIONS_FILE = "versions.json";
export const SIDEBARS_FILE = "sidebars.json";
export const META_DIR = ".agentdoc";
export const TRANSLATIONS_FILE = ".agentdoc/translations.json";

/** Folders (with trailing slash) and root files the layout reads. Everything else is ignored. */
export const LAYOUT_PREFIXES = ["docs/", "versioned_docs/", "versioned_sidebars/", "i18n/", "blog/", "src/pages/", "static/", ".agentdoc/"] as const;
export const LAYOUT_ROOT_FILES = [CONFIG_FILE, VERSIONS_FILE, SIDEBARS_FILE] as const;

export type ProjectFileContent = string | Uint8Array;

export interface LayoutIndex {
  /** Last known text of every layout text file (project-relative path). */
  texts: Map<string, string>;
  /** Category file name per category store id ("_category_.yml"). */
  categoryFiles: Map<string, string>;
  defaultLocale: string;
}

export function emptyLayoutIndex(defaultLocale = "en"): LayoutIndex {
  return { texts: new Map(), categoryFiles: new Map(), defaultLocale };
}

// ─── Classification ─────────────────────────────────────────────────────

const CATEGORY_RE = /(^|\/)_category_\.(json|ya?ml)$/;
const I18N_DOCS_RE = /^i18n\/([^/]+)\/docusaurus-plugin-content-docs\/(current|version-([^/]+))\/(.+)$/;
const I18N_BLOG_RE = /^i18n\/([^/]+)\/docusaurus-plugin-content-blog\/(.+)$/;
const I18N_PAGES_RE = /^i18n\/([^/]+)\/docusaurus-plugin-content-pages\/(.+)$/;
const I18N_CODE_RE = /^i18n\/([^/]+)\/code\.json$/;
const VERSIONED_DOCS_RE = /^versioned_docs\/version-([^/]+)\/(.+)$/;
const VERSIONED_SIDEBARS_RE = /^versioned_sidebars\/version-(.+)-sidebars\.json$/;

type Located =
  | { kind: "doc"; version: string; locale: string | null; rel: string }
  | { kind: "category"; version: string; locale: string | null; dir: string; file: string }
  | { kind: "docsAsset" }
  | { kind: "blog"; locale: string | null; rel: string }
  | { kind: "authors" }
  | { kind: "page"; locale: string | null; rel: string }
  | { kind: "static" }
  | { kind: "config" }
  | { kind: "versions" }
  | { kind: "sidebars"; version: string }
  | { kind: "code"; locale: string }
  | { kind: "meta"; name: string }
  | { kind: "ignored" };

function locateInDocs(version: string, locale: string | null, rel: string): Located {
  if (CATEGORY_RE.test(rel)) {
    const file = rel.split("/").pop()!;
    const dir = rel.slice(0, rel.length - file.length).replace(/\/$/, "");
    return { kind: "category", version, locale, dir, file };
  }
  if (isDocFile(rel)) return { kind: "doc", version, locale, rel };
  if (/\.mdx?$/i.test(rel)) return { kind: "ignored" }; // partials (_x.md)
  return { kind: "docsAsset" };
}

/** Where a project file belongs (locale null = the default locale). */
export function locateFile(path: string): Located {
  if (path === CONFIG_FILE) return { kind: "config" };
  if (path === VERSIONS_FILE) return { kind: "versions" };
  if (path === SIDEBARS_FILE) return { kind: "sidebars", version: CURRENT_VERSION };
  let m: RegExpExecArray | null;
  if (path.startsWith("docs/")) return locateInDocs(CURRENT_VERSION, null, path.slice(5));
  if ((m = VERSIONED_DOCS_RE.exec(path))) return locateInDocs(m[1], null, m[2]);
  if ((m = VERSIONED_SIDEBARS_RE.exec(path))) return { kind: "sidebars", version: m[1] };
  if ((m = I18N_DOCS_RE.exec(path))) return locateInDocs(m[2] === "current" ? CURRENT_VERSION : m[3], m[1], m[4]);
  if ((m = I18N_CODE_RE.exec(path))) return { kind: "code", locale: m[1] };
  if ((m = I18N_BLOG_RE.exec(path))) return /\.mdx?$/i.test(m[2]) && isDocFile(m[2]) ? { kind: "blog", locale: m[1], rel: m[2] } : { kind: "ignored" };
  if ((m = I18N_PAGES_RE.exec(path))) return /\.mdx?$/i.test(m[2]) && isDocFile(m[2]) ? { kind: "page", locale: m[1], rel: m[2] } : { kind: "ignored" };
  if (path === "blog/authors.yml" || path === "blog/authors.yaml") return { kind: "authors" };
  if (path.startsWith("blog/")) {
    const rel = path.slice(5);
    if (/\.mdx?$/i.test(rel)) return isDocFile(rel) ? { kind: "blog", locale: null, rel } : { kind: "ignored" };
    if (/^tags\.ya?ml$/.test(rel) || /\.ya?ml$/.test(rel)) return { kind: "ignored" };
    return { kind: "docsAsset" };
  }
  if (path.startsWith("src/pages/")) {
    const rel = path.slice(10);
    return /\.mdx?$/i.test(rel) && isDocFile(rel) ? { kind: "page", locale: null, rel } : { kind: "ignored" };
  }
  if (path.startsWith("static/")) return { kind: "static" };
  if (path.startsWith(META_DIR + "/")) return { kind: "meta", name: path.slice(META_DIR.length + 1) };
  return { kind: "ignored" };
}

/** Text files the layout parses (everything else is an asset or ignored). */
export function isLayoutTextFile(path: string): boolean {
  const k = locateFile(path).kind;
  return k !== "docsAsset" && k !== "static" && k !== "ignored";
}

/** Binary / static files stored as assets (bytes via DataStore.files). */
export function isAssetPath(path: string): boolean {
  const k = locateFile(path).kind;
  return k === "docsAsset" || k === "static";
}

export function isLayoutPath(path: string): boolean {
  return (LAYOUT_ROOT_FILES as readonly string[]).includes(path) || LAYOUT_PREFIXES.some((p) => path.startsWith(p));
}

// ─── Text helpers ───────────────────────────────────────────────────────

function textOf(content: ProjectFileContent): string {
  return typeof content === "string" ? content : new TextDecoder().decode(content);
}

function parseJson(text: string): unknown {
  return JSON.parse(text.replace(/^﻿/, ""));
}

function detectIndent(text: string): string | number {
  const m = /^\{?\[?\s*\n([ \t]+)\S/.exec(text);
  if (!m) return 2;
  return m[1].includes("\t") ? "\t" : m[1].length;
}

/** Reorders `value`'s keys like `like` (recursively), new keys last. */
function orderLike(value: unknown, like: unknown): unknown {
  if (Array.isArray(value)) return value.map((v, i) => orderLike(v, Array.isArray(like) ? like[i] : undefined));
  if (!value || typeof value !== "object") return value;
  const obj = value as Record<string, unknown>;
  const ref = like && typeof like === "object" && !Array.isArray(like) ? (like as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(ref)) if (k in obj && obj[k] !== undefined) out[k] = orderLike(obj[k], ref[k]);
  for (const k of Object.keys(obj)) if (!(k in out) && obj[k] !== undefined) out[k] = orderLike(obj[k], undefined);
  return out;
}

/** JSON text of `value`; the original text when it already parses to the same value. */
export function jsonText(value: unknown, original?: string): string {
  if (original !== undefined) {
    try {
      const prev = parseJson(original);
      if (deepEqual(prev, value)) return original;
      return JSON.stringify(orderLike(value, prev), null, detectIndent(original)) + (original.endsWith("\n") ? "\n" : "");
    } catch {
      // fall through
    }
  }
  return JSON.stringify(value, null, 2) + "\n";
}

/** YAML text of a mapping; edits the original document in place when there is one. */
export function yamlText(value: Record<string, unknown>, original?: string): string {
  if (original !== undefined) {
    const doc = parseDocument(original);
    if (!doc.errors.length) {
      const prev = doc.toJS() as unknown;
      if (deepEqual(prev ?? {}, value)) return original;
      if (isMap(doc.contents) || doc.contents === null) {
        if (doc.contents === null) doc.contents = doc.createNode({}) as never;
        const map = doc.contents as unknown as { items: { key: unknown }[] };
        const prevObj = (prev ?? {}) as Record<string, unknown>;
        for (const pair of [...map.items]) {
          const key = isScalar(pair.key) ? String(pair.key.value) : String(pair.key);
          if (!(key in value)) doc.delete(key);
        }
        for (const [k, v] of Object.entries(value)) {
          if (k in prevObj && deepEqual(prevObj[k], v)) continue;
          doc.set(k, doc.createNode(v));
        }
        return doc.toString({ lineWidth: 0 });
      }
    }
  }
  return Object.keys(value).length ? stringify(value, { lineWidth: 0 }) : "";
}

function parseYamlObject(text: string): Record<string, unknown> {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error(doc.errors[0].message.split("\n")[0]);
  const v = doc.toJS() as unknown;
  if (v === null || v === undefined) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new Error("expected a mapping");
  return v as Record<string, unknown>;
}

function stripUndefined<T extends Record<string, unknown>>(o: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as T;
}

// ─── Files → snapshot ───────────────────────────────────────────────────

const CATEGORY_KEYS = ["label", "position", "collapsible", "collapsed", "className", "description", "customProps", "link"] as const;
const VERSION_META_KEYS = ["label", "path", "banner", "badge", "noIndex", "createdAt"] as const;

export interface FilesToSnapshotOptions {
  /** Assets known only by path (no bytes): size when known. */
  assets?: Map<string, { size?: number; sha256?: string }>;
  /** Timestamp for documents seen for the first time. Default 0 (unknown). */
  now?: number;
  /** Previous snapshot: unchanged documents keep their timestamps. */
  previous?: Snapshot;
  /**
   * Import into another store: Markdown pages keep their front matter YAML as
   * written (`frontMatterRaw`) when re-serializing would restyle it, category
   * files their name and text (`sourceFile`, `sourceText`), so a first write
   * reproduces the source bytes.
   */
  keepSourceText?: boolean;
}

export interface FilesToSnapshotResult {
  snapshot: Snapshot;
  index: LayoutIndex;
  warnings: string[];
}

export function filesToSnapshot(files: Map<string, ProjectFileContent>, opts: FilesToSnapshotOptions = {}): FilesToSnapshotResult {
  const snapshot = emptySnapshot();
  const warnings: string[] = [];
  const now = opts.now ?? 0;
  const prev = opts.previous;

  // Config first: it decides the default locale.
  let defaultLocale = "en";
  let versionMeta: Record<string, Record<string, unknown>> = {};
  const configText = files.get(CONFIG_FILE);
  const texts = new Map<string, string>();
  if (configText !== undefined) {
    const text = textOf(configText);
    texts.set(CONFIG_FILE, text);
    try {
      const cfg = parseJson(text) as Record<string, unknown>;
      const { versions, locales, ...site } = cfg;
      if (site && Object.keys(site).length) {
        snapshot.config.set("site", { ...site, id: "site" } as StoredDoc);
        const i18n = site.i18n as { defaultLocale?: unknown } | undefined;
        if (typeof i18n?.defaultLocale === "string" && i18n.defaultLocale) defaultLocale = i18n.defaultLocale;
      }
      if (versions && typeof versions === "object" && !Array.isArray(versions)) versionMeta = versions as Record<string, Record<string, unknown>>;
      if (Array.isArray(locales)) {
        for (const l of locales) {
          if (l && typeof l === "object" && typeof (l as { code?: unknown }).code === "string") {
            const code = (l as { code: string }).code;
            snapshot.locales.set(code, { label: code, ...(l as object), id: code, code } as StoredDoc);
          }
        }
      }
    } catch (err) {
      warnings.push(`${CONFIG_FILE}: invalid JSON (${(err as Error).message}).`);
    }
  }
  const index: LayoutIndex = { texts, categoryFiles: new Map(), defaultLocale };
  const keepTimes = (collection: CollectionName, doc: StoredDoc, compare: (a: StoredDoc, b: StoredDoc) => boolean): StoredDoc => {
    const old = prev?.[collection].get(doc.id);
    if (old && compare(old, doc)) return { ...doc, createdAt: old.createdAt ?? now, updatedAt: old.updatedAt ?? now, ...(old.updatedBy ? { updatedBy: old.updatedBy } : {}) };
    if (old) return { ...doc, createdAt: old.createdAt ?? now, updatedAt: Math.max(now, Number(old.updatedAt ?? 0)) };
    return doc;
  };
  const sameMarkdown = (a: StoredDoc, b: StoredDoc) => deepEqual(a.frontMatter, b.frontMatter) && a.body === b.body;

  let translations: Record<string, { locale: string; hash: string }> = {};
  const versionNames: string[] = [];
  const authorsFile: { text?: string } = {};

  for (const [path, content] of files) {
    if (path === CONFIG_FILE) continue;
    const loc = locateFile(path);
    if (loc.kind === "ignored") continue;
    if (loc.kind === "docsAsset" || loc.kind === "static") {
      const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
      const id = assetIdForPath(path);
      const doc: StoredDoc = { id, path, mime: mimeForPath(path), size: bytes.length, sha256: sha256Hex(bytes), createdAt: now, updatedAt: now };
      snapshot.assets.set(id, keepTimes("assets", doc, (a, b) => a.sha256 === b.sha256));
      continue;
    }
    const text = textOf(content);
    texts.set(path, text);
    try {
      switch (loc.kind) {
        case "doc": {
          const locale = loc.locale ?? defaultLocale;
          const split = splitFrontMatter(text);
          const id = docStoreId(loc.version, locale, loc.rel);
          const doc: StoredDoc = {
            id,
            version: loc.version,
            locale,
            path: loc.rel,
            format: /\.mdx$/i.test(loc.rel) ? "mdx" : "md",
            frontMatter: split.frontMatter,
            body: split.body,
            createdAt: now,
            updatedAt: now,
            ...(split.error ? { frontMatterError: split.error } : {}),
            ...(opts.keepSourceText ? rawIfRestyled(text, split) : {}),
          };
          snapshot.docs.set(id, keepTimes("docs", doc, sameMarkdown));
          break;
        }
        case "category": {
          const locale = loc.locale ?? defaultLocale;
          const raw = loc.file.endsWith(".json") ? (parseJson(text) as Record<string, unknown>) : parseYamlObject(text);
          const id = categoryStoreId(loc.version, locale, loc.dir);
          const known: Record<string, unknown> = {};
          const extra: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(raw ?? {})) {
            if ((CATEGORY_KEYS as readonly string[]).includes(k)) known[k] = v;
            else extra[k] = v;
          }
          snapshot.categories.set(id, { id, version: loc.version, locale, dir: loc.dir, ...known, ...(Object.keys(extra).length ? { extra } : {}), ...(opts.keepSourceText ? { sourceFile: loc.file, sourceText: text } : {}) });
          if (loc.file !== "_category_.json") index.categoryFiles.set(id, loc.file);
          break;
        }
        case "sidebars": {
          const sidebars = parseJson(text);
          snapshot.sidebars.set(loc.version, { id: loc.version, version: loc.version, sidebars: sidebars as StoredDoc });
          break;
        }
        case "versions": {
          const names = parseJson(text);
          if (Array.isArray(names)) for (const n of names) if (typeof n === "string") versionNames.push(n);
          break;
        }
        case "blog":
        case "page": {
          const locale = loc.locale ?? defaultLocale;
          const split = splitFrontMatter(text);
          const id = localizedStoreId(locale, loc.rel);
          const doc: StoredDoc = {
            id,
            locale,
            path: loc.rel,
            format: /\.mdx$/i.test(loc.rel) ? "mdx" : "md",
            frontMatter: split.frontMatter,
            body: split.body,
            createdAt: now,
            updatedAt: now,
            ...(split.error ? { frontMatterError: split.error } : {}),
            ...(opts.keepSourceText ? rawIfRestyled(text, split) : {}),
          };
          const collection = loc.kind === "blog" ? "blog" : "pages";
          snapshot[collection].set(id, keepTimes(collection, doc, sameMarkdown));
          break;
        }
        case "authors": {
          authorsFile.text = text;
          const map = parseYamlObject(text);
          for (const [key, value] of Object.entries(map)) {
            if (value && typeof value === "object") snapshot.authors.set(key, { ...(value as object), id: key } as StoredDoc);
          }
          break;
        }
        case "code":
          snapshot.config.set(`code-${loc.locale}`, { id: `code-${loc.locale}`, messages: parseJson(text) as StoredDoc });
          break;
        case "meta":
          parseMeta(loc.name, text, snapshot, warnings, (t) => (translations = t));
          break;
      }
    } catch (err) {
      warnings.push(`${path}: ${(err as Error).message}`);
    }
  }

  // Versions: versions.json order + metadata from agentdoc.config.json.
  versionNames.forEach((name, position) => {
    const meta = pickVersionMeta(versionMeta[name]);
    snapshot.versions.set(name, { id: name, name, position, ...meta });
  });
  if (versionMeta[CURRENT_VERSION]) snapshot.versions.set(CURRENT_VERSION, { id: CURRENT_VERSION, name: CURRENT_VERSION, ...pickVersionMeta(versionMeta[CURRENT_VERSION]) });

  // Translation bookkeeping.
  for (const [id, tr] of Object.entries(translations)) {
    const doc = snapshot.docs.get(id);
    if (doc && tr && typeof tr.hash === "string") snapshot.docs.set(id, { ...doc, translatedFrom: { locale: tr.locale, hash: tr.hash } });
  }

  // Assets known by listing only.
  for (const [path, info] of opts.assets ?? []) {
    if (!isAssetPath(path)) continue;
    const id = assetIdForPath(path);
    if (snapshot.assets.has(id)) continue;
    const old = prev?.assets.get(id);
    const sameSize = old && (info.size === undefined || old.size === info.size);
    snapshot.assets.set(id, {
      id,
      path,
      mime: mimeForPath(path),
      size: info.size ?? (old?.size as number | undefined) ?? 0,
      sha256: info.sha256 ?? (sameSize ? ((old?.sha256 as string) ?? "") : ""),
      createdAt: (old?.createdAt as number | undefined) ?? now,
      updatedAt: sameSize ? ((old?.updatedAt as number | undefined) ?? now) : now,
    });
  }

  return { snapshot, index, warnings };
}

function pickVersionMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!meta || typeof meta !== "object") return out;
  for (const k of VERSION_META_KEYS) if (meta[k] !== undefined) out[k] = meta[k];
  return out;
}

function parseMeta(name: string, text: string, snapshot: Snapshot, warnings: string[], setTranslations: (t: Record<string, { locale: string; hash: string }>) => void): void {
  const json = () => parseJson(text);
  if (name === "redirects.json") {
    const list = json();
    if (!Array.isArray(list)) throw new Error("expected a list of redirects");
    for (const r of list) {
      if (r && typeof r === "object" && typeof (r as { from?: unknown }).from === "string") {
        const from = (r as { from: string }).from;
        snapshot.redirects.set(from, { ...(r as object), id: from } as StoredDoc);
      }
    }
  } else if (name === "publish-state.json") {
    snapshot.config.set("publish-state", { ...(json() as object), id: "publish-state" } as StoredDoc);
  } else if (name === "users.json") {
    const list = json();
    if (!Array.isArray(list)) throw new Error("expected a list of users");
    for (const u of list) if (u && typeof u === "object" && typeof (u as { id?: unknown }).id === "string") snapshot.users.set((u as { id: string }).id, u as StoredDoc);
  } else if (name === "translations.json") {
    setTranslations(json() as Record<string, { locale: string; hash: string }>);
  } else if (/^extensions\/[^/]+\.json$/.test(name)) {
    const id = name.slice("extensions/".length, -".json".length);
    snapshot.extensions.set(id, { ...(json() as object), id } as StoredDoc);
  } else if (/^config\/[^/]+\.json$/.test(name)) {
    const id = name.slice("config/".length, -".json".length);
    snapshot.config.set(id, { ...(json() as object), id } as StoredDoc);
  } else {
    warnings.push(`${META_DIR}/${name}: unknown file, ignored.`);
  }
}

// ─── Snapshot → files ───────────────────────────────────────────────────

/**
 * `{ frontMatterRaw }` (the YAML as written) when a fresh serialization of the
 * front matter would restyle it (`tags: [a, b]`, quotes, comments): an
 * imported page written to a new project keeps its source bytes.
 */
function rawIfRestyled(text: string, split: ReturnType<typeof splitFrontMatter>): { frontMatterRaw?: string } {
  if (split.error || split.raw === null || joinFrontMatter(split.frontMatter, split.body) === text) return {};
  return { frontMatterRaw: split.raw };
}

function markdownText(path: string, doc: StoredDoc, index: LayoutIndex): string {
  const fm = (doc.frontMatter ?? {}) as Record<string, unknown>;
  const body = typeof doc.body === "string" ? doc.body : "";
  const original = index.texts.get(path);
  if (original !== undefined) {
    const split = splitFrontMatter(original);
    if (deepEqual(split.frontMatter, fm) && split.body === body) return original;
    return joinFrontMatter(fm, body, { original: split.error ? null : split.raw });
  }
  // A page imported from another project keeps its YAML as written (flow lists…).
  if (typeof doc.frontMatterRaw === "string") return joinFrontMatter(fm, body, { original: doc.frontMatterRaw });
  return joinFrontMatter(fm, body);
}

function siteConfigOf(snapshot: Snapshot): { defaultLocale: string } {
  const site = snapshot.config.get("site") as { i18n?: { defaultLocale?: string } } | undefined;
  return { defaultLocale: site?.i18n?.defaultLocale || "" };
}

const RESERVED_CONFIG = new Set(["site", "publish-state"]);

export interface SnapshotToFilesResult {
  /** Every layout text file the snapshot maps to. */
  files: Map<string, string>;
  /** Asset project paths of the snapshot. */
  assets: Map<string, StoredDoc>;
}

/** Text files of a snapshot (assets are listed, their bytes live in the FileStore). */
export function snapshotToFiles(snapshot: Snapshot, index: LayoutIndex = emptyLayoutIndex()): SnapshotToFilesResult {
  const files = new Map<string, string>();
  const defaultLocale = siteConfigOf(snapshot).defaultLocale || index.defaultLocale || "en";
  const put = (path: string, text: string) => files.set(path, text);

  // Docs
  const translations: Record<string, { locale: string; hash: string }> = {};
  for (const doc of snapshot.docs.values()) {
    const path = `${docsFolder(String(doc.version), String(doc.locale), defaultLocale)}/${doc.path}`;
    put(path, markdownText(path, doc, index));
    const tr = doc.translatedFrom as { locale: string; hash: string } | undefined;
    if (tr) translations[doc.id] = { locale: tr.locale, hash: tr.hash };
  }

  // Categories
  for (const cat of snapshot.categories.values()) {
    const fileName = index.categoryFiles.get(cat.id) ?? (typeof cat.sourceFile === "string" && /^_category_\.(json|ya?ml)$/.test(cat.sourceFile) ? cat.sourceFile : "_category_.json");
    const folder = docsFolder(String(cat.version), String(cat.locale), defaultLocale);
    const path = `${folder}/${cat.dir ? `${cat.dir}/` : ""}${fileName}`;
    // Keys in the document's own order (= the original file's order).
    const value: Record<string, unknown> = {};
    for (const k of Object.keys(cat)) if ((CATEGORY_KEYS as readonly string[]).includes(k) && cat[k] !== undefined) value[k] = cat[k];
    Object.assign(value, (cat.extra as Record<string, unknown> | undefined) ?? {});
    const original = index.texts.get(path) ?? (typeof cat.sourceText === "string" ? cat.sourceText : undefined);
    put(path, fileName.endsWith(".json") ? jsonText(value, original) : yamlText(value, original));
  }

  // Sidebars
  for (const sb of snapshot.sidebars.values()) {
    const version = String(sb.version ?? sb.id);
    const path = version === CURRENT_VERSION ? SIDEBARS_FILE : `versioned_sidebars/version-${version}-sidebars.json`;
    put(path, jsonText(sb.sidebars ?? {}, index.texts.get(path)));
  }

  // Versions
  const versions = [...snapshot.versions.values()] as unknown as { name: string; position?: number; createdAt?: number; id: string }[];
  const released = orderVersions(versions.filter((v) => v.name !== CURRENT_VERSION) as never[]) as unknown as { name: string }[];
  if (released.length || index.texts.has(VERSIONS_FILE)) put(VERSIONS_FILE, jsonText(released.map((v) => v.name), index.texts.get(VERSIONS_FILE)));

  // agentdoc.config.json = site config + version metadata + locales
  const site = snapshot.config.get("site");
  const versionMeta: Record<string, Record<string, unknown>> = {};
  for (const v of snapshot.versions.values()) {
    const meta = pickVersionMeta(v as Record<string, unknown>);
    if (Object.keys(meta).length) versionMeta[String(v.name ?? v.id)] = meta;
  }
  const locales = [...snapshot.locales.values()].map(({ id: _id, ...rest }) => rest);
  if (site || Object.keys(versionMeta).length || locales.length || index.texts.has(CONFIG_FILE)) {
    const { id: _id, ...siteRest } = (site ?? {}) as StoredDoc;
    const cfg: Record<string, unknown> = { ...siteRest };
    if (Object.keys(versionMeta).length) cfg.versions = versionMeta;
    if (locales.length) cfg.locales = locales;
    put(CONFIG_FILE, jsonText(stripUndefined(cfg), index.texts.get(CONFIG_FILE)));
  }

  // Blog & authors
  for (const post of snapshot.blog.values()) {
    const path = `${blogFolder(String(post.locale), defaultLocale)}/${post.path}`;
    put(path, markdownText(path, post, index));
  }
  if (snapshot.authors.size || index.texts.has("blog/authors.yml")) {
    const map: Record<string, unknown> = {};
    for (const a of snapshot.authors.values()) {
      const { id, ...rest } = a;
      map[id] = rest;
    }
    put("blog/authors.yml", yamlText(map, index.texts.get("blog/authors.yml")));
  }

  // Pages
  for (const page of snapshot.pages.values()) {
    const path = `${pagesFolder(String(page.locale), defaultLocale)}/${page.path}`;
    put(path, markdownText(path, page, index));
  }

  // .agentdoc/*
  const meta = (name: string, value: unknown, keepEmpty = false) => {
    const path = `${META_DIR}/${name}`;
    const empty = Array.isArray(value) ? value.length === 0 : !value || Object.keys(value as object).length === 0;
    if (empty && !keepEmpty && !index.texts.has(path)) return;
    put(path, jsonText(value, index.texts.get(path)));
  };
  meta(
    "redirects.json",
    [...snapshot.redirects.values()].sort((a, b) => String(a.id).localeCompare(String(b.id))).map(({ id: _id, ...r }) => r),
  );
  const publishState = snapshot.config.get("publish-state");
  if (publishState) {
    const { id: _id, ...rest } = publishState;
    meta("publish-state.json", rest, true);
  }
  meta("users.json", [...snapshot.users.values()]);
  meta("translations.json", translations);
  for (const ext of snapshot.extensions.values()) {
    const { id, ...rest } = ext;
    meta(`extensions/${id}.json`, rest, true);
  }
  for (const cfg of snapshot.config.values()) {
    if (RESERVED_CONFIG.has(cfg.id)) continue;
    const code = /^code-(.+)$/.exec(cfg.id);
    if (code) {
      const path = `i18n/${code[1]}/code.json`;
      put(path, jsonText(cfg.messages ?? {}, index.texts.get(path)));
      continue;
    }
    const { id, ...rest } = cfg;
    meta(`config/${id}.json`, rest, true);
  }

  const assets = new Map<string, StoredDoc>();
  for (const a of snapshot.assets.values()) assets.set(String(a.path), a);
  return { files, assets };
}

/** Index after a successful write of `files` (the new last-known texts). */
export function indexAfterWrite(index: LayoutIndex, files: Map<string, string>, snapshot: Snapshot): LayoutIndex {
  const categoryFiles = new Map<string, string>();
  for (const [id, file] of index.categoryFiles) if (snapshot.categories.has(id)) categoryFiles.set(id, file);
  return { texts: new Map(files), categoryFiles, defaultLocale: siteConfigOf(snapshot).defaultLocale || index.defaultLocale };
}

/** Changed / deleted text files between two file sets. */
export function diffFiles(before: Map<string, string>, after: Map<string, string>): { put: Map<string, string>; deleted: string[] } {
  const put = new Map<string, string>();
  for (const [path, text] of after) if (before.get(path) !== text) put.set(path, text);
  const deleted = [...before.keys()].filter((p) => !after.has(p));
  return { put, deleted };
}
