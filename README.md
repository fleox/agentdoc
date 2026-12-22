<p align="center">
  <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/logo.png" width="160" height="160" alt="AgentDoc">
</p>

<h1 align="center">AgentDoc</h1>

<p align="center">
  <strong>The docs platform your AI agent can write and maintain.</strong><br>
  Docusaurus-compatible docs, sidebars, versions, translations, blog and search, rendered to a 100 % static site.<br>
  Your files stay in your repository, bucket or folder. No server to run, no build pipeline to babysit.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@fleox/agentdoc"><img src="https://img.shields.io/npm/v/@fleox/agentdoc?color=3d6bff&label=npm" alt="npm version"></a>
  <a href="https://github.com/fleox/agentdoc/actions/workflows/ci.yml"><img src="https://github.com/fleox/agentdoc/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/@fleox/agentdoc"><img src="https://img.shields.io/node/v/@fleox/agentdoc?color=339933" alt="Node.js version"></a>
  <a href="#claude-code"><img src="https://img.shields.io/badge/Claude%20Code-plugin-d97757" alt="Claude Code plugin"></a>
  <a href="#mcp-server"><img src="https://img.shields.io/badge/MCP-server-0ea5e9" alt="MCP server"></a>
  <a href="https://github.com/fleox/agentdoc/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial-6b7280" alt="License"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#the-admin">Admin</a> ·
  <a href="#make-it-yours">Design</a> ·
  <a href="#docusaurus-compatibility">Docusaurus</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#the-agentdoc-cli">CLI</a> ·
  <a href="#mcp-server">MCP</a> ·
  <a href="https://github.com/fleox/agentdoc/tree/main/website/docs">Docs</a> ·
  <a href="https://github.com/fleox/agentdoc/blob/main/changelog.json">Changelog</a>
</p>

<p align="center">
  <a href="https://cdn.jsdelivr.net/gh/fleox/agentdoc@main/.github/assets/agentdoc-demo.mp4">
    <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/video-poster.jpg" width="900" alt="Watch the demo: real Claude Code sessions migrate a Docusaurus site to AgentDoc, document a new feature, release a version and translate it, then a tour of the admin">
  </a>
  <br><sub>▶️ <a href="https://cdn.jsdelivr.net/gh/fleox/agentdoc@main/.github/assets/agentdoc-demo.mp4">Watch the demo</a> (2 min 12 s): three real Claude Code sessions (migrate a Docusaurus site, document a new feature, release and translate; the agent's work sped up, labelled on screen), then the admin, the design presets and publishing.</sub>
</p>

---

## Why AgentDoc

<table>
<tr>
<td width="33%" valign="top">
<h3>🤖 Agent-native</h3>
<p>Every action is a CLI command with JSON output, an MCP tool and a tool of the in-admin assistant. Skills teach agents to write <b>good</b> docs: the right page type, your style guide, relative links, <b>lint before publish</b> and a plan before anything destructive.</p>
</td>
<td width="33%" valign="top">
<h3>📄 Plain Docusaurus files</h3>
<p>A project is a Docusaurus folder (<code>docs/</code>, <code>_category_.json</code>, <code>sidebars.json</code>, <code>versioned_docs/</code>, <code>i18n/</code>, <code>blog/</code>) plus one <code>agentdoc.config.json</code>, in <i>your</i> repository. Import an existing site, edit by hand, export back any time.</p>
</td>
<td width="33%" valign="top">
<h3>🗂️ Nothing to run</h3>
<p>AgentDoc renders the site itself, in your browser or in Node, in seconds, and uploads <b>only the files that changed</b> to any static host: GitHub, GitLab or Cloudflare Pages, an S3 bucket, a folder. No Docusaurus / webpack build, no server of ours, no account.</p>
</td>
</tr>
</table>

## Quick start

### With an AI agent

<a id="claude-code"></a>**Claude Code**

```text
/plugin marketplace add fleox/agentdoc
/plugin install agentdoc@agentdoc
```

Then just ask:

> *Our docs are a Docusaurus site in acme-docs/. Move them to AgentDoc in site/, fix whatever lint finds, give the site a violet look with the Inter font, then publish it to the public/ folder so I can open it.*

<p align="center">
  <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/demo-migrate.gif" width="820" alt="A real Claude Code session: from one request, the agent imports the Acme Widgets Docusaurus site into AgentDoc, lints it and fixes the unsupported MDX, applies the violet preset and publishes the site to a folder; it ends on the published site">
  <br><sub>A real, unedited Claude Code session with the published plugin. The agent's work is sped up (labelled); typing and the answer play in real time. It ends on the site the agent published.</sub>
</p>

> *Acme Widgets 2.1 adds webhooks: signed POST requests (HMAC-SHA256 in an X-Acme-Signature header), events widget.created, widget.updated, widget.deleted and source.failed, retried 5 times with exponential backoff. Document them in acme-docs/: a how-to guide to receive and verify webhooks and a reference page of the event types, linked from the guides index. Lint, then build a preview into preview/.*

<p align="center">
  <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/demo-write.gif" width="820" alt="A real Claude Code session: the agent reads neighbouring pages, writes a how-to guide and a reference page for webhooks, links them from the guides index and the reference overview, lints and builds a preview; it ends on the new guide in the built site">
  <br><sub>The agent picks the page types (a how-to and a reference), matches the neighbouring pages, links them, lints and builds. Sped up while the agent works (labelled).</sub>
</p>

<details>
<summary><b>And a third one: <i>"Snapshot the docs as version 2.1 and translate Getting started into French"</i></b></summary>
<p align="center">
  <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/demo-release.gif" width="820" alt="A real Claude Code session: the agent creates version 2.1, adds the French locale, translates the Getting started pages through the translate loop, lints and builds; it ends on the French Quick start page with the version and language menus">
  <br><sub>Release day: <code>versions create 2.1</code>, then the <code>translate</code> loop (each translation records the hash of its source, so stale pages are flagged later). Sped up while the agent works (labelled).</sub>
</p>
</details>

| Agent | Setup |
|---|---|
| **Claude Code** | the plugin above: skills `agentdoc-install`, `agentdoc-manage`, `agentdoc-write`, `agentdoc-admin`, `agentdoc-extensions` |
| **Claude Desktop, Cursor, any MCP client** | the [MCP server](#mcp-server): `agentdoc mcp --dir <project>` or `--site <alias>` |
| **Hermes Agent** / Python agents | generated skills with a Python wrapper, see [hermes/](https://github.com/fleox/agentdoc/tree/main/hermes) |
| **Codex, Windsurf, any other agent** | point it at [AGENTS.md](https://github.com/fleox/agentdoc/blob/main/AGENTS.md) and the Markdown skills in [plugin/skills/](https://github.com/fleox/agentdoc/tree/main/plugin/skills) |

For a hosted site, the `agentdoc-install` skill asks where the content lives and where the site is published, and walks you through least-privilege tokens: you type secrets in your own terminal, never in the chat.

### Without an agent

```bash
npx -y @fleox/agentdoc@0.1.2 init my-docs --title "Acme Docs"
cd my-docs
npx -y @fleox/agentdoc@0.1.2 serve
```

`init` creates a starter project; `serve` opens the admin and a live preview that rebuilds on every change. Then `lint`, `build --out build`, or `publish --out <folder>`. You need **Node.js 20+**.

### Already on Docusaurus?

```bash
npx -y @fleox/agentdoc@0.1.2 import docusaurus ./website --into ./docs-site --dry-run
npx -y @fleox/agentdoc@0.1.2 import docusaurus ./website --into ./docs-site
```

Same files, same URLs: routes, sidebars, titles, pagination, tags, heading ids and tables of contents are tested against a real Docusaurus 3.10 build. The import **executes** `docusaurus.config.*` and `sidebars.*` (imports stubbed) to read their real values, as `docusaurus build` would: do it on your own site. For a repository you did not write, add `--no-eval`: a static parser reads them and no code from the repository runs.

## Features

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/site-dark.jpg">
    <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/site-light.jpg" width="900" alt="A page of the published Acme Widgets demo site: the navbar with docs and blog, the sidebar, breadcrumbs, a Quick start page with code blocks and tabs, and the table of contents">
  </picture>
  <br><sub>The site the agent published in the first session above (the "violet" preset), as your readers see it. Light and dark modes, search, sidebar, tabs, admonitions: static HTML and a few kilobytes of vanilla JS, no framework on the reader side.</sub>
</p>

<table>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/site-guide.jpg" alt="The Receive and verify webhooks guide written by the agent in the second session, published: prerequisites, numbered steps and a server.js code block"><p align="center"><b>Written by the agent</b>: the webhooks guide from the second session</p></td>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/site-french.jpg" alt="The French Quick start page from the third session, with the version and language menus"><p align="center"><b>Versions and translations</b>: version 2.1, in French</p></td>
</tr>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/site-blog.jpg" alt="The blog of the demo site: posts with authors, reading time, tags and excerpts"><p align="center"><b>Blog</b>: authors, tags, excerpts, RSS and Atom</p></td>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/site-search.jpg" alt="The search dialog of the published site listing pages for a query"><p align="center"><b>Search</b>: a static index built at publish time, no third-party service</p></td>
</tr>
</table>

- **Docs like Docusaurus**: front matter, number prefixes, `_category_.json`, autogenerated and hand-written sidebars, generated index pages, prev / next, breadcrumbs, tags, edit links, last update.
- **Versions**: `versions create 2.1` snapshots the docs (`versioned_docs/`, `versions.json`), with banners and a version menu.
- **Translations**: the `i18n/` layout, a language menu, `hreflang`, and a `translate` loop for agents that records the source hash of each translation, so stale pages are flagged.
- **Blog and pages**: posts with authors, tags, excerpts and RSS / Atom; standalone Markdown pages.
- **Safe MDX**: admonitions, tabs, details, doc card lists, code titles and line highlighting (Shiki), Mermaid diagrams. No code from the content is ever executed.
- **Restructure without breaking links**: moving a page rewrites every inbound relative link and adds a redirect from the old URL.
- **Lint**: broken links and anchors, missing images, front matter, duplicate routes, orphan pages, unsupported MDX, stale translations, and your style guide (forbidden terms, title length, required descriptions).
- **For AI readers**: `llms.txt`, `llms-full.txt` and a raw `.md` copy of every page.
- **Generated references**: `reference from-openapi` and `reference from-cli-help`, idempotent and additive, never overwriting hand-written pages.
- **Publish anywhere**: only changed files are uploaded and removed pages are deleted; one commit on git hosts; from your machine, the admin or CI.

## The admin

A visual editor for when you want to see and touch the docs yourself, on the same files and with the same rules as the agent. It runs in your browser: locally with `agentdoc serve`, or hosted next to your site (`/admin/`) so you can edit from anywhere.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/admin-editor-dark.jpg">
    <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/admin-editor-light.jpg" width="900" alt="The AgentDoc admin editing the Receive and verify webhooks page in the visual Markdown editor, with the page settings panel: title, sidebar label, position, slug, description, tags and draft options">
  </picture>
</p>

<table>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/admin-docs-light.jpg" alt="The Docs screen: the folder tree with titles and file paths, filters for drafts, unlisted pages and pages with issues"><p align="center"><b>Docs</b>: the tree as on disk, drafts, unlisted pages and issues</p></td>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/admin-translations-light.jpg" alt="The Translations screen: French coverage per page, up to date or missing"><p align="center"><b>Translations</b>: coverage per locale, stale pages flagged</p></td>
</tr>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/admin-checks-light.jpg" alt="The Checks screen: lint results grouped by rule, with file and line"><p align="center"><b>Checks</b>: the same lint as the CLI, by rule or by file</p></td>
<td width="50%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/admin-search-dark.jpg" alt="The command palette in dark mode searching webhook: Webhook events, Receive and verify webhooks, Guides, Reference overview"><p align="center"><b>⌘K</b>: jump to any page, light or dark</p></td>
</tr>
</table>

Docs, blog, pages, assets, navigation (navbar and footer), versions, translations, redirects, checks, publish and settings, in English or French. An optional assistant panel calls the Claude API from your browser with your own key, over the same tools as the agents.

## Make it yours

<table>
<tr>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/preset-default.jpg" alt="Default preset"><p align="center">Default</p></td>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/preset-ocean.jpg" alt="Ocean preset"><p align="center">Ocean</p></td>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/preset-forest.jpg" alt="Forest preset"><p align="center">Forest</p></td>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/preset-sunset.jpg" alt="Sunset preset"><p align="center">Sunset</p></td>
</tr>
<tr>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/preset-graphite.jpg" alt="Graphite preset"><p align="center">Graphite</p></td>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/preset-editorial.jpg" alt="Editorial preset with serif headings"><p align="center">Editorial</p></td>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/preset-violet.jpg" alt="Violet preset"><p align="center">Violet</p></td>
<td width="25%"><img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/admin-design-light.jpg" alt="Settings, Design in the admin: presets, accent color, grays, corners, fonts, code colors, logo and favicon"><p align="center">Settings → Design</p></td>
</tr>
</table>

- **Appearance without CSS**: accent color, gray scale, corner radius, body and heading fonts, code theme, logo, dark logo, favicon and optional custom CSS, or one of the seven presets above: `agentdoc appearance get|set|preset|logo|reset`, the `get_appearance` / `set_appearance` / `apply_appearance_preset` AI tools, or Settings → Design. Stored in the project (`.agentdoc/config/appearance.json`) and applied at build time; Google fonts are linked only when you pick one.
- **Extensions** (preview): ZIP bundles loaded at build time and in the admin, no rebuild of AgentDoc: **themes** (the published site's templates and CSS), **MDX components** (rendered to static HTML at build time) and **modules** (publish hooks, an admin settings page, AI tools). `agentdoc ext new|check|preview|pack` builds one; `ext install|enable|disable|uninstall` manages them on a project (install shows a plan first: an extension runs its code in your CLI and admin).
- Three examples live in [`external/`](https://github.com/fleox/agentdoc/tree/main/external): the `paper` theme, the `api-endpoint` component (`<ApiEndpoint>` / `<Param>`) and the `feedback` module ("Was this page helpful?" + a settings page + an AI tool). The `agentdoc-extensions` skill walks an agent through writing one.

## Docusaurus compatibility

| | |
|---|---|
| Content layout, front matter, categories, sidebars (JSON, or JS / TS evaluated once at import) | ✅ same files, same URLs |
| Versions, i18n, blog, Markdown pages, `static/` | ✅ |
| Admonitions, `Tabs` / `TabItem`, `details`, `DocCardList`, code block meta, Mermaid | ✅ safe component registry |
| Search, sitemap, client redirects | ✅ built in |
| Plugins, custom themes, React pages, swizzled components | ⚠️ kept in the config, not executed |
| Arbitrary MDX (`import`, custom JSX) | ⚠️ rendered inertly and reported by `lint` |

`agentdoc export docusaurus <dir>` writes a plain Docusaurus project back. Details: [website/docs/concepts/docusaurus-compatibility.md](https://github.com/fleox/agentdoc/blob/main/website/docs/concepts/docusaurus-compatibility.md).

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/how-it-works-dark.png">
    <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/how-it-works-light.png" width="900" alt="You, in any browser, and your AI agent (Claude Code, Claude, Hermes, any MCP client) use four front doors: the admin, the admin assistant, the agentdoc CLI and the MCP server. All of them call one engine (docs ops: write, restructure, lint, publish; import and export Docusaurus) with a renderer that turns React templates into static HTML in your browser or in Node. The engine reads and writes your Docusaurus files in a GitHub or GitLab repository, a folder or this browser, and publishes only the changed files of the static site to GitHub, GitLab or Cloudflare Pages, an S3-compatible bucket, a folder or a ZIP. No server of ours.">
  </picture>
</p>

- **One engine, four front doors.** Every rule (moves, versions, translations, lint, import / export) lives in `src/ops/`; the admin, the CLI, the MCP server and the assistant all call it, so an agent can do exactly what you can do in the admin, with the same validation.
- **The project files are the source of truth.** One action is one write, one commit on git. Front matter round-trips: unknown keys are kept, untouched files are never rewritten.
- **Publishing is incremental.** A hash per published file lives in `.agentdoc/publish-state.json`, so a publish uploads only what changed and never rewrites content files.
- **Secrets stay yours.** Tokens live in `~/.agentdoc/credentials.json` (0600) or in each browser: never in project files, `config.js` or the published site.

## How AgentDoc compares

| | AgentDoc | Docusaurus | A hosted docs platform | A wiki |
|---|---|---|---|---|
| Where the content lives | ✅ Docusaurus files in your repo, bucket or folder | ✅ files in your repo | in the platform, sometimes synced to git | in the wiki's database |
| Build | ✅ built in, in the browser or Node, in seconds | a Node + webpack build in CI | ✅ hosted | ✅ hosted |
| Hosting | any static host | any static host | the platform | the wiki |
| Server or account to run | ❌ none | ❌ none | an account | a server or an account |
| Agent tools (CLI, MCP, skills) | ✅ the whole product | — | depends on the platform | depends on the wiki |
| Versions, translations, blog | ✅ | ✅ | depends on the plan | partial |
| React plugins and custom components | ❌ safe components only | ✅ | depends | — |

Pick Docusaurus when you need its plugin ecosystem and React pages, a hosted platform when you want someone else to run everything, and a wiki for internal notes edited by many people. AgentDoc fits when an agent should write and maintain the docs, the files must stay plain Docusaurus in your repository, and the site must be static with no pipeline to maintain.

## The `agentdoc` CLI

The same engine the agents use, by hand. Every command accepts `--json` and prints exactly one `{ ok, data }` or `{ ok: false, error: { code, message, hint } }` object; destructive or site-wide commands print a plan until you add `--yes`.

<p align="center">
  <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/demo-cli.gif" width="820" alt="Terminal demo: agentdoc import docusaurus of the Acme Widgets site, lint with three warnings, docs move of the glossary into the reference showing the plan (links rewritten, redirect) then applying it, and build into a folder; it ends on the built site">
  <br><sub>Import a Docusaurus site, lint it, move a page (plan, then <code>--yes</code>: links rewritten, redirect added), build. The published CLI, real output.</sub>
</p>

```bash
agentdoc docs list                                   # in a project folder
agentdoc docs create guides/install.md --title Install --body @install.md
agentdoc docs move guides/install setup/install.md   # plan: links rewritten, redirect
agentdoc lint                                        # exit 1 on errors
agentdoc build --out build
agentdoc publish --out ../www                        # plan, then --yes (a registered site: publish --site <alias>)
agentdoc versions create 2.1 --yes                   # docs/ → versioned_docs/version-2.1/
agentdoc locales add fr --label Français
agentdoc translate --to fr --limit 5 --json          # work list for an agent
agentdoc reference from-openapi openapi.yaml --into reference/api --yes
agentdoc appearance preset violet --yes
agentdoc install --plan plan.json                    # a hosted site with its admin
agentdoc doctor --site acme-docs
```

<details>
<summary><b>All commands</b></summary>

| Area | Commands |
|---|---|
| Setup | `help`, `version`, `status`, `init`, `install --plan`, `doctor`, `credentials`, `site`, `serve`, `deploy-admin` |
| Content | `docs list\|get\|create\|update\|delete\|move\|reorder\|search`, `categories`, `sidebars get\|set`, `blog`, `pages`, `assets`, `redirects` |
| Releases and languages | `versions list\|create\|delete`, `locales list\|add\|remove\|status`, `translate` |
| Site | `config get\|set`, `appearance get\|set\|preset\|logo\|reset`, `ext …` |
| Quality and output | `lint`, `build [--out]`, `publish [--yes]`, `reference from-openapi\|from-cli-help` |
| Docusaurus | `import docusaurus <dir>`, `export docusaurus <dir>` |
| AI | `tools list\|call`, `mcp` |

Full reference: [website/docs/reference/cli](https://github.com/fleox/agentdoc/tree/main/website/docs/reference/cli).

</details>

## MCP server

```bash
claude mcp add agentdoc -- npx -y @fleox/agentdoc@0.1.2 mcp --dir ./docs-site
```

<p align="center">
  <img src="https://raw.githubusercontent.com/fleox/agentdoc/main/.github/assets/demo-mcp.gif" width="820" alt="Terminal demo: the agentdoc MCP server added to Claude Code and reported as connected, then a raw JSON-RPC session: initialize, tools/list with 37 tools, search_docs for cache and lint_docs">
  <br><sub>A raw MCP session: <code>initialize</code>, <code>tools/list</code> (37 tools), <code>search_docs</code> and <code>lint_docs</code>.</sub>
</p>

**Tools** are the shared AI catalog: site config, docs (`list_docs`, `get_doc`, `search_docs`, `create_doc`, `update_doc`, `move_doc`, `delete_doc`, `reorder_docs`), categories and sidebars, versions, locales and translations, blog, pages, assets, redirects, appearance, extensions, `lint_docs`, `build_preview` and `publish_site` (a dry run unless `confirm: true`). **Resources**: `agentdoc://config`, `agentdoc://sidebars`, `agentdoc://lint`. **Prompts**: `write_page`, `review_docs`, `translate_docs`. `--read-only` hides every tool that writes.

## Documentation

| | |
|---|---|
| [Getting started](https://github.com/fleox/agentdoc/tree/main/website/docs/getting-started) | The CLI, Claude Code and the admin, step by step |
| [Concepts](https://github.com/fleox/agentdoc/tree/main/website/docs/concepts) | Project layout, Docusaurus compatibility, versions and translations, publishing |
| [Guides](https://github.com/fleox/agentdoc/tree/main/website/docs/guides) | Migrate from Docusaurus, write with an agent, publish to Pages / S3 / a folder / CI, translations, references |
| [Extensions](https://github.com/fleox/agentdoc/tree/main/website/docs/extensions) | Themes, components and modules; the runtime API; appearance |
| [Reference](https://github.com/fleox/agentdoc/tree/main/website/docs/reference) | CLI, AI tools, configuration, front matter |
| [Architecture](https://github.com/fleox/agentdoc/blob/main/website/docs/architecture.md) · [AGENTS.md](https://github.com/fleox/agentdoc/blob/main/AGENTS.md) | How it works inside; instructions for AI agents working on this repository |

The documentation in [`website/`](https://github.com/fleox/agentdoc/tree/main/website) is itself an AgentDoc project, written and published with AgentDoc.

## Contributing

Bug reports and ideas are welcome: [open an issue](https://github.com/fleox/agentdoc/issues). See [CONTRIBUTING.md](https://github.com/fleox/agentdoc/blob/main/CONTRIBUTING.md) and, for security reports, [SECURITY.md](https://github.com/fleox/agentdoc/blob/main/SECURITY.md).

```bash
npm install --legacy-peer-deps
npm run dev        # the admin at http://localhost:5180
npm test           # Vitest
npm run build      # admin + CLI
```

## License

Source available under the [PolyForm Noncommercial License 1.0.0](https://github.com/fleox/agentdoc/blob/main/LICENSE). Personal, hobbyist, educational, research and other noncommercial use is free, and you can fork, modify and redistribute under the same terms.

**Commercial use requires written authorization.** This includes selling the software or hosting it as a paid service. For a commercial license, [open an issue](https://github.com/fleox/agentdoc/issues).
