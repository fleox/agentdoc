---
title: How extensions work
description: Themes, MDX components and modules — packaged as a ZIP, stored in the project, loaded by every build (admin, CLI, CI) without rebuilding AgentDoc.
sidebar_position: 2
---

AgentDoc renders sites itself and never executes the content of your pages. Extensions are how you add **code you trust** to that renderer:

| Kind | Adds | Example |
|---|---|---|
| `theme` | The templates (React components rendered once, at build time, to static HTML), stylesheet and small client script of the **published site**. | `paper`: an editorial theme with a numbered contents column and margin notes. |
| `component` | MDX tags authors can use in pages, rendered at build time to static HTML. | `api-endpoint`: `<ApiEndpoint method="POST" path="/v1/…">` with a parameters table. |
| `module` | Publish hooks (`page.head`, `page.bodyEnd`, `page.html`, `markdown.source`, `publish.extraFiles`), an admin settings page, AI tools, MDX components, site CSS / JS. | `feedback`: a "Was this page helpful?" widget on every doc page. |

## Packages

An extension is a ZIP:

```text
manifest.json   { id, kind, name, version, apiVersion, description, author?, homepage?,
                  entry: "bundle.js", style?: "style.css", client?: "client.js", icon? }
bundle.js       one ES module; its default export is defineTheme / defineComponents / defineModule({...})
style.css       optional: CSS published with the site
client.js       optional: a small vanilla script published with the site (every page)
```

Limits: bundle 1.5 MB, style 256 KB, client 128 KB, ZIP 4 MB. `bundle.js` may import only `react`, `react/jsx-runtime`, `react-dom`, `react-i18next` and `@agent-doc/runtime` (the host provides them); everything else is bundled.

## Where they live and when they run

- Installing stores the package in the project: `.agentdoc/extensions/<id>.json` (committed with the docs, like the rest of the configuration).
- **Every build loads the enabled extensions first** — the admin's publish and preview, `agentdoc build`, `publish` and `serve`, a CI job — so every front door produces the same site.
- A theme is used when it is the site theme (`theme.id` in `agentdoc.config.json`). A disabled or uninstalled theme falls back to `default` with a build warning.
- Disabling keeps the package and the module configuration; uninstalling keeps the module configuration (`.agentdoc/config/modules.json`).

## Trust

Installing runs third-party code whenever the site is built and in the admin of everyone who opens it. The admin shows the manifest (author, version, size, client script) and requires an "I trust the author" checkbox; the CLI prints a plan and needs `--yes`. Installing is never an AI tool. If an extension breaks something, disable it (`agentdoc ext disable <id> --yes`), run one CLI command with `AGENTDOC_SAFE=1`, or open the admin with `?safe=1`.

## Managing them

**Settings → Extensions** in the admin: drop a ZIP, review, trust, install; enable / disable; use a theme as the site theme; open a module's settings; export; uninstall. Or the CLI:

```bash
agentdoc ext install paper-1.0.0.zip --select      # plan
agentdoc ext install paper-1.0.0.zip --select --yes
agentdoc ext list
agentdoc ext disable feedback --yes
agentdoc ext enable minimal-pro --select --yes
agentdoc ext export api-endpoint --out api-endpoint.zip
agentdoc ext uninstall paper --yes
```

Agents can list them and switch them on and off (`list_extensions`, `set_extension_enabled`), not install them.
