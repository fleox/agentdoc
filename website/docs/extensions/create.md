---
title: Create an extension
description: Scaffold, build, check, preview with screenshots, pack and install a theme, component or module.
sidebar_position: 3
---

## Scaffold

```bash
agentdoc ext new theme acme-docs --author "Acme"        # or: component, module
cd acme-docs && npm install
```

The project has its own `package.json` (scripts pinned to the CLI version that created it), a Vite config that keeps the runtime external and emits one `dist/bundle.js`, `tsconfig.json` mapped to `types/agentdoc-runtime.d.ts` (the [runtime API](./runtime-api.md) typings), `manifest.json`, `src/index.tsx` and `src/style.css`.

## Build, check, preview

```bash
npm run typecheck && npm run build
agentdoc ext check .                         # validates and loads it like AgentDoc does, renders the demo site
agentdoc ext preview . --out preview --screenshots
```

- `ext check` validates the manifest, sizes, imports and default export, loads the bundle in a throw-away project, lists what it registers (theme, components, hooks, AI tools, settings page), calls the AI tools that need no input, and renders the starter demo site with it. It exits with 1 when the extension would not load.
- `ext preview` writes the whole demo site with the extension into a folder (a theme is selected, components get a `/docs/extension-demo` page, module hooks run). `--screenshots` captures desktop and mobile PNGs with a local Chrome, Chromium or Edge. Combine a theme and components: `agentdoc ext preview ../acme-docs ../acme-blocks --out preview`.

## Pack and install

```bash
agentdoc ext pack .                          # acme-docs-0.1.0.zip
agentdoc ext install . --dir ../docs         # plan
agentdoc ext install . --dir ../docs --select --yes
```

`ext install` loads the bundle in a throw-away project first and refuses a package that fails. For a new release, bump `version` in `manifest.json` and install again: it upgrades in place.

## Examples

The AgentDoc repository ships three tested examples in `external/` (`npm run build:examples` builds their ZIPs into `dist/extensions/`):

- `external/themes/paper` — a theme extending `default`: custom doc and 404 templates, paper tones, suggested serif fonts.
- `external/components/api-endpoint` — `<ApiEndpoint>` and `<Param>`.
- `external/modules/feedback` — a `page.html` hook (the widget goes at the end of the article), `client.js`, a settings page and the `feedback_settings` AI tool.

## Themes

```tsx
import { defineTheme, RawHtml, type DocTemplateProps } from "@agent-doc/runtime";

function Doc(p: DocTemplateProps) {
  return (
    <article className="markdown">
      {p.showTitle ? <h1>{p.title}</h1> : null}
      <RawHtml html={p.html} />
    </article>
  );
}

export default defineTheme({ id: "acme-docs", apiVersion: "1.0.0", name: "Acme Docs", extends: "default", templates: { doc: Doc } });
```

`extends: "default"` (or `"minimal"`) inherits every template you don't define, the stylesheet, the client script and the appearance support. Templates receive serializable props (resolved sidebar, TOC, breadcrumbs, the page HTML, translated strings) and run once at build time: no hooks or state; interactivity goes in `client.js`. Style with the `--ad-*` variables so the project's [design](./appearance.md) applies.

## Components

```ts
import { attrString, defineComponents, escapeHtml } from "@agent-doc/runtime";

export default defineComponents({
  id: "acme-blocks",
  apiVersion: "1.0.0",
  components: {
    Callout: {
      kind: "block",
      render(node, api) {
        const title = attrString(node.attrs, "title");
        return `<div class="callout">${title ? `<b>${escapeHtml(title)}</b>` : ""}${api.renderChildren(node.children)}</div>`;
      },
    },
  },
});
```

Attributes are literals, never evaluated. Escape every value; report misuse with `api.report({ rule: "unsupported-mdx", message, line: node.line })` so `agentdoc lint` shows it. Names are PascalCase and can't replace built-ins.

## Modules

```ts
import { defineModule, escapeHtml } from "@agent-doc/runtime";

export default defineModule({
  id: "acme-banner",
  apiVersion: "1.0.0",
  register(api) {
    api.addFilter("page.bodyEnd", (html, info) => (info.kind === "doc" ? [...html, `<aside>${escapeHtml("Beta")}</aside>`] : html));
  },
});
```

| Hook | Value |
|---|---|
| `markdown.source` | Markdown body of a doc / post / page before rendering |
| `page.head` | `string[]` of tags added to `<head>` |
| `page.bodyEnd` | `string[]` of HTML added before `</body>` |
| `page.html` | the final HTML of a page |
| `publish.extraFiles` | extra files of the site (`{ "path": content }`) |

Modules can also declare a `settingsPage` (Settings → Extensions, stored with `ops.setModuleConfig`), `aiTools` (exposed by MCP, the assistant and `agentdoc tools`), `components`, `css` and `clientJs`. Keep hooks fast and deterministic: unchanged files are skipped by hash when publishing.
