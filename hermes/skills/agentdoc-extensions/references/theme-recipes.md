# Theme recipes

A theme decides how the PUBLISHED site looks: the HTML of every page type (React templates rendered once, at build time, to static HTML), its stylesheet and a small vanilla client script. Readers never download React.

## Anatomy

```tsx
import { defineTheme, RawHtml, TocList, t, type DocTemplateProps } from "@agent-doc/runtime";

function Doc(p: DocTemplateProps) {
  return (
    <article className="markdown">
      {p.showTitle ? <h1>{p.title}</h1> : null}
      <RawHtml html={p.html} />
      {p.toc.length ? <TocList items={p.toc} /> : null}
    </article>
  );
}

export default defineTheme({
  id: "acme-docs",            // = manifest.json id
  apiVersion: "1.0.0",        // = manifest.json apiVersion
  name: "Acme Docs",
  extends: "default",         // inherit every template, the CSS, the client script and appearanceCss
  templates: { doc: Doc },    // replace only what you need
  appearanceDefaults: { accent: "#0f766e", font: "inter", codeTheme: "vitesse" },
});
```

- `extends: "default"` (default) or `"minimal"`: missing templates, the stylesheet (`cssText`), the client script and `appearanceCss` come from that built-in theme; your `css` / `style.css` and `clientJs` / `client.js` are appended. `extends: "none"`: provide every template (`base, doc, docIndex, blogList, blogPost, page, notFound, search, redirect`) and all CSS / JS yourself.
- Templates receive **serializable props only** (`types/agentdoc-runtime.d.ts`: `DocTemplateProps`, `BaseProps`, `SiteChrome`…): URLs already include the baseUrl, Markdown is already HTML (`p.html`, render it with `RawHtml`), strings are already translated (`t(site, "theme.common.editThisPage")`).
- No hooks, no state, no effects in templates: they run once with `renderToStaticMarkup`. Interactivity goes in `client.js` (vanilla, deferred, every page).
- `base` is the whole document (`<html>`, `<head>` via the `Head` helper, navbar, footer). Replacing it means re-implementing the color mode toggle, search button and mobile menu that the default client script drives - prefer overriding `doc`, `docIndex`, `page`, `notFound` and CSS.

## Appearance support

The project's appearance (Settings, Design / `agentdoc appearance`) becomes CSS through the theme's `appearanceCss(appearance)`; inherited themes get the built-in one, which overrides the `--ad-*` variables only for values the project sets:

| Variable | Meaning |
|---|---|
| `--ad-primary`, `--ad-primary-dark`, `--ad-primary-light`, `--ad-primary-soft` | accent (readable step per color mode) |
| `--ad-bg`, `--ad-bg-soft`, `--ad-bg-raised`, `--ad-text`, `--ad-text-muted`, `--ad-border`, `--ad-hover` | neutral grays |
| `--ad-radius` | corners |
| `--ad-font`, `--ad-font-heading`, `--ad-font-mono` | fonts (Google fonts are linked by AgentDoc when chosen) |
| `--ad-code-bg`, `--ad-code-inline-bg`, `--ad-code-highlight` | code blocks |
| `--ad-note`, `--ad-tip`, `--ad-info`, `--ad-warning`, `--ad-danger` (+ `-bg`) | admonitions |

Write your CSS with these variables and both light (`:root`) and dark (`html[data-theme="dark"]`) work. A theme can pass its own `appearanceCss(a)` (for example `(a) => docsAppearanceCss(a) + extra`).

`appearanceDefaults` are suggestions: they apply only where the project set nothing.

## Example: the "paper" theme

`external/themes/paper` in the AgentDoc repository: extends default, replaces the doc page (numbered contents column, serif title, margin notes for the table of contents) and the 404 page, ships `style.css` with paper tones, suggests serif fonts and a crimson accent. Read it for a complete, tested example.

## Select it

```bash
python3 <skill dir>/scripts/agentdoc.py ext install acme-docs-1.0.0.zip --select --json
python3 <skill dir>/scripts/agentdoc.py ext install acme-docs-1.0.0.zip --select --yes --json
```

`ext enable <id> --select` selects an installed theme; `config set --set theme.id=default` goes back. A disabled or uninstalled theme falls back to `default` with a build warning.
