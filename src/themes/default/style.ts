// Default theme stylesheet (published as theme-assets/default.css).
// Plain CSS in a TS string: works the same in Vite, Vitest and the CLI
// bundle. Original styles; the layout follows the Docusaurus classic
// information architecture. Every color is a custom property, so a
// project can restyle the theme from `--ad-*` variables alone.

export const BASE_CSS = String.raw`
:root {
  --ad-primary: #2563eb;
  --ad-primary-dark: #1d4ed8;
  --ad-primary-light: #3b82f6;
  --ad-primary-soft: rgba(37, 99, 235, 0.08);
  --ad-bg: #ffffff;
  --ad-bg-soft: #f6f7f9;
  --ad-bg-raised: #ffffff;
  --ad-text: #1c1e21;
  --ad-text-muted: #5b6270;
  --ad-border: #e3e6ea;
  --ad-hover: rgba(0, 0, 0, 0.05);
  --ad-code-bg: #f6f8fa;
  --ad-code-inline-bg: rgba(27, 31, 35, 0.06);
  --ad-code-highlight: rgba(37, 99, 235, 0.10);
  --ad-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  --ad-shadow-lg: 0 12px 32px rgba(0, 0, 0, 0.14);
  --ad-radius: 8px;
  --ad-navbar-height: 60px;
  --ad-sidebar-width: 290px;
  --ad-toc-width: 240px;
  --ad-content-max: 1400px;
  --ad-font: system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji";
  --ad-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  --ad-note: #54617a; --ad-note-bg: #f4f6f9;
  --ad-tip: #00894e; --ad-tip-bg: #e8f7ee;
  --ad-info: #0b6bcb; --ad-info-bg: #e7f2fd;
  --ad-warning: #a35d00; --ad-warning-bg: #fff6e0;
  --ad-danger: #c0262d; --ad-danger-bg: #fdecec;
  color-scheme: light;
}
html[data-theme="dark"] {
  --ad-primary: #6ea8fe;
  --ad-primary-dark: #4c8ffc;
  --ad-primary-light: #8fbcff;
  --ad-primary-soft: rgba(110, 168, 254, 0.12);
  --ad-bg: #18191c;
  --ad-bg-soft: #1f2125;
  --ad-bg-raised: #23252a;
  --ad-text: #e4e6eb;
  --ad-text-muted: #a3a9b5;
  --ad-border: #33363c;
  --ad-hover: rgba(255, 255, 255, 0.06);
  --ad-code-bg: #1e2026;
  --ad-code-inline-bg: rgba(255, 255, 255, 0.09);
  --ad-code-highlight: rgba(110, 168, 254, 0.14);
  --ad-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  --ad-shadow-lg: 0 12px 32px rgba(0, 0, 0, 0.5);
  --ad-note: #b6bfcf; --ad-note-bg: #262a31;
  --ad-tip: #4cd590; --ad-tip-bg: #17301f;
  --ad-info: #6cb4ff; --ad-info-bg: #142739;
  --ad-warning: #ffc55a; --ad-warning-bg: #33280f;
  --ad-danger: #ff7b81; --ad-danger-bg: #3a1a1c;
  color-scheme: dark;
}

*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; text-rendering: optimizeLegibility; scroll-padding-top: calc(var(--ad-navbar-height) + 0.75rem); }
body { margin: 0; font-family: var(--ad-font); font-size: 16px; line-height: 1.65; color: var(--ad-text); background: var(--ad-bg); min-height: 100vh; display: flex; flex-direction: column; overflow-wrap: break-word; }
a { color: var(--ad-primary); text-decoration: none; }
a:hover { text-decoration: underline; }
img { max-width: 100%; height: auto; }
button { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--ad-primary); outline-offset: 2px; }
.skip-link { position: absolute; left: 0.5rem; top: -100px; z-index: 1000; background: var(--ad-bg-raised); padding: 0.5rem 1rem; border-radius: var(--ad-radius); box-shadow: var(--ad-shadow-lg); }
.skip-link:focus { top: 0.5rem; }
.main-wrapper { flex: 1 0 auto; display: flex; flex-direction: column; width: 100%; }
.badge { display: inline-block; font-size: 0.75rem; font-weight: 600; padding: 0.1rem 0.6rem; border-radius: 999px; border: 1px solid var(--ad-border); color: var(--ad-text-muted); margin-bottom: 0.75rem; }

/* ─── Announcement ─────────────────────────────────────────────── */
.announcement-bar { position: relative; display: flex; align-items: center; justify-content: center; min-height: 2.25rem; padding: 0.35rem 2.75rem; background: var(--ad-primary-soft); border-bottom: 1px solid var(--ad-border); font-size: 0.9rem; text-align: center; }
.announcement-bar a { color: inherit; text-decoration: underline; }
.announcement-bar-close { position: absolute; right: 0.5rem; background: none; border: 0; cursor: pointer; opacity: 0.7; padding: 0.35rem; line-height: 0; }
.announcement-bar-close:hover { opacity: 1; }
html[data-announcement-dismissed="true"] .announcement-bar { display: none; }

/* ─── Navbar ───────────────────────────────────────────────────── */
.navbar { position: sticky; top: 0; z-index: 200; height: var(--ad-navbar-height); background: color-mix(in srgb, var(--ad-bg) 92%, transparent); backdrop-filter: saturate(180%) blur(8px); border-bottom: 1px solid var(--ad-border); transition: transform 0.2s ease; }
.navbar.is-hidden { transform: translateY(-100%); }
.navbar-inner { display: flex; align-items: center; justify-content: space-between; gap: 1rem; height: 100%; padding: 0 1rem; }
.navbar-items { display: flex; align-items: center; gap: 0.25rem; min-width: 0; }
.navbar-items--right { justify-content: flex-end; }
.navbar-brand { display: flex; align-items: center; gap: 0.5rem; margin-right: 1rem; color: var(--ad-text); white-space: nowrap; }
.navbar-brand:hover { text-decoration: none; }
.navbar-logo { height: 32px; width: auto; }
.navbar-title { font-size: 1.05rem; font-weight: 700; }
.logo-dark { display: none; }
html[data-theme="dark"] .logo-dark { display: inline; }
html[data-theme="dark"] .logo-light { display: none; }
.navbar-link { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.35rem 0.75rem; border-radius: 6px; color: var(--ad-text); font-weight: 500; font-size: 0.95rem; background: none; border: 0; cursor: pointer; white-space: nowrap; }
.navbar-link:hover { color: var(--ad-primary); text-decoration: none; }
.navbar-link.is-active { color: var(--ad-primary); }
.icon-external { margin-left: 0.25rem; opacity: 0.6; }
.navbar-dropdown { position: relative; }
.dropdown-menu { position: absolute; top: calc(100% + 0.25rem); left: 0; min-width: 11rem; list-style: none; margin: 0; padding: 0.4rem; background: var(--ad-bg-raised); border: 1px solid var(--ad-border); border-radius: var(--ad-radius); box-shadow: var(--ad-shadow-lg); visibility: hidden; opacity: 0; transform: translateY(-4px); transition: all 0.15s ease; z-index: 10; }
.navbar-items--right .dropdown-menu { left: auto; right: 0; }
.navbar-dropdown:hover .dropdown-menu, .navbar-dropdown:focus-within .dropdown-menu, .navbar-dropdown.is-open .dropdown-menu { visibility: visible; opacity: 1; transform: none; }
.dropdown-link { display: block; padding: 0.3rem 0.75rem; border-radius: 6px; color: var(--ad-text); font-size: 0.92rem; white-space: nowrap; }
.dropdown-link:hover { background: var(--ad-hover); text-decoration: none; }
.dropdown-link.is-active { color: var(--ad-primary); background: var(--ad-primary-soft); }
.color-mode-toggle { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; border-radius: 50%; background: none; border: 0; cursor: pointer; color: var(--ad-text); }
.color-mode-toggle:hover { background: var(--ad-hover); }
.color-mode-toggle .icon-moon { display: none; }
html[data-theme="dark"] .color-mode-toggle .icon-sun { display: none; }
html[data-theme="dark"] .color-mode-toggle .icon-moon { display: inline; }
.search-button { display: inline-flex; align-items: center; gap: 0.5rem; height: 2.25rem; padding: 0 0.6rem 0 0.75rem; margin-left: 0.25rem; border-radius: 999px; background: var(--ad-bg-soft); border: 1px solid var(--ad-border); color: var(--ad-text-muted); font-size: 0.9rem; cursor: pointer; }
.search-button:hover { border-color: var(--ad-primary); text-decoration: none; color: var(--ad-text); }
.search-button-kbd { font-family: var(--ad-font); font-size: 0.75rem; padding: 0 0.35rem; border: 1px solid var(--ad-border); border-radius: 4px; background: var(--ad-bg); }
.navbar-toggle { display: none; background: none; border: 0; padding: 0.25rem; margin-right: 0.25rem; cursor: pointer; color: var(--ad-text); line-height: 0; }
.navbar-sidebar, .navbar-sidebar-backdrop { display: none; }
.navbar-sidebar-separator { border: 0; border-top: 1px solid var(--ad-border); margin: 0.75rem 0; }

/* ─── Menu (sidebar) ───────────────────────────────────────────── */
.menu { font-size: 0.93rem; font-weight: 500; }
.menu-list { list-style: none; margin: 0; padding: 0; }
.menu-list .menu-list { padding-left: 0.85rem; margin-top: 0.15rem; }
.menu-item { margin-top: 0.15rem; }
.menu-link { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 0.38rem 0.75rem; border-radius: 6px; color: var(--ad-text-muted); line-height: 1.3; text-align: left; background: none; border: 0; cursor: pointer; }
.menu-link:hover { background: var(--ad-hover); color: var(--ad-text); text-decoration: none; }
.menu-link.is-active { color: var(--ad-primary); background: var(--ad-primary-soft); }
.menu-link.is-active-trail { color: var(--ad-text); }
.menu-heading { font-weight: 700; color: var(--ad-text); cursor: default; }
.menu-category-header { display: flex; align-items: stretch; gap: 0.1rem; }
.menu-category-header .menu-link { flex: 1; }
.menu-caret { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 2rem; border-radius: 6px; background: none; border: 0; cursor: pointer; color: var(--ad-text-muted); }
.menu-caret:hover { background: var(--ad-hover); }
.menu-caret .icon-chevron { transition: transform 0.15s ease; }
.menu-category.is-collapsed > .menu-category-header .icon-chevron { transform: rotate(-90deg); }
.menu-category.is-collapsed > .menu-list { display: none; }
.menu-item--html { padding: 0.38rem 0.75rem; }

/* ─── Docs layout ──────────────────────────────────────────────── */
.docs-wrapper { display: flex; flex: 1; width: 100%; }
.doc-sidebar { position: sticky; top: var(--ad-navbar-height); flex: none; width: var(--ad-sidebar-width); height: calc(100vh - var(--ad-navbar-height)); border-right: 1px solid var(--ad-border); display: flex; flex-direction: column; transition: width 0.2s ease; }
.doc-sidebar-inner { flex: 1; overflow-y: auto; padding: 0.75rem 0.5rem 2rem; scrollbar-width: thin; }
.sidebar-collapse-button { flex: none; height: 2.5rem; border: 0; border-top: 1px solid var(--ad-border); background: none; cursor: pointer; font-size: 1.2rem; color: var(--ad-text-muted); }
.sidebar-collapse-button:hover { background: var(--ad-hover); }
.sidebar-expand-button { display: none; position: sticky; top: var(--ad-navbar-height); height: calc(100vh - var(--ad-navbar-height)); width: 2rem; flex: none; border: 0; border-right: 1px solid var(--ad-border); background: var(--ad-bg-soft); cursor: pointer; font-size: 1.1rem; color: var(--ad-text-muted); }
html[data-sidebar-hidden="true"] .doc-sidebar { display: none; }
html[data-sidebar-hidden="true"] .sidebar-expand-button { display: block; }
.doc-main { flex: 1; min-width: 0; display: flex; justify-content: center; }
.doc-container { display: flex; width: 100%; max-width: var(--ad-content-max); padding: 1.5rem 1.5rem 3rem; gap: 2rem; }
.doc-content-col { flex: 1; min-width: 0; max-width: 860px; margin: 0 auto; }
.doc-container.has-toc .doc-content-col { margin: 0; }
.doc-toc-col { flex: none; width: var(--ad-toc-width); }
.toc { position: sticky; top: calc(var(--ad-navbar-height) + 1rem); max-height: calc(100vh - var(--ad-navbar-height) - 2rem); overflow-y: auto; border-left: 1px solid var(--ad-border); padding: 0.25rem 0 0.25rem 1rem; font-size: 0.85rem; }
.toc ul { list-style: none; margin: 0; padding: 0; }
.toc ul ul { padding-left: 0.9rem; }
.toc li { margin: 0.35rem 0; }
.toc-link { color: var(--ad-text-muted); display: block; line-height: 1.35; }
.toc-link:hover, .toc-link.is-active { color: var(--ad-primary); text-decoration: none; }
.toc-mobile { display: none; margin: 0 0 1rem; border: 1px solid var(--ad-border); border-radius: var(--ad-radius); background: var(--ad-bg-soft); font-size: 0.9rem; }
.toc-mobile > summary { cursor: pointer; padding: 0.5rem 1rem; font-weight: 600; }
.toc-mobile .toc-list { list-style: none; margin: 0; padding: 0 1rem 0.75rem; }
.toc-mobile ul ul { list-style: none; padding-left: 1rem; }
.toc-mobile li { margin: 0.3rem 0; }

.breadcrumbs ul { display: flex; flex-wrap: wrap; align-items: center; list-style: none; margin: 0 0 1rem; padding: 0; font-size: 0.82rem; }
.breadcrumbs-item { display: flex; align-items: center; }
.breadcrumbs-item + .breadcrumbs-item::before { content: "›"; margin: 0 0.4rem; color: var(--ad-text-muted); opacity: 0.7; }
.breadcrumbs-link { display: inline-flex; align-items: center; padding: 0.15rem 0.6rem; border-radius: 999px; background: var(--ad-bg-soft); color: var(--ad-text-muted); }
.breadcrumbs-link:hover { color: var(--ad-primary); text-decoration: none; }
.breadcrumbs-item.is-active .breadcrumbs-link { color: var(--ad-primary); background: var(--ad-primary-soft); font-weight: 600; }
.breadcrumbs-home { padding: 0.2rem 0.45rem; background: none; }

.version-banner { margin-bottom: 1rem; padding: 0.75rem 1rem; border-radius: var(--ad-radius); background: var(--ad-warning-bg); color: var(--ad-text); border-left: 4px solid var(--ad-warning); font-size: 0.92rem; }

.doc-footer { margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid var(--ad-border); font-size: 0.9rem; }
.doc-footer-meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; margin-top: 0.75rem; }
.last-updated { color: var(--ad-text-muted); font-style: italic; }
.doc-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.tags { display: inline-flex; flex-wrap: wrap; gap: 0.4rem; list-style: none; margin: 0; padding: 0; }
.tag { display: inline-block; padding: 0.1rem 0.65rem; border: 1px solid var(--ad-border); border-radius: 999px; font-size: 0.82rem; color: var(--ad-text-muted); }
.tag:hover { border-color: var(--ad-primary); color: var(--ad-primary); text-decoration: none; }
.tag-count { opacity: 0.7; margin-left: 0.2rem; }

.pagination-nav { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 2.5rem; }
.pagination-nav-link { display: block; padding: 0.9rem 1rem; border: 1px solid var(--ad-border); border-radius: var(--ad-radius); color: var(--ad-text); transition: border-color 0.15s; }
.pagination-nav-link:hover { border-color: var(--ad-primary); text-decoration: none; }
.pagination-nav-link--next { grid-column: 2; text-align: right; }
.pagination-nav-sublabel { font-size: 0.8rem; color: var(--ad-text-muted); margin-bottom: 0.2rem; }
.pagination-nav-label { font-weight: 600; color: var(--ad-primary); word-break: break-word; }

/* ─── Markdown ─────────────────────────────────────────────────── */
.markdown { font-size: 1rem; }
.markdown h1, .doc-content-col > header h1, .generated-index-header h1 { font-size: 2.4rem; line-height: 1.2; margin: 0 0 1.25rem; letter-spacing: -0.02em; }
.markdown h2 { font-size: 1.75rem; line-height: 1.3; margin: 2.25rem 0 1rem; letter-spacing: -0.01em; }
.markdown h3 { font-size: 1.35rem; margin: 1.75rem 0 0.75rem; }
.markdown h4 { font-size: 1.1rem; margin: 1.5rem 0 0.6rem; }
.markdown h5, .markdown h6 { font-size: 1rem; margin: 1.25rem 0 0.5rem; }
.markdown > div > :first-child, .markdown > :first-child { margin-top: 0; }
.markdown p, .markdown ul, .markdown ol, .markdown table, .markdown blockquote, .markdown details, .markdown pre, .markdown .code-block, .markdown .admonition, .markdown .tabs-container { margin-top: 0; margin-bottom: 1.25rem; }
.markdown li + li { margin-top: 0.25rem; }
.markdown li > ul, .markdown li > ol { margin-top: 0.25rem; margin-bottom: 0; }
.markdown hr { border: 0; border-top: 1px solid var(--ad-border); margin: 2rem 0; }
.markdown blockquote { margin-left: 0; padding: 0 1rem; border-left: 4px solid var(--ad-border); color: var(--ad-text-muted); }
.markdown table { display: block; overflow-x: auto; border-collapse: collapse; width: max-content; max-width: 100%; }
.markdown th, .markdown td { border: 1px solid var(--ad-border); padding: 0.5rem 0.8rem; text-align: left; }
.markdown th { background: var(--ad-bg-soft); font-weight: 600; }
.markdown tr:nth-child(2n) td { background: color-mix(in srgb, var(--ad-bg-soft) 50%, transparent); }
.markdown img { border-radius: 4px; }
.markdown kbd { font-family: var(--ad-font-mono); font-size: 0.82em; padding: 0.1rem 0.4rem; border: 1px solid var(--ad-border); border-bottom-width: 2px; border-radius: 4px; background: var(--ad-bg-soft); }
.markdown :not(pre) > code { font-family: var(--ad-font-mono); font-size: 0.875em; padding: 0.1rem 0.35rem; border-radius: 4px; background: var(--ad-code-inline-bg); border: 1px solid color-mix(in srgb, var(--ad-border) 60%, transparent); }
.markdown a code { color: inherit; }
.markdown .anchor { position: relative; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.footnotes { margin-top: 2rem; font-size: 0.9em; border-top: 1px solid var(--ad-border); }
.hash-link { opacity: 0; padding-left: 0.4rem; color: var(--ad-primary); transition: opacity 0.15s; text-decoration: none; user-select: none; }
.hash-link::before { content: "#"; }
.anchor:hover .hash-link, .hash-link:focus { opacity: 1; text-decoration: none; }
.markdown input[type="checkbox"] { margin-right: 0.4rem; }
.markdown li:has(> input[type="checkbox"]) { list-style: none; margin-left: -1.25rem; }
.mdx-unsupported code { color: var(--ad-danger); }
.mdx-highlight { border-radius: 4px; padding: 0.1rem 0.25rem; }

/* ─── Code blocks ──────────────────────────────────────────────── */
.code-block { position: relative; border-radius: var(--ad-radius); background: var(--ad-code-bg); border: 1px solid var(--ad-border); overflow: hidden; font-size: 0.875rem; }
.code-block-title { padding: 0.55rem 1rem; border-bottom: 1px solid var(--ad-border); font-family: var(--ad-font-mono); font-size: 0.8rem; font-weight: 600; color: var(--ad-text-muted); }
.code-block-content { position: relative; }
.code-block pre { margin: 0; padding: 0.9rem 0; overflow-x: auto; background: transparent !important; font-family: var(--ad-font-mono); line-height: 1.55; tab-size: 2; }
.code-block code { display: block; min-width: max-content; font-family: inherit; }
.code-block .line { display: inline-block; min-width: 100%; padding: 0 1rem; }
.code-block .line.highlighted { background: var(--ad-code-highlight); box-shadow: inset 3px 0 0 var(--ad-primary); }
.code-block--line-numbers code { counter-reset: line; }
.code-block--line-numbers .line::before { counter-increment: line; content: counter(line); display: inline-block; width: 2.2em; margin-right: 1rem; text-align: right; color: var(--ad-text-muted); opacity: 0.55; user-select: none; }
.shiki span { color: var(--shiki-light); }
html[data-theme="dark"] .shiki span { color: var(--shiki-dark); }
.copy-button { position: absolute; top: 0.5rem; right: 0.5rem; display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; border-radius: 6px; border: 1px solid var(--ad-border); background: var(--ad-bg-raised); color: var(--ad-text-muted); cursor: pointer; opacity: 0; transition: opacity 0.15s; }
.code-block:hover .copy-button, .copy-button:focus-visible, .copy-button.is-copied { opacity: 1; }
.copy-button.is-copied { color: var(--ad-tip); border-color: var(--ad-tip); }
.mermaid-diagram { margin-bottom: 1.25rem; overflow-x: auto; text-align: center; }
.mermaid-diagram pre.mermaid { background: none; border: 0; font-family: var(--ad-font-mono); text-align: left; }
.mermaid-diagram pre.mermaid[data-processed="true"] { text-align: center; }

/* ─── Admonitions ──────────────────────────────────────────────── */
.admonition { --c: var(--ad-note); --bg: var(--ad-note-bg); padding: 0.9rem 1.1rem; border-radius: var(--ad-radius); border-left: 5px solid var(--c); background: var(--bg); }
.admonition--tip, .admonition--success { --c: var(--ad-tip); --bg: var(--ad-tip-bg); }
.admonition--info { --c: var(--ad-info); --bg: var(--ad-info-bg); }
.admonition--warning { --c: var(--ad-warning); --bg: var(--ad-warning-bg); }
.admonition--danger { --c: var(--ad-danger); --bg: var(--ad-danger-bg); }
.admonition-heading { display: flex; align-items: center; gap: 0.4rem; margin-bottom: 0.4rem; font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; color: var(--c); }
.admonition-icon { display: inline-flex; }
.admonition-content > :last-child { margin-bottom: 0; }
.admonition-content a { color: var(--c); text-decoration: underline; }
.admonition .code-block { background: var(--ad-bg); }

/* ─── Tabs, details, cards ─────────────────────────────────────── */
.tabs { display: flex; overflow-x: auto; border-bottom: 1px solid var(--ad-border); margin-bottom: 1rem; }
.tabs-item { padding: 0.55rem 1rem; border: 0; border-bottom: 3px solid transparent; background: none; cursor: pointer; color: var(--ad-text-muted); font-weight: 600; white-space: nowrap; border-radius: 6px 6px 0 0; }
.tabs-item:hover { background: var(--ad-hover); }
.tabs-item--active { color: var(--ad-primary); border-bottom-color: var(--ad-primary); }
.tab-panel > :last-child { margin-bottom: 0; }
.details { border: 1px solid var(--ad-border); border-radius: var(--ad-radius); background: var(--ad-bg-soft); padding: 0 1rem; }
.details > summary { cursor: pointer; padding: 0.7rem 0; font-weight: 600; list-style-position: outside; margin-left: 1rem; }
.details[open] > summary { border-bottom: 1px solid var(--ad-border); margin-bottom: 0.75rem; }
.details-content { padding-bottom: 0.25rem; }
.doc-card-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
.doc-card-link { display: block; height: 100%; padding: 1.1rem 1.25rem; border: 1px solid var(--ad-border); border-radius: var(--ad-radius); box-shadow: var(--ad-shadow); color: var(--ad-text); transition: border-color 0.15s, box-shadow 0.15s; }
.doc-card-link:hover { border-color: var(--ad-primary); box-shadow: var(--ad-shadow-lg); text-decoration: none; }
.doc-card-title { font-size: 1.1rem; margin: 0 0 0.35rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.doc-card-description { margin: 0; font-size: 0.88rem; color: var(--ad-text-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.generated-index-description { color: var(--ad-text-muted); font-size: 1.1rem; margin: -0.5rem 0 1.5rem; }
.tag-doc-item { padding: 1rem 0; border-bottom: 1px solid var(--ad-border); }
.tag-doc-item h2 { margin: 0 0 0.25rem; font-size: 1.2rem; }
.tag-doc-item p { margin: 0; color: var(--ad-text-muted); }
.tags-group h2 { border-bottom: 1px solid var(--ad-border); padding-bottom: 0.25rem; }

/* ─── Blog ─────────────────────────────────────────────────────── */
.blog-wrapper { display: flex; gap: 2rem; width: 100%; max-width: var(--ad-content-max); margin: 0 auto; padding: 2rem 1.5rem 3rem; }
.blog-sidebar { flex: none; width: 220px; font-size: 0.9rem; }
.blog-sidebar nav { position: sticky; top: calc(var(--ad-navbar-height) + 2rem); }
.blog-sidebar-title { font-weight: 700; margin-bottom: 0.75rem; }
.blog-sidebar ul { list-style: none; margin: 0; padding: 0; }
.blog-sidebar li { margin: 0.5rem 0; }
.blog-sidebar a { color: var(--ad-text-muted); }
.blog-main { flex: 1; min-width: 0; max-width: 860px; }
.blog-main.has-toc { display: flex; gap: 2rem; max-width: none; }
.blog-post-col { flex: 1; min-width: 0; max-width: 860px; }
.blog-post { margin-bottom: 3rem; }
.blog-post--card { padding-bottom: 2rem; border-bottom: 1px solid var(--ad-border); }
.blog-post-title { font-size: 2.2rem; line-height: 1.2; margin: 0 0 0.4rem; }
.blog-post--card .blog-post-title { font-size: 1.8rem; }
.blog-post-title a { color: var(--ad-text); }
.blog-post-meta { color: var(--ad-text-muted); font-size: 0.9rem; margin-bottom: 1rem; }
.blog-authors { display: flex; flex-wrap: wrap; gap: 1.25rem; margin-bottom: 1.5rem; }
.blog-author { display: flex; align-items: center; gap: 0.6rem; }
.blog-author-avatar { border-radius: 50%; }
.blog-author-name { font-weight: 600; }
.blog-author-title { color: var(--ad-text-muted); }
.blog-post-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; }
.blog-list-header { margin-bottom: 2rem; }

/* ─── Pages, search, 404 ───────────────────────────────────────── */
.page-main { display: flex; gap: 2rem; width: 100%; max-width: var(--ad-content-max); margin: 0 auto; padding: 2rem 1.5rem 3rem; justify-content: center; }
.page-content-col { flex: 1; min-width: 0; max-width: 860px; }
.not-found { text-align: center; padding-top: 4rem; }
.search-page-form { position: relative; margin-bottom: 1.5rem; }
.search-page-icon { position: absolute; left: 0.9rem; top: 50%; transform: translateY(-50%); color: var(--ad-text-muted); line-height: 0; }
.search-page-input, .search-modal-input { width: 100%; padding: 0.75rem 1rem 0.75rem 2.6rem; font: inherit; font-size: 1.05rem; color: var(--ad-text); background: var(--ad-bg); border: 1px solid var(--ad-border); border-radius: var(--ad-radius); }
.search-page-input:focus, .search-modal-input:focus { outline: 2px solid var(--ad-primary); outline-offset: -1px; }
.search-results { list-style: none; margin: 0; padding: 0; }
.search-result a { display: block; padding: 0.75rem 1rem; border-radius: var(--ad-radius); color: var(--ad-text); }
.search-result a:hover, .search-result.is-selected a { background: var(--ad-primary-soft); text-decoration: none; }
.search-result-title { font-weight: 600; color: var(--ad-primary); }
.search-result-path { font-size: 0.78rem; color: var(--ad-text-muted); }
.search-result-excerpt { font-size: 0.88rem; color: var(--ad-text-muted); margin-top: 0.2rem; }
.search-result mark { background: color-mix(in srgb, var(--ad-primary) 22%, transparent); color: inherit; border-radius: 2px; }
.search-count { color: var(--ad-text-muted); font-size: 0.9rem; margin-bottom: 0.75rem; }
.search-modal { position: fixed; inset: 0; z-index: 500; display: flex; align-items: flex-start; justify-content: center; padding: 10vh 1rem 1rem; background: rgba(0, 0, 0, 0.45); }
.search-modal[hidden] { display: none; }
.search-modal-box { width: 100%; max-width: 640px; max-height: 75vh; display: flex; flex-direction: column; background: var(--ad-bg-raised); border-radius: 12px; box-shadow: var(--ad-shadow-lg); overflow: hidden; }
.search-modal-head { position: relative; padding: 0.75rem; border-bottom: 1px solid var(--ad-border); }
.search-modal-head .search-page-icon { left: 1.65rem; }
.search-modal-body { overflow-y: auto; padding: 0.5rem; }
.search-modal-empty { padding: 1.5rem; text-align: center; color: var(--ad-text-muted); }

/* ─── Footer ───────────────────────────────────────────────────── */
.footer { flex: none; padding: 2.5rem 1rem; background: var(--ad-bg-soft); border-top: 1px solid var(--ad-border); font-size: 0.92rem; }
.footer--dark { --ad-bg-soft: #22252b; --ad-text: #e8eaed; --ad-text-muted: #b3b9c4; --ad-border: #343841; --ad-primary: #8fbcff; color: var(--ad-text); }
.footer-inner { max-width: var(--ad-content-max); margin: 0 auto; }
.footer-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1.5rem; margin-bottom: 1.5rem; }
.footer-title { font-weight: 700; margin-bottom: 0.6rem; color: var(--ad-text); }
.footer-items { list-style: none; margin: 0; padding: 0; }
.footer-item { margin: 0.35rem 0; }
.footer-link { color: var(--ad-text-muted); }
.footer-link:hover { color: var(--ad-primary); }
.footer-bottom { text-align: center; color: var(--ad-text-muted); }
.footer-logo { display: inline-block; margin-bottom: 0.75rem; }

/* ─── Responsive ───────────────────────────────────────────────── */
@media (max-width: 1200px) {
  .doc-toc-col { display: none; }
  .toc-mobile { display: block; }
  .blog-main.has-toc .doc-toc-col { display: none; }
}
@media (max-width: 996px) {
  .navbar-toggle { display: inline-flex; }
  .navbar-items--left > :not(.navbar-toggle):not(.navbar-brand), .navbar-items--right > :not(.search-button):not(.color-mode-toggle) { display: none; }
  .navbar-items--right > .color-mode-toggle { display: none; }
  .search-button-label, .search-button-kbd { display: none; }
  .search-button { padding: 0 0.55rem; }
  .doc-sidebar, .sidebar-expand-button, html[data-sidebar-hidden="true"] .sidebar-expand-button { display: none; }
  .doc-container { padding: 1rem 1rem 2.5rem; }
  .blog-wrapper { flex-direction: column; padding: 1.25rem 1rem 2.5rem; }
  .blog-sidebar { display: none; }
  .page-main { padding: 1.25rem 1rem 2.5rem; }
  .markdown h1, .doc-content-col > header h1 { font-size: 2rem; }
  .navbar-sidebar { display: block; position: fixed; top: 0; bottom: 0; left: 0; width: min(85vw, 320px); background: var(--ad-bg); box-shadow: var(--ad-shadow-lg); transform: translateX(-100%); transition: transform 0.2s ease; z-index: 300; overflow-y: auto; padding: 0 0.75rem 2rem; visibility: hidden; }
  .navbar-sidebar-backdrop { display: block; position: fixed; inset: 0; background: rgba(0, 0, 0, 0.5); opacity: 0; visibility: hidden; transition: opacity 0.2s ease; z-index: 250; }
  html.navbar-sidebar-open .navbar-sidebar { transform: none; visibility: visible; }
  html.navbar-sidebar-open .navbar-sidebar-backdrop { opacity: 1; visibility: visible; }
  html.navbar-sidebar-open { overflow: hidden; }
  .navbar-sidebar-brand { display: flex; align-items: center; justify-content: space-between; height: var(--ad-navbar-height); border-bottom: 1px solid var(--ad-border); margin-bottom: 0.75rem; }
  .navbar-sidebar-close { background: none; border: 0; padding: 0.4rem; cursor: pointer; line-height: 0; }
}
@media (max-width: 600px) {
  .pagination-nav { grid-template-columns: 1fr; }
  .pagination-nav-link--next { grid-column: 1; }
  .navbar-title { display: none; }
}
@media print {
  .navbar, .doc-sidebar, .doc-toc-col, .footer, .pagination-nav, .copy-button, .announcement-bar, .sidebar-expand-button { display: none !important; }
}
`;
