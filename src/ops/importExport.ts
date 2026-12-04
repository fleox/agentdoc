// Import of an existing Docusaurus project and export back to one.
//
// importDocusaurus: docs/, versioned_docs/, versioned_sidebars/,
// versions.json, i18n/, blog/, src/pages/*.md(x), static/**, sidebars.(json|js|ts)
// and docusaurus.config.(js|ts) → the AgentDoc layout files → one store write
// (+ asset bytes). Config keys we don't model are kept in SiteConfig.extra and
// listed in `unmodeledConfig`.
//
// exportDocusaurus: "agentdoc" = the docs-fs layout files (what a docs-fs
// backend would hold); "docusaurus" = a buildable Docusaurus 3 project.

import { CURRENT_VERSION, type LocaleDef, type SiteConfig, type VersionDef } from "../core/types";
import { snapshotFromDocs, type Snapshot } from "../data/core";
import { COLLECTIONS, type CollectionName, type DocMutation, type StoredDoc } from "../data/types";
import { CONFIG_FILE, filesToSnapshot, isAssetPath, snapshotToFiles, SIDEBARS_FILE } from "../data/docsFs/layout";
import { assertCan, emit, OpsError, type OpsContext } from "./context";
import type { ImportOptions, ImportReport, ProjectFiles } from "./contract";
import { DEFAULT_SITE_CONFIG } from "./defaults";
import { configToSite, generateDocusaurusConfig, isJsExpression, parseJsObjectModule, toJsSource } from "./docusaurusConfig";
import { plain, siteOf } from "./helpers";
import { listLocales } from "./locales";
import { listVersions } from "./versions";

export { generateDocusaurusConfig };

/** Static, best-effort extraction of the exported object of docusaurus.config.(ts|js) (or sidebars.(ts|js)). */
export function parseDocusaurusConfig(source: string): { config: Record<string, unknown>; warnings: string[] } {
  return parseJsObjectModule(source);
}

function text(content: string | Uint8Array | undefined): string | undefined {
  if (content === undefined) return undefined;
  return typeof content === "string" ? content : new TextDecoder().decode(content);
}

function firstExisting(files: ProjectFiles, names: string[]): string | undefined {
  return names.find((n) => files.has(n));
}

/** JSON-safe copy: functions / expressions dropped from sidebars (sidebar generators can't be imported). */
function jsonSafe(v: unknown, path: string, warnings: string[]): unknown {
  if (isJsExpression(v)) {
    warnings.push(`${path}: "${v.$expression.slice(0, 40)}" can't be imported; dropped.`);
    return undefined;
  }
  if (Array.isArray(v)) return v.map((x, i) => jsonSafe(x, `${path}[${i}]`, warnings)).filter((x) => x !== undefined);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const y = jsonSafe(x, `${path}.${k}`, warnings);
      if (y !== undefined) out[k] = y;
    }
    return out;
  }
  return v;
}

/** A file path of the config made relative to the project ("/abs/site/sidebars.ts" → "sidebars.ts"). */
function projectRelative(files: ProjectFiles, path: string): string | undefined {
  const p = path.replace(/\\/g, "/").replace(/^\.\//, "");
  if (files.has(p)) return p;
  let best: string | undefined;
  for (const k of files.keys()) if (p.endsWith("/" + k) && (!best || k.length > best.length)) best = k;
  return best;
}

function folderRelative(files: ProjectFiles, folder: string): string {
  const f = folder.replace(/\\/g, "/").replace(/\/+$/, "");
  if (!f.startsWith("/") && !/^[A-Za-z]:\//.test(f)) return f;
  // Longest suffix of the absolute path that is a folder of the project.
  const segs = f.split("/").filter(Boolean);
  for (let i = 0; i < segs.length; i++) {
    const cand = segs.slice(i).join("/");
    for (const k of files.keys()) if (k.startsWith(cand + "/")) return cand;
  }
  return segs[segs.length - 1] ?? f;
}

export async function importDocusaurus(ctx: OpsContext, files: ProjectFiles, opts: ImportOptions = {}): Promise<ImportReport> {
  assertCan(ctx, "settings.write");
  const warnings: string[] = [];
  const nonEmpty = COLLECTIONS.some((c) => c !== "users" && ctx.store.list(c).length > 0);
  if (nonEmpty && !opts.overwrite && !opts.dryRun) throw new OpsError("conflict", "The project is not empty; pass overwrite to replace its content.");

  // ── Config ──
  let rawConfig: Record<string, unknown> = {};
  if (opts.evaluated?.config && typeof opts.evaluated.config === "object") rawConfig = opts.evaluated.config as Record<string, unknown>;
  else {
    const name = firstExisting(files, ["docusaurus.config.ts", "docusaurus.config.js", "docusaurus.config.mjs", "docusaurus.config.cjs", "docusaurus.config.mts"]);
    if (name) {
      const parsed = parseDocusaurusConfig(text(files.get(name))!);
      rawConfig = parsed.config;
      warnings.push(...parsed.warnings.map((w) => `${name}: ${w}`));
    } else warnings.push("No docusaurus.config file: default settings used.");
  }
  const imported = configToSite(rawConfig, plain(DEFAULT_SITE_CONFIG));
  // An evaluated config (CLI) holds absolute paths (require.resolve, path.resolve).
  imported.docsPath = folderRelative(files, imported.docsPath);
  imported.blogPath = folderRelative(files, imported.blogPath);
  const site: SiteConfig = imported.site;

  // ── Sidebars ──
  let sidebars: unknown = null;
  if (opts.evaluated?.sidebars && typeof opts.evaluated.sidebars === "object") sidebars = opts.evaluated.sidebars;
  else if (imported.sidebarPath !== false) {
    const name = imported.sidebarPath ? projectRelative(files, imported.sidebarPath) : undefined;
    if (imported.sidebarPath && !name) warnings.push(`Sidebars file ${imported.sidebarPath} not found: autogenerated sidebar used.`);
    if (name) {
      const src = text(files.get(name))!;
      if (name.endsWith(".json")) {
        try {
          sidebars = JSON.parse(src);
        } catch (err) {
          warnings.push(`${name}: invalid JSON (${(err as Error).message}).`);
        }
      } else {
        const parsed = parseJsObjectModule(src);
        warnings.push(...parsed.warnings.map((w) => `${name}: ${w}`));
        sidebars = parsed.config;
      }
    }
  }
  if (sidebars) sidebars = jsonSafe(sidebars, "sidebars", warnings);

  // ── Files → AgentDoc layout ──
  const layout = new Map<string, string | Uint8Array>();
  const docsPrefix = imported.docsPath + "/";
  const blogPrefix = imported.blogPath + "/";
  let reactPages = 0;
  for (const [path, content] of files) {
    if (imported.docsEnabled && path.startsWith(docsPrefix)) layout.set("docs/" + path.slice(docsPrefix.length), content);
    else if (path.startsWith(blogPrefix) && imported.blogPath !== "docs") layout.set("blog/" + path.slice(blogPrefix.length), content);
    else if (/^(versioned_docs|versioned_sidebars|i18n|static)\//.test(path) || path === "versions.json") layout.set(path, content);
    else if (path.startsWith("src/pages/")) {
      if (/\.mdx?$/i.test(path)) layout.set(path, content);
      else if (/\.(jsx?|tsx?)$/.test(path)) reactPages++;
    }
  }
  if (reactPages) warnings.push(`${reactPages} React page(s) in src/pages are not supported (only Markdown pages are imported).`);
  if (sidebars && Object.keys(sidebars as object).length) layout.set(SIDEBARS_FILE, JSON.stringify(sidebars, null, 2) + "\n");

  // agentdoc.config.json (site + version metadata + locales).
  const versionMeta: Record<string, unknown> = {};
  for (const [name, meta] of Object.entries(imported.versions)) if (Object.keys(meta).length) versionMeta[name] = meta;
  const { id: _id, ...siteRest } = site;
  const cfg: Record<string, unknown> = { ...siteRest };
  if (Object.keys(versionMeta).length) cfg.versions = versionMeta;
  if (imported.locales.some((l) => l.label !== l.code || l.direction || l.htmlLang || l.path)) cfg.locales = imported.locales.map(({ id: _i, ...l }) => l);
  layout.set(CONFIG_FILE, JSON.stringify(cfg, null, 2) + "\n");

  const now = ctx.now();
  const { snapshot, warnings: layoutWarnings } = filesToSnapshot(layout, { now, keepSourceText: true });
  warnings.push(...layoutWarnings);
  // Docs of locales not declared in the config are still imported, with a warning.
  for (const d of snapshot.docs.values()) {
    if (!site.i18n.locales.includes(String(d.locale))) {
      warnings.push(`Translations for locale "${d.locale}" found but the locale is not in i18n.locales.`);
      break;
    }
  }

  const report: ImportReport = {
    docs: snapshot.docs.size,
    categories: snapshot.categories.size,
    versions: [...snapshot.versions.values()].filter((v) => v.id !== CURRENT_VERSION).map((v) => v.id),
    locales: site.i18n.locales,
    blog: snapshot.blog.size,
    pages: snapshot.pages.size,
    assets: snapshot.assets.size,
    sidebars: snapshot.sidebars.size,
    warnings,
    unmodeledConfig: imported.unmodeled,
    dryRun: !!opts.dryRun,
  };
  if (opts.dryRun) return report;

  // Asset bytes first (the metadata write below references them).
  const blobs = [...layout].filter(([p]) => isAssetPath(p));
  if (blobs.length) {
    const fileStore = ctx.store.files;
    if (!fileStore) warnings.push(`${blobs.length} asset(s) not imported: this data backend can't store files.`);
    else {
      const items = blobs.map(([p, content]) => ({ id: [...snapshot.assets.values()].find((a) => a.path === p)!.id, bytes: typeof content === "string" ? new TextEncoder().encode(content) : content, meta: { name: p } }));
      if (fileStore.putMany) await fileStore.putMany(items);
      else for (const it of items) await fileStore.put(it.id, it.bytes, it.meta);
    }
  }

  const mutations: DocMutation[] = [];
  if (opts.overwrite) {
    for (const c of COLLECTIONS) {
      if (c === "users" || c === "extensions") continue;
      for (const d of ctx.store.list(c)) {
        if (c === "config" && d.id !== "site" && !d.id.startsWith("code-")) continue;
        if (!snapshot[c].has(d.id)) mutations.push({ op: "delete", collection: c, id: d.id });
      }
    }
  }
  for (const c of COLLECTIONS) for (const d of snapshot[c].values()) mutations.push({ op: "set", collection: c as CollectionName, doc: d });
  await ctx.store.write(mutations, { message: `Import Docusaurus project (${report.docs} docs)` });
  await emit(ctx, "config.updated", { id: "site" });
  return report;
}

function storeSnapshot(ctx: OpsContext): Snapshot {
  const docs: Partial<Record<CollectionName, StoredDoc[]>> = {};
  for (const c of COLLECTIONS) docs[c] = ctx.store.list(c);
  return snapshotFromDocs(docs);
}

async function addAssetBytes(ctx: OpsContext, out: ProjectFiles, snapshot: Snapshot): Promise<void> {
  const files = ctx.store.files;
  if (!files) return;
  for (const a of snapshot.assets.values()) {
    const bytes = await files.get(a.id);
    if (bytes) out.set(String(a.path), bytes);
  }
}

export const DOCUSAURUS_VERSION = "^3.9.2";

function packageJson(site: SiteConfig): string {
  const deps: Record<string, string> = {
    "@docusaurus/core": DOCUSAURUS_VERSION,
    "@docusaurus/preset-classic": DOCUSAURUS_VERSION,
    "@mdx-js/react": "^3.0.0",
    clsx: "^2.0.0",
    "prism-react-renderer": "^2.3.0",
    react: "^19.0.0",
    "react-dom": "^19.0.0",
  };
  // Themes / plugins referenced by the config (require.resolve('x') or 'x').
  const extra = JSON.stringify([site.extra?.themes, site.extra?.plugins]);
  for (const m of extra.matchAll(/(?:require(?:\.resolve)?\(\s*\\?['"]|["'])((?:@[\w.-]+\/)?[\w.-]*docusaurus[\w.-]*)/g)) {
    if (!deps[m[1]] && !m[1].startsWith("@docusaurus/")) deps[m[1]] = "*";
  }
  const name = site.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "docs";
  return (
    JSON.stringify(
      {
        name,
        version: "0.0.0",
        private: true,
        scripts: { docusaurus: "docusaurus", start: "docusaurus start", build: "docusaurus build", serve: "docusaurus serve", clear: "docusaurus clear", "write-translations": "docusaurus write-translations", typecheck: "tsc" },
        dependencies: deps,
        devDependencies: { "@docusaurus/module-type-aliases": DOCUSAURUS_VERSION, "@docusaurus/tsconfig": DOCUSAURUS_VERSION, "@docusaurus/types": DOCUSAURUS_VERSION, typescript: "~5.6.2" },
        browserslist: { production: [">0.5%", "not dead", "not op_mini all"], development: ["last 3 chrome version", "last 3 firefox version", "last 5 safari version"] },
        engines: { node: ">=18.0" },
      },
      null,
      2,
    ) + "\n"
  );
}

export async function exportDocusaurus(ctx: OpsContext, opts: { format?: "agentdoc" | "docusaurus" } = {}): Promise<ProjectFiles> {
  assertCan(ctx, "docs.read");
  const snapshot = storeSnapshot(ctx);
  // A file-backed store knows its files as written: unchanged ones are exported as is.
  const { files } = snapshotToFiles(snapshot, ctx.store.layoutIndex?.());
  const out: ProjectFiles = new Map();
  const format = opts.format ?? "agentdoc";
  if (format === "agentdoc") {
    for (const [p, t] of files) out.set(p, t);
    await addAssetBytes(ctx, out, snapshot);
    return out;
  }
  const site = siteOf(ctx.store);
  for (const [p, t] of files) {
    if (p === CONFIG_FILE || p.startsWith(".agentdoc/") || p === SIDEBARS_FILE) continue;
    out.set(p, t);
  }
  const sidebarsDoc = snapshot.sidebars.get(CURRENT_VERSION);
  const sidebars = sidebarsDoc?.sidebars ?? { defaultSidebar: [{ type: "autogenerated", dirName: "." }] };
  out.set(
    "sidebars.ts",
    ["// Generated by AgentDoc (export docusaurus).", "import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';", "", `const sidebars: SidebarsConfig = ${toJsSource(sidebars)};`, "", "export default sidebars;", ""].join("\n"),
  );
  const versions: VersionDef[] = listVersions(ctx).map((v) => {
    const stored = ctx.store.get("versions", v.name) as unknown as VersionDef | undefined;
    // Only what the user set explicitly goes to the Docusaurus config.
    return { id: v.name, name: v.name, ...(stored ? { label: stored.label, path: stored.path, banner: stored.banner, badge: stored.badge, noIndex: stored.noIndex } : {}) };
  });
  const locales: LocaleDef[] = listLocales(ctx);
  out.set("docusaurus.config.ts", generateDocusaurusConfig(site, { versions, locales }));
  out.set("package.json", packageJson(site));
  out.set("tsconfig.json", JSON.stringify({ extends: "@docusaurus/tsconfig", compilerOptions: { baseUrl: "." }, exclude: [".docusaurus", "build"] }, null, 2) + "\n");
  out.set(".gitignore", ["/node_modules", "/build", ".docusaurus", ".cache-loader", ".DS_Store", ""].join("\n"));
  if (!out.has("versions.json") && versions.some((v) => v.name !== CURRENT_VERSION)) out.set("versions.json", JSON.stringify(versions.filter((v) => v.name !== CURRENT_VERSION).map((v) => v.name), null, 2) + "\n");
  await addAssetBytes(ctx, out, snapshot);
  return out;
}
