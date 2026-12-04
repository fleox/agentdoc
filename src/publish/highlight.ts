// Build-time syntax highlighting with shiki (v3).
//
// - JavaScript regex engine (no WASM) so it runs in the browser, Vitest
//   and the bundled CLI alike.
// - Languages are loaded lazily: `ensureLanguages()` (async) before a
//   render, then `highlightCode()` is synchronous.
// - Dual themes emitted as CSS variables (`--shiki-light` /
//   `--shiki-dark` on every token, no inline `color`), the theme CSS
//   picks one per color mode — no second copy of the markup.
// - Unknown languages (or a grammar the JS engine rejects) fall back to
//   escaped plain text with the same line structure.

import type { HighlighterCore, ShikiTransformer } from "shiki/core";
import { escapeHtml } from "./html";

export const LIGHT_THEME = "github-light";
export const DARK_THEME = "github-dark";

// Active light / dark pair (appearance `codeTheme`, set by the publish
// hook in src/extensions/publish.ts through setCodeThemes()).
let activeThemes = { light: LIGHT_THEME, dark: DARK_THEME };

export function getCodeThemes(): { light: string; dark: string } {
  return { ...activeThemes };
}

/**
 * Highlights with another pair of shiki themes (loaded theme objects, e.g.
 * `(await import("shiki/themes/nord.mjs")).default`); `null` restores the
 * GitHub defaults. Process-wide, like the highlighter itself.
 */
export async function setCodeThemes(themes: { light: { name?: string }; dark: { name?: string } } | null): Promise<void> {
  if (!themes) {
    activeThemes = { light: LIGHT_THEME, dark: DARK_THEME };
    return;
  }
  const h = await loadHighlighter();
  const loaded = new Set(h.getLoadedThemes());
  for (const t of [themes.light, themes.dark]) {
    if (!t.name) throw new Error("setCodeThemes: theme without a name.");
    if (!loaded.has(t.name)) await h.loadTheme(t as Parameters<HighlighterCore["loadTheme"]>[0]);
  }
  activeThemes = { light: themes.light.name!, dark: themes.dark.name! };
}

let highlighterPromise: Promise<HighlighterCore> | null = null;
let highlighter: HighlighterCore | null = null;
const failedLangs = new Set<string>();

type LangMap = Record<string, unknown>;
let langMapPromise: Promise<LangMap> | null = null;

function langMap(): Promise<LangMap> {
  langMapPromise ??= import("shiki/langs").then((m) => m.bundledLanguages as unknown as LangMap);
  return langMapPromise;
}

/** Extra aliases Docusaurus / Prism users write that shiki names differently. */
const ALIASES: Record<string, string> = {
  shell: "bash",
  sh: "bash",
  zsh: "bash",
  console: "shellsession",
  "shell-session": "shellsession",
  text: "",
  txt: "",
  plaintext: "",
  plain: "",
  none: "",
  jsonc: "jsonc",
  dotenv: "dotenv",
  env: "dotenv",
  vue: "vue",
  svg: "xml",
  mdx: "mdx",
  cjs: "js",
  mjs: "js",
  csharp: "csharp",
  "c#": "csharp",
  ps: "powershell",
  ps1: "powershell",
  yml: "yaml",
  rb: "ruby",
  py: "python",
  rs: "rust",
  docker: "dockerfile",
  gql: "graphql",
};

export function normalizeLanguage(lang: string | undefined | null): string {
  const l = (lang ?? "").trim().toLowerCase();
  return l in ALIASES ? ALIASES[l] : l;
}

export async function loadHighlighter(): Promise<HighlighterCore> {
  if (highlighter) return highlighter;
  highlighterPromise ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
      import("shiki/core"),
      import("shiki/engine/javascript"),
    ]);
    const h = await createHighlighterCore({
      themes: [import("shiki/themes/github-light.mjs"), import("shiki/themes/github-dark.mjs")],
      langs: [],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
    highlighter = h;
    return h;
  })();
  return highlighterPromise;
}

/** Loads the grammars of these languages (unknown ones are ignored). Safe to call repeatedly. */
export async function ensureLanguages(langs: Iterable<string>): Promise<void> {
  const wanted = new Set<string>();
  for (const raw of langs) {
    const l = normalizeLanguage(raw);
    if (l && !failedLangs.has(l)) wanted.add(l);
  }
  if (wanted.size === 0) return;
  const h = await loadHighlighter();
  const map = await langMap();
  const loaded = new Set(h.getLoadedLanguages());
  for (const l of wanted) {
    if (loaded.has(l)) continue;
    const loader = map[l];
    if (!loader) {
      failedLangs.add(l);
      continue;
    }
    try {
      await h.loadLanguage(loader as Parameters<HighlighterCore["loadLanguage"]>[0]);
    } catch {
      failedLangs.add(l);
    }
  }
}

export function isLanguageLoaded(lang: string): boolean {
  const l = normalizeLanguage(lang);
  return !!l && !!highlighter && highlighter.getLoadedLanguages().includes(l);
}

export interface HighlightOptions {
  /** 1-based line numbers to highlight. */
  highlightLines?: Set<number>;
  /** Extra class names per 1-based line (custom magic comments). */
  lineClasses?: Map<number, string[]>;
}

/**
 * Renders `<pre class="shiki …"><code>…</code></pre>`, one `<span class="line">`
 * per line (highlighted ones get `highlighted`). Synchronous: call
 * `ensureLanguages()` first, otherwise the result is plain text.
 */
export function highlightCode(code: string, lang: string | undefined, opts: HighlightOptions = {}): { html: string; highlighted: boolean } {
  const l = normalizeLanguage(lang);
  const marks = opts.highlightLines ?? new Set<number>();
  const extra = opts.lineClasses ?? new Map<number, string[]>();
  const safeClass = (c: string) => c.replace(/[^\w-]/g, "");
  if (l && highlighter && highlighter.getLoadedLanguages().includes(l)) {
    try {
      const transformer: ShikiTransformer = {
        pre(node) {
          delete node.properties.style;
          node.properties.tabindex = "0";
        },
        line(node, line) {
          if (marks.has(line)) this.addClassToHast(node, "highlighted");
          for (const c of extra.get(line) ?? []) if (safeClass(c)) this.addClassToHast(node, safeClass(c));
        },
      };
      const html = highlighter.codeToHtml(code, {
        lang: l,
        themes: { light: activeThemes.light, dark: activeThemes.dark },
        defaultColor: false,
        transformers: [transformer],
      });
      return { html, highlighted: true };
    } catch {
      // fall through to plain text
    }
  }
  const lines = code.split("\n");
  const body = lines
    .map((line, i) => `<span class="line${marks.has(i + 1) ? " highlighted" : ""}${(extra.get(i + 1) ?? []).map((c) => (safeClass(c) ? ` ${safeClass(c)}` : "")).join("")}">${escapeHtml(line)}</span>`)
    .join("\n");
  return { html: `<pre class="shiki plain" tabindex="0"><code>${body}</code></pre>`, highlighted: false };
}
