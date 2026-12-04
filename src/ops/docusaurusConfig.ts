// Best-effort static reading of docusaurus.config.(ts|js) and
// sidebars.(ts|js): a tolerant JS object-literal parser (comments,
// trailing commas, `satisfies` / `as` casts, require.resolve, imports),
// the mapping to SiteConfig (+ `extra` for every key we don't model) and
// the reverse generation of a docusaurus.config.ts for export. Pure.

import type { LocaleDef, SiteConfig, VersionDef } from "../core/types";
import { CURRENT_VERSION } from "../core/types";

/** An expression the static parser could not evaluate, kept as source text (re-emitted verbatim on export). */
export interface JsExpression {
  $expression: string;
}

export function isJsExpression(v: unknown): v is JsExpression {
  return !!v && typeof v === "object" && typeof (v as JsExpression).$expression === "string" && Object.keys(v as object).length === 1;
}

class Parser {
  i = 0;
  constructor(
    readonly src: string,
    readonly warnings: string[],
  ) {}

  lineAt(pos: number): number {
    return this.src.slice(0, pos).split("\n").length;
  }

  skip(): void {
    const s = this.src;
    for (;;) {
      while (this.i < s.length && /\s/.test(s[this.i])) this.i++;
      if (s.startsWith("//", this.i)) {
        const nl = s.indexOf("\n", this.i);
        this.i = nl === -1 ? s.length : nl + 1;
      } else if (s.startsWith("/*", this.i)) {
        const end = s.indexOf("*/", this.i + 2);
        this.i = end === -1 ? s.length : end + 2;
      } else return;
    }
  }

  peek(): string {
    this.skip();
    return this.src[this.i] ?? "";
  }

  expect(ch: string): void {
    if (this.peek() !== ch) throw new Error(`Expected "${ch}" at line ${this.lineAt(this.i)}.`);
    this.i++;
  }

  string(): string {
    const q = this.src[this.i++];
    let out = "";
    while (this.i < this.src.length) {
      const c = this.src[this.i++];
      if (c === q) return out;
      if (c === "\\") {
        const n = this.src[this.i++];
        const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0" };
        if (n === "u") {
          if (this.src[this.i] === "{") {
            const end = this.src.indexOf("}", this.i);
            out += String.fromCodePoint(parseInt(this.src.slice(this.i + 1, end), 16));
            this.i = end + 1;
          } else {
            out += String.fromCharCode(parseInt(this.src.slice(this.i, this.i + 4), 16));
            this.i += 4;
          }
        } else if (n === "x") {
          out += String.fromCharCode(parseInt(this.src.slice(this.i, this.i + 2), 16));
          this.i += 2;
        } else if (n === "\n") {
          // line continuation
        } else out += map[n] ?? n;
      } else out += c;
    }
    throw new Error("Unterminated string.");
  }

  /** Raw text of an expression up to the next top-level , } ] ) */
  rawExpression(typeMode = false): string {
    const s = this.src;
    const start = this.i;
    let depth = 0;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === "'" || c === '"' || c === "`") {
        if (c === "`") this.template();
        else this.string();
        continue;
      }
      if (s.startsWith("//", this.i) || s.startsWith("/*", this.i)) {
        this.skip();
        continue;
      }
      if (c === "(" || c === "[" || c === "{" || (typeMode && c === "<")) depth++;
      else if (c === ")" || c === "]" || c === "}" || (typeMode && c === ">" && s[this.i - 1] !== "=")) {
        if (depth === 0) break;
        depth--;
      } else if ((c === "," || c === ";") && depth === 0) break;
      this.i++;
    }
    return s.slice(start, this.i).trim();
  }

  template(): { text: string; dynamic: boolean } {
    const s = this.src;
    this.i++;
    let out = "";
    let dynamic = false;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === "`") {
        this.i++;
        return { text: out, dynamic };
      }
      if (c === "\\") {
        out += s[this.i + 1];
        this.i += 2;
        continue;
      }
      if (c === "$" && s[this.i + 1] === "{") {
        dynamic = true;
        let depth = 0;
        const start = this.i;
        while (this.i < s.length) {
          if (s[this.i] === "{") depth++;
          else if (s[this.i] === "}") {
            depth--;
            if (depth === 0) {
              this.i++;
              break;
            }
          }
          this.i++;
        }
        out += s.slice(start, this.i);
        continue;
      }
      out += c;
      this.i++;
    }
    throw new Error("Unterminated template literal.");
  }

  skipCasts(): void {
    for (;;) {
      this.skip();
      const m = /^(satisfies|as)\b/.exec(this.src.slice(this.i, this.i + 10));
      if (!m) return;
      this.i += m[1].length;
      this.skip();
      this.rawExpression(true);
    }
  }

  value(path: string): unknown {
    const c = this.peek();
    let v: unknown;
    if (c === "{") v = this.object(path);
    else if (c === "[") v = this.array(path);
    else if (c === "'" || c === '"') v = this.string();
    else if (c === "`") {
      const start = this.i;
      const t = this.template();
      if (t.dynamic) {
        this.warnings.push(`${path || "config"}: template literal with \${…} kept as an expression.`);
        v = { $expression: this.src.slice(start, this.i) };
      } else v = t.text;
    } else {
      const start = this.i;
      const raw = this.rawExpression();
      v = this.literal(raw, path, start);
    }
    this.skipCasts();
    return v;
  }

  literal(raw: string, path: string, start: number): unknown {
    if (raw === "true") return true;
    if (raw === "false") return false;
    if (raw === "null") return null;
    if (raw === "undefined") return undefined;
    if (/^-?(\d[\d_]*\.?\d*(e[+-]?\d+)?|0x[\da-f]+)$/i.test(raw)) return Number(raw.replace(/_/g, ""));
    const req = /^require(\.resolve)?\(\s*(['"])([^'"]+)\2\s*\)$/.exec(raw);
    if (req) {
      if (!req[1]) this.warnings.push(`${path}: require("${req[3]}") kept as an expression.`);
      return req[1] ? { $expression: raw } : { $expression: raw };
    }
    if (/=>|^(async\s+)?function\b/.test(raw)) {
      this.warnings.push(`${path}: function at line ${this.lineAt(start)} can't be imported statically; kept as an expression.`);
      return { $expression: raw };
    }
    if (raw) this.warnings.push(`${path}: expression "${raw.slice(0, 60)}" kept as text.`);
    return { $expression: raw };
  }

  key(): string | null {
    const c = this.peek();
    if (c === "'" || c === '"') return this.string();
    if (c === "[") {
      this.i++;
      const raw = this.rawExpression();
      this.expect("]");
      const m = /^(['"])(.*)\1$/.exec(raw);
      return m ? m[2] : null;
    }
    const m = /^[A-Za-z_$][\w$]*|^\d+/.exec(this.src.slice(this.i));
    if (!m) throw new Error(`Unexpected "${c}" at line ${this.lineAt(this.i)}.`);
    this.i += m[0].length;
    return m[0];
  }

  object(path: string): Record<string, unknown> {
    this.expect("{");
    const out: Record<string, unknown> = {};
    for (;;) {
      const c = this.peek();
      if (c === "}") {
        this.i++;
        return out;
      }
      if (this.src.startsWith("...", this.i)) {
        this.i += 3;
        const raw = this.rawExpression();
        this.warnings.push(`${path || "config"}: spread "...${raw}" can't be imported statically; ignored.`);
      } else {
        const start = this.i;
        let key = this.key();
        if (key === "async" || key === "get" || key === "set") {
          // `async foo() {}` method
          this.skip();
          if (/[A-Za-z_$]/.test(this.src[this.i] ?? "")) key = this.key();
        }
        const sub = path ? `${path}.${key}` : String(key);
        const next = this.peek();
        if (next === ":") {
          this.i++;
          const v = this.value(sub);
          if (key !== null && v !== undefined) out[key] = v;
        } else if (next === "(") {
          // method shorthand
          this.rawExpression();
          if (this.peek() === "{") this.rawBlock();
          this.warnings.push(`${sub}: method at line ${this.lineAt(start)} can't be imported statically; ignored.`);
        } else if (key !== null) {
          this.warnings.push(`${sub}: shorthand property "${key}" kept as an expression.`);
          out[key] = { $expression: key };
        }
      }
      const sep = this.peek();
      if (sep === ",") this.i++;
      else if (sep !== "}") throw new Error(`Expected "," or "}" at line ${this.lineAt(this.i)}.`);
    }
  }

  rawBlock(): void {
    let depth = 0;
    while (this.i < this.src.length) {
      const c = this.src[this.i];
      if (c === "'" || c === '"') {
        this.string();
        continue;
      }
      if (c === "`") {
        this.template();
        continue;
      }
      if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) {
          this.i++;
          return;
        }
      }
      this.i++;
    }
  }

  array(path: string): unknown[] {
    this.expect("[");
    const out: unknown[] = [];
    for (;;) {
      const c = this.peek();
      if (c === "]") {
        this.i++;
        return out;
      }
      if (this.src.startsWith("...", this.i)) {
        this.i += 3;
        const raw = this.rawExpression();
        this.warnings.push(`${path}: spread "...${raw}" can't be imported statically; ignored.`);
      } else {
        const v = this.value(`${path}[${out.length}]`);
        out.push(v === undefined ? null : v);
      }
      const sep = this.peek();
      if (sep === ",") this.i++;
      else if (sep !== "]") throw new Error(`Expected "," or "]" at line ${this.lineAt(this.i)}.`);
    }
  }
}

/** Finds the exported object literal of a config / sidebars module. */
function findExportedObject(source: string): number {
  const exportName = /export\s+default\s+([A-Za-z_$][\w$]*)\s*;?/.exec(source)?.[1] ?? /module\.exports\s*=\s*([A-Za-z_$][\w$]*)\s*;?/.exec(source)?.[1];
  if (exportName) {
    const decl = new RegExp(`(?:const|let|var)\\s+${exportName.replace(/\$/g, "\\$")}\\b[^=]*=\\s*`).exec(source);
    if (decl) {
      const at = decl.index + decl[0].length;
      const brace = source.indexOf("{", at);
      if (brace !== -1 && !source.slice(at, brace).trim().replace(/^\w+\s*\(\s*$/, "")) return brace;
      if (brace !== -1) return brace;
    }
  }
  for (const re of [/export\s+default\s*(?:\w+\s*\(\s*)?\{/, /module\.exports\s*=\s*(?:\w+\s*\(\s*)?\{/, /return\s*\{/]) {
    const m = re.exec(source);
    if (m) return m.index + m[0].length - 1;
  }
  return -1;
}

/** Static extraction of the exported object of docusaurus.config.(ts|js) or sidebars.(ts|js). */
export function parseJsObjectModule(source: string): { config: Record<string, unknown>; warnings: string[] } {
  const warnings: string[] = [];
  const start = findExportedObject(source);
  if (start === -1) return { config: {}, warnings: ["No exported object literal found."] };
  const p = new Parser(source, warnings);
  p.i = start;
  try {
    return { config: p.object(""), warnings };
  } catch (err) {
    warnings.push(`Could not parse the config: ${(err as Error).message}`);
    return { config: {}, warnings };
  }
}

// ─── Docusaurus config → SiteConfig ─────────────────────────────────────

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v) && !isJsExpression(v);
}

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function bool(v: unknown): boolean | undefined {
  return typeof v === "boolean" ? v : undefined;
}

function prismThemeName(v: unknown): string | undefined {
  if (typeof v === "string") return v;
  if (isJsExpression(v)) return /(?:^|\.)(\w+)$/.exec(v.$expression)?.[1];
  return undefined;
}

function isClassicPreset(name: unknown): boolean {
  const n = typeof name === "string" ? name : isJsExpression(name) ? name.$expression : "";
  return /(^|[/'"(])(classic|@docusaurus\/preset-classic)(['")]|$)/.test(n) || n === "classic" || n === "@docusaurus/preset-classic";
}

export interface ImportedConfig {
  site: SiteConfig;
  versions: Record<string, Partial<VersionDef>>;
  locales: LocaleDef[];
  /** Path of the sidebars file given by the docs preset options (relative, no "./"), false when sidebars are disabled. */
  sidebarPath?: string | false;
  docsPath: string;
  blogPath: string;
  docsEnabled: boolean;
  unmodeled: string[];
}

const TOP_MODELED = new Set(["title", "tagline", "url", "baseUrl", "favicon", "trailingSlash", "noIndex", "onBrokenLinks", "i18n", "presets", "themeConfig"]);
const THEME_MODELED = new Set(["image", "navbar", "footer", "colorMode", "announcementBar", "tableOfContents", "prism", "docs"]);

export function configToSite(raw: Record<string, unknown>, base: SiteConfig): ImportedConfig {
  const unmodeled: string[] = [];
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!TOP_MODELED.has(k)) {
      extra[k] = v;
      unmodeled.push(k);
    }
  }
  const site: SiteConfig = JSON.parse(JSON.stringify(base));
  site.title = str(raw.title) ?? site.title;
  if (str(raw.tagline) !== undefined) site.tagline = str(raw.tagline);
  site.url = (str(raw.url) ?? site.url).replace(/\/+$/, "");
  site.baseUrl = str(raw.baseUrl) ?? site.baseUrl;
  if (str(raw.favicon)) site.favicon = str(raw.favicon);
  if (bool(raw.trailingSlash) !== undefined) site.trailingSlash = bool(raw.trailingSlash);
  if (bool(raw.noIndex) !== undefined) site.noIndex = bool(raw.noIndex);
  if (["ignore", "log", "warn", "throw"].includes(String(raw.onBrokenLinks))) site.onBrokenLinks = raw.onBrokenLinks as SiteConfig["onBrokenLinks"];

  // i18n
  const locales: LocaleDef[] = [];
  if (isObj(raw.i18n)) {
    const i = raw.i18n;
    const def = str(i.defaultLocale) ?? "en";
    const list = Array.isArray(i.locales) ? i.locales.filter((l): l is string => typeof l === "string") : [def];
    site.i18n = { defaultLocale: def, locales: list.includes(def) ? list : [def, ...list] };
    const cfgs = isObj(i.localeConfigs) ? i.localeConfigs : {};
    for (const code of site.i18n.locales) {
      const c = isObj(cfgs[code]) ? (cfgs[code] as Record<string, unknown>) : {};
      locales.push({ id: code, code, label: str(c.label) ?? code, ...(c.direction === "rtl" || c.direction === "ltr" ? { direction: c.direction } : {}), ...(str(c.htmlLang) ? { htmlLang: str(c.htmlLang) } : {}), ...(str(c.path) ? { path: str(c.path) } : {}) });
    }
    const rest = Object.keys(i).filter((k) => !["defaultLocale", "locales", "localeConfigs"].includes(k));
    if (rest.length) {
      extra.i18n = Object.fromEntries(rest.map((k) => [k, i[k]]));
      unmodeled.push(...rest.map((k) => `i18n.${k}`));
    }
  }

  // presets
  const versions: Record<string, Partial<VersionDef>> = {};
  let sidebarPath: string | false | undefined;
  let docsPath = "docs";
  let blogPath = "blog";
  let docsEnabled = true;
  const presets = Array.isArray(raw.presets) ? raw.presets : [];
  const otherPresets: unknown[] = [];
  let sawClassic = false;
  for (const p of presets) {
    const [name, options] = Array.isArray(p) ? p : [p, {}];
    if (!isClassicPreset(name)) {
      otherPresets.push(p);
      continue;
    }
    sawClassic = true;
    const o = isObj(options) ? options : {};
    const presetExtra: Record<string, unknown> = {};
    // docs
    if (o.docs === false) {
      docsEnabled = false;
      presetExtra.docs = false;
    } else if (isObj(o.docs)) {
      const d = o.docs;
      const routeBasePath = str(d.routeBasePath);
      site.docs = {
        ...site.docs,
        routeBasePath: routeBasePath !== undefined ? routeBasePath.replace(/^\/+|\/+$/g, "") : "docs",
        ...(str(d.editUrl) ? { editUrl: str(d.editUrl) } : {}),
        ...(bool(d.showLastUpdateTime) !== undefined ? { showLastUpdateTime: bool(d.showLastUpdateTime) } : {}),
        ...(bool(d.showLastUpdateAuthor) !== undefined ? { showLastUpdateAuthor: bool(d.showLastUpdateAuthor) } : {}),
        ...(str(d.lastVersion) ? { lastVersion: str(d.lastVersion) } : {}),
        ...(Array.isArray(d.onlyIncludeVersions) ? { onlyIncludeVersions: d.onlyIncludeVersions.filter((x): x is string => typeof x === "string") } : {}),
        ...(bool(d.breadcrumbs) !== undefined ? { breadcrumbs: bool(d.breadcrumbs) } : {}),
        ...(d.numberPrefixParser === false ? { numberPrefixParser: false } : {}),
      };
      if (typeof d.sidebarPath === "string") sidebarPath = d.sidebarPath.replace(/^\.\//, "");
      else if (isJsExpression(d.sidebarPath)) {
        const m = /require\.resolve\(\s*['"]\.?\/?([^'"]+)['"]\s*\)/.exec(d.sidebarPath.$expression);
        if (m) sidebarPath = m[1];
      } else if (d.sidebarPath === false) sidebarPath = false;
      if (typeof d.path === "string") docsPath = d.path.replace(/^\.\//, "").replace(/\/+$/, "");
      if (isObj(d.versions)) {
        for (const [name, v] of Object.entries(d.versions)) {
          if (!isObj(v)) continue;
          versions[name] = {
            ...(str(v.label) ? { label: str(v.label) } : {}),
            ...(typeof v.path === "string" ? { path: v.path } : {}),
            ...(["none", "unreleased", "unmaintained"].includes(String(v.banner)) ? { banner: v.banner as VersionDef["banner"] } : {}),
            ...(bool(v.badge) !== undefined ? { badge: bool(v.badge) } : {}),
            ...(bool(v.noIndex) !== undefined ? { noIndex: bool(v.noIndex) } : {}),
          };
        }
      }
      const known = new Set(["routeBasePath", "editUrl", "showLastUpdateTime", "showLastUpdateAuthor", "lastVersion", "onlyIncludeVersions", "breadcrumbs", "numberPrefixParser", "sidebarPath", "path", "versions"]);
      const rest = Object.fromEntries(Object.entries(d).filter(([k, v]) => !known.has(k) && !(k === "editUrl" && v === undefined)));
      if (d.editUrl !== undefined && !str(d.editUrl)) rest.editUrl = d.editUrl;
      if (Object.keys(rest).length) {
        presetExtra.docs = rest;
        unmodeled.push(...Object.keys(rest).map((k) => `presets.classic.docs.${k}`));
      }
    } else site.docs = { ...site.docs, routeBasePath: "docs" };
    // blog
    if (o.blog === false) site.blog = { enabled: false, routeBasePath: "blog" };
    else {
      const b = isObj(o.blog) ? o.blog : {};
      site.blog = {
        enabled: true,
        routeBasePath: (str(b.routeBasePath) ?? "blog").replace(/^\/+|\/+$/g, ""),
        ...(str(b.blogTitle) ? { title: str(b.blogTitle) } : {}),
        ...(str(b.blogDescription) ? { description: str(b.blogDescription) } : {}),
        ...(typeof b.postsPerPage === "number" ? { postsPerPage: b.postsPerPage } : {}),
        feed: b.feedOptions !== undefined ? !(isObj(b.feedOptions) && b.feedOptions.type === null) : true,
      };
      if (typeof b.path === "string") blogPath = b.path.replace(/^\.\//, "").replace(/\/+$/, "");
      const known = new Set(["routeBasePath", "blogTitle", "blogDescription", "postsPerPage", "path"]);
      const rest = Object.fromEntries(Object.entries(b).filter(([k]) => !known.has(k)));
      if (Object.keys(rest).length) {
        presetExtra.blog = rest;
        unmodeled.push(...Object.keys(rest).map((k) => `presets.classic.blog.${k}`));
      }
    }
    if (o.pages === false) site.pages = { enabled: false };
    else if (isObj(o.pages) && Object.keys(o.pages).length) {
      presetExtra.pages = o.pages;
      unmodeled.push("presets.classic.pages");
    }
    for (const k of Object.keys(o)) {
      if (["docs", "blog", "pages"].includes(k)) continue;
      presetExtra[k] = o[k];
      unmodeled.push(`presets.classic.${k}`);
    }
    if (Object.keys(presetExtra).length) extra.presetClassic = presetExtra;
  }
  if (!sawClassic && presets.length) unmodeled.push("presets");
  if (otherPresets.length) extra.presets = otherPresets;

  // themeConfig
  if (isObj(raw.themeConfig)) {
    const t = raw.themeConfig;
    if (str(t.image)) site.image = str(t.image);
    if (isObj(t.navbar)) site.navbar = { ...(t.navbar as unknown as SiteConfig["navbar"]), items: Array.isArray(t.navbar.items) ? (t.navbar.items as SiteConfig["navbar"]["items"]) : [] };
    if (isObj(t.footer)) site.footer = { ...(t.footer as unknown as NonNullable<SiteConfig["footer"]>), links: Array.isArray(t.footer.links) ? (t.footer.links as NonNullable<SiteConfig["footer"]>["links"]) : [] };
    if (isObj(t.colorMode)) site.colorMode = { ...site.colorMode, ...(t.colorMode as Partial<SiteConfig["colorMode"]>) };
    if (isObj(t.announcementBar)) site.announcementBar = t.announcementBar as unknown as SiteConfig["announcementBar"];
    if (isObj(t.tableOfContents)) site.tableOfContents = { minHeadingLevel: Number(t.tableOfContents.minHeadingLevel ?? 2), maxHeadingLevel: Number(t.tableOfContents.maxHeadingLevel ?? 3) };
    if (isObj(t.prism)) {
      const pr = t.prism;
      site.prism = {
        ...(Array.isArray(pr.additionalLanguages) ? { additionalLanguages: pr.additionalLanguages.filter((x): x is string => typeof x === "string") } : {}),
        ...(prismThemeName(pr.theme) ? { theme: prismThemeName(pr.theme) } : {}),
        ...(prismThemeName(pr.darkTheme) ? { darkTheme: prismThemeName(pr.darkTheme) } : {}),
      };
      if (Array.isArray(pr.magicComments)) {
        const mc = pr.magicComments.filter((c): c is Record<string, unknown> => isObj(c) && typeof c.className === "string");
        site.prism.magicComments = mc.map((c) => ({
          className: c.className as string,
          ...(typeof c.line === "string" ? { line: c.line } : {}),
          ...(isObj(c.block) && typeof c.block.start === "string" && typeof c.block.end === "string" ? { block: { start: c.block.start, end: c.block.end } } : {}),
        }));
      }
      // Other prism keys (defaultLanguage…) are kept verbatim for the export.
      const rest = Object.keys(pr).filter((k) => !["additionalLanguages", "theme", "darkTheme", "magicComments"].includes(k));
      if (rest.length) {
        site.prism.extra = Object.fromEntries(rest.map((k) => [k, pr[k]]));
        unmodeled.push(...rest.map((k) => `themeConfig.prism.${k}`));
      }
    }
    if (isObj(t.docs)) {
      const sb = isObj(t.docs.sidebar) ? t.docs.sidebar : {};
      site.sidebar = { ...(bool(sb.hideable) !== undefined ? { hideable: bool(sb.hideable) } : {}), ...(bool(sb.autoCollapseCategories) !== undefined ? { autoCollapseCategories: bool(sb.autoCollapseCategories) } : {}) };
      const rest = Object.fromEntries(Object.entries(t.docs).filter(([k]) => k !== "sidebar"));
      if (Object.keys(rest).length) {
        extra.themeConfigDocs = rest;
        unmodeled.push(...Object.keys(rest).map((k) => `themeConfig.docs.${k}`));
      }
    }
    const rest = Object.fromEntries(Object.entries(t).filter(([k]) => !THEME_MODELED.has(k)));
    if (Object.keys(rest).length) {
      extra.themeConfig = rest;
      unmodeled.push(...Object.keys(rest).map((k) => `themeConfig.${k}`));
    }
  }

  // Search: a local / Algolia search theme or plugin means search is on.
  const searchy = JSON.stringify([raw.themes, raw.plugins, (raw.themeConfig as Record<string, unknown> | undefined)?.algolia]);
  if (/search|algolia/i.test(searchy)) site.search = { ...(site.search ?? { enabled: true }), enabled: true };

  if (Object.keys(extra).length) site.extra = extra;
  return { site, versions, locales, sidebarPath, docsPath, blogPath, docsEnabled, unmodeled };
}

// ─── SiteConfig → docusaurus.config.ts ──────────────────────────────────

const IDENT_RE = /^[A-Za-z_$][\w$]*$/;

/** JS source of a JSON-like value; `$expression` markers are emitted verbatim. */
export function toJsSource(value: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  const inner = "  ".repeat(indent + 1);
  if (isJsExpression(value)) return value.$expression;
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return typeof value === "string" ? `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n")}'` : JSON.stringify(value);
  if (Array.isArray(value)) {
    if (!value.length) return "[]";
    return `[\n${value.map((v) => inner + toJsSource(v, indent + 1)).join(",\n")},\n${pad}]`;
  }
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  if (!entries.length) return "{}";
  return `{\n${entries.map(([k, v]) => `${inner}${IDENT_RE.test(k) ? k : `'${k.replace(/'/g, "\\'")}'`}: ${toJsSource(v, indent + 1)}`).join(",\n")},\n${pad}}`;
}

function clean<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** A docusaurus.config.ts equivalent to the site config (+ `extra`). */
export function generateDocusaurusConfig(site: SiteConfig, opts: { versions?: VersionDef[]; locales?: LocaleDef[]; sidebarPath?: string } = {}): string {
  const extra = { ...(site.extra ?? {}) } as Record<string, unknown>;
  const presetExtra = (extra.presetClassic ?? {}) as Record<string, unknown>;
  const themeExtra = (extra.themeConfig ?? {}) as Record<string, unknown>;
  const themeDocsExtra = (extra.themeConfigDocs ?? {}) as Record<string, unknown>;
  const i18nExtra = (extra.i18n ?? {}) as Record<string, unknown>;
  const otherPresets = (extra.presets ?? []) as unknown[];
  for (const k of ["presetClassic", "themeConfig", "themeConfigDocs", "i18n", "presets"]) delete extra[k];

  const versionsCfg: Record<string, unknown> = {};
  for (const v of opts.versions ?? []) {
    const meta = clean({ label: v.label, path: v.path, banner: v.banner, badge: v.badge, noIndex: v.noIndex });
    if (Object.keys(meta).length) versionsCfg[v.name === CURRENT_VERSION ? "current" : v.name] = meta;
  }
  const localeConfigs: Record<string, unknown> = {};
  for (const l of opts.locales ?? []) {
    const c = clean({ label: l.label !== l.code ? l.label : undefined, direction: l.direction, htmlLang: l.htmlLang, path: l.path });
    if (Object.keys(c).length) localeConfigs[l.code] = c;
  }
  const docsExtra = isObj(presetExtra.docs) ? presetExtra.docs : {};
  const docs =
    presetExtra.docs === false
      ? false
      : clean({
          routeBasePath: site.docs.routeBasePath || "/",
          sidebarPath: opts.sidebarPath ?? "./sidebars.ts",
          editUrl: site.docs.editUrl,
          showLastUpdateTime: site.docs.showLastUpdateTime,
          showLastUpdateAuthor: site.docs.showLastUpdateAuthor,
          lastVersion: site.docs.lastVersion,
          onlyIncludeVersions: site.docs.onlyIncludeVersions,
          breadcrumbs: site.docs.breadcrumbs === false ? false : undefined,
          versions: Object.keys(versionsCfg).length ? versionsCfg : undefined,
          ...docsExtra,
        });
  const blogExtra = isObj(presetExtra.blog) ? presetExtra.blog : {};
  const blog = site.blog?.enabled
    ? clean({ routeBasePath: site.blog.routeBasePath, blogTitle: site.blog.title, blogDescription: site.blog.description, postsPerPage: site.blog.postsPerPage, ...blogExtra })
    : false;
  const presetTheme = isObj(presetExtra.theme) ? { ...presetExtra.theme } : undefined;
  // Custom CSS files are not part of an AgentDoc project.
  if (presetTheme) delete presetTheme.customCss;
  const presetOptions = clean({
    docs,
    blog,
    pages: site.pages?.enabled === false ? false : isObj(presetExtra.pages) ? presetExtra.pages : undefined,
    theme: presetTheme && Object.keys(presetTheme).length ? presetTheme : undefined,
    ...Object.fromEntries(Object.entries(presetExtra).filter(([k]) => !["docs", "blog", "pages", "theme"].includes(k))),
  });
  const usesPrism = !!(site.prism?.theme || site.prism?.darkTheme);
  const themeConfig = clean({
    image: site.image,
    // Docusaurus convention (and what an import keeps): title, logo…, then items.
    navbar: site.navbar ? (({ items, ...rest }) => ({ ...rest, items }))(site.navbar) : undefined,
    footer: site.footer ?? undefined,
    colorMode: site.colorMode,
    announcementBar: site.announcementBar ?? undefined,
    tableOfContents: site.tableOfContents,
    prism: site.prism
      ? clean({
          theme: site.prism.theme ? { $expression: `prismThemes.${site.prism.theme}` } : undefined,
          darkTheme: site.prism.darkTheme ? { $expression: `prismThemes.${site.prism.darkTheme}` } : undefined,
          additionalLanguages: site.prism.additionalLanguages,
          magicComments: site.prism.magicComments,
          ...(site.prism.extra ?? {}),
        })
      : undefined,
    docs: site.sidebar || Object.keys(themeDocsExtra).length ? clean({ sidebar: site.sidebar, ...themeDocsExtra }) : undefined,
    ...themeExtra,
  });
  const base = clean({
    title: site.title,
    tagline: site.tagline,
    favicon: site.favicon,
    url: site.url,
    baseUrl: site.baseUrl,
    trailingSlash: site.trailingSlash,
    noIndex: site.noIndex,
    onBrokenLinks: site.onBrokenLinks,
    ...extra,
    i18n: clean({ defaultLocale: site.i18n.defaultLocale, locales: site.i18n.locales, localeConfigs: Object.keys(localeConfigs).length ? localeConfigs : undefined, ...i18nExtra }),
  });
  const head = toJsSource(base);
  const presetsSrc = `  presets: [\n    [\n      'classic',\n      ${toJsSource(presetOptions, 3)} satisfies Preset.Options,\n    ],\n${otherPresets.map((p) => `    ${toJsSource(p, 2)},\n`).join("")}  ],\n`;
  const themeSrc = `  themeConfig: ${toJsSource(themeConfig, 1)} satisfies Preset.ThemeConfig,\n`;
  const body = head.slice(0, -1) + presetsSrc + themeSrc + "}";
  const lines = [
    "// Generated by AgentDoc (export docusaurus). Edit freely.",
    ...(usesPrism ? ["import { themes as prismThemes } from 'prism-react-renderer';"] : []),
    "import type { Config } from '@docusaurus/types';",
    "import type * as Preset from '@docusaurus/preset-classic';",
    "",
    `const config: Config = ${body};`,
    "",
    "export default config;",
    "",
  ];
  return lines.join("\n");
}
