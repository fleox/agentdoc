<h1 align="center">AgentDoc</h1>

<p align="center">
  <strong>The static documentation platform your AI agent can write and maintain.</strong><br>
  Docusaurus-compatible docs, sidebars, versions, translations, blog and search.<br>
  Your files stay on storage you own. No server to run, no build pipeline to babysit.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@fleox-agent-doc/agentdoc"><img src="https://img.shields.io/npm/v/@fleox-agent-doc/agentdoc?color=2e7d6b&label=npm" alt="npm version"></a>
  <a href="https://github.com/fleox/agentdoc/actions/workflows/ci.yml"><img src="https://github.com/fleox/agentdoc/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/@fleox-agent-doc/agentdoc"><img src="https://img.shields.io/node/v/@fleox-agent-doc/agentdoc?color=339933" alt="Node.js version"></a>
  <a href="#claude-code"><img src="https://img.shields.io/badge/Claude%20Code-plugin-d97757" alt="Claude Code plugin"></a>
  <a href="#mcp-server"><img src="https://img.shields.io/badge/MCP-server-0ea5e9" alt="MCP server"></a>
  <a href="https://github.com/fleox/agentdoc/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-see%20LICENSE-6b7280" alt="License"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#docusaurus-compatibility">Docusaurus compatibility</a> ·
  <a href="#example-a-real-docusaurus-site-migrated">Example</a> ·
  <a href="#appearance-and-extensions">Extensions</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#the-agentdoc-cli">CLI</a> ·
  <a href="#mcp-server">MCP</a> ·
  <a href="https://github.com/fleox/agentdoc/tree/main/website/docs">Docs</a> ·
  <a href="https://github.com/fleox/agentdoc/blob/main/changelog.json">Changelog</a>
</p>

---

## Why AgentDoc

<table>
<tr>
<td width="33%" valign="top">
<h3>🗂️ Nothing to run</h3>
<p>AgentDoc renders the site itself — in your browser or in Node — and uploads only the files that changed to any static host: GitHub, GitLab or Cloudflare Pages, an S3 bucket, a folder. No Docusaurus / webpack build, no AgentDoc server, no account.</p>
</td>
<td width="33%" valign="top">
<h3>📄 Plain Docusaurus files</h3>
<p>A project is a Docusaurus folder (<code>docs/</code>, <code>_category_.json</code>, <code>sidebars.json</code>, <code>versioned_docs/</code>, <code>i18n/</code>, <code>blog/</code>) plus one <code>agentdoc.config.json</code>, in <i>your</i> repository, bucket or folder. Import an existing site, export back any time.</p>
</td>
<td width="33%" valign="top">
<h3>🤖 Agent-native</h3>
<p>Every action is a CLI command with JSON output, an MCP tool and a tool of the in-admin assistant, with skills that teach agents to write <i>good</i> docs: the right page type, the site's style guide, lint before publish, a plan before anything destructive.</p>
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

Then ask:

> *Create a documentation site for this repository and publish it to GitHub Pages.*<br>
> *Migrate our Docusaurus site in ./website to AgentDoc.*<br>
> *Document the new `--dry-run` flag, then show me the publish plan.*<br>
> *Translate the docs into French.*

The agent asks where the content lives and where the site is published, walks you through least-privilege tokens (you type secrets in your own terminal, never in the chat), lints everything it writes and shows you the publish plan before anything goes live.

| Agent | Setup |
|---|---|
| **Claude Code** | the plugin above: skills `agentdoc-install`, `agentdoc-manage`, `agentdoc-write`, `agentdoc-admin`, `agentdoc-extensions` |
| **Claude Desktop, Cursor, any MCP client** | the [MCP server](#mcp-server): `agentdoc mcp --site <alias>` or `--dir <project>` |
| **Hermes Agent** / Python agents | generated skills with a Python wrapper, see [hermes/](https://github.com/fleox/agentdoc/tree/main/hermes) |
| **Codex, Windsurf, any other agent** | point it at [AGENTS.md](https://github.com/fleox/agentdoc/blob/main/AGENTS.md) and the Markdown skills in [plugin/skills/](https://github.com/fleox/agentdoc/tree/main/plugin/skills) |

### Without an agent

```bash
npx -y @fleox-agent-doc/agentdoc@0.1.0 init my-docs --title "Acme Docs"
cd my-docs
npx -y @fleox-agent-doc/agentdoc@0.1.0 serve
```

`init` creates a starter project; `serve` opens the admin and a live preview that rebuilds on every change. Then `lint`, `build --out build`, or `publish --out <folder>`.

Already on Docusaurus?

```bash
npx -y @fleox-agent-doc/agentdoc@0.1.0 import docusaurus ./website --into ./docs-site --dry-run
npx -y @fleox-agent-doc/agentdoc@0.1.0 import docusaurus ./website --into ./docs-site
```

The import **executes** `docusaurus.config.*` and `sidebars.*` (imports stubbed) to read their real values, as `docusaurus build` would: do it on your own site. For a repository you did not write, add `--no-eval` — a static parser reads them and no code from the repository runs.

## Example: a real Docusaurus site, migrated

[`examples/flexweg-docs`](examples/flexweg-docs) is the [Flexweg documentation](https://documentation.flexweg.com) — 130 docs, 26 categories, 34 images — imported with one command and not edited afterwards. Same machine, same content ([details and how to reproduce](examples/README.md)):

| | Docusaurus 3.10 | AgentDoc 0.1.0 |
|---|---|---|
| URLs in the sitemap | 154 | 154, identical |
| Build | 27.5 s cold / 8.0 s cached | 5.2 s |
| Output | 64 MB, 397 files | 37 MB, 327 files |
| JavaScript shipped | 3.1 MB | 20 KB |
| To build it | the site's `node_modules` (~700 MB) | Node ≥ 20 |

## Features

- **Docs like Docusaurus** — front matter, number prefixes, `_category_.json`, autogenerated and hand-written sidebars, generated index pages, prev / next, breadcrumbs, tags, edit links, last update.
- **Versions** — release with `versions create 2.0` (`versioned_docs/`, `versions.json`), banners, a version dropdown (added to the navbar by the first release).
- **Translations** — `i18n/` layout, a locale dropdown, `hreflang`, and an agent loop (`translate --to fr`) that tracks the source hash of each translation to flag stale pages.
- **Blog and pages** — posts with authors, tags, excerpts and RSS / Atom; standalone Markdown pages.
- **Safe MDX** — admonitions, tabs, details, doc card lists, code titles and line highlighting, mermaid. No code from content is ever executed.
- **Built-in search, sitemap, redirects** — a static search index, no third-party service. Moving a page rewrites inbound links and adds a redirect.
- **For AI readers** — `llms.txt`, `llms-full.txt` and a raw `.md` copy of every page.
- **Lint** — broken links and anchors, missing images, front matter, duplicate routes, orphan pages, unsupported MDX, stale translations, and your style guide (forbidden terms, title length, required descriptions).
- **Generated references** — `reference from-openapi` and `reference from-cli-help`: idempotent, additive, never overwriting hand-written pages.
- **Publish anywhere** — only changed files are uploaded, removed pages are deleted, one commit on git hosts; from your machine, the browser admin or CI.
- **Browser admin** — hosted next to your site (`/admin/`), or local with `agentdoc serve`.

## Appearance and extensions

- **Appearance without CSS** — accent color, gray scale, corner radius, body / heading fonts, code theme, logo, favicon and optional custom CSS, or a preset (`default`, `ocean`, `forest`, `sunset`, `graphite`, `editorial`, `violet`): `agentdoc appearance get|set|preset|logo|reset`, the `get_appearance` / `set_appearance` / `apply_appearance_preset` AI tools, or Settings → Design in the admin. Stored in the project (`.agentdoc/config/appearance.json`), applied at build time; Google fonts are linked only when you pick one.
- **Extensions** — ZIP bundles loaded at build time and in the admin, no rebuild of AgentDoc: **themes** (the published site's templates and CSS), **MDX components** (rendered to static HTML at build time) and **modules** (publish hooks, an admin settings page, AI tools). `agentdoc ext new|check|preview|pack` builds one, `ext install|enable|disable|uninstall` manages them on a project (install shows a plan first: installing an extension runs its code in your CLI and admin). Enabled extensions' AI tools appear in `tools list`, the MCP server and the assistant.
- Three examples live in [`external/`](external): the `paper` theme, the `api-endpoint` component (`<ApiEndpoint>` / `<Param>`) and the `feedback` module ("Was this page helpful?" + a settings page + an AI tool). `npm run build:examples` packs them into `dist/extensions/*.zip`. The `agentdoc-extensions` skill walks an agent through writing one.

## Docusaurus compatibility

| | |
|---|---|
| Content layout, front matter, categories, sidebars (JSON, or JS / TS evaluated once at import) | ✅ same files, same URLs |
| Versions, i18n, blog, Markdown pages, `static/` | ✅ |
| Admonitions, `Tabs` / `TabItem`, `details`, `DocCardList`, code block meta, mermaid | ✅ safe component registry |
| Search, sitemap, client redirects | ✅ built in |
| Plugins, custom themes, React pages, swizzled components | ⚠️ kept in the config, not executed |
| Arbitrary MDX (`import`, custom JSX) | ⚠️ rendered inertly and reported by `lint` |

`agentdoc export docusaurus <dir>` writes a plain Docusaurus project back. Details: [website/docs/concepts/docusaurus-compatibility.md](https://github.com/fleox/agentdoc/blob/main/website/docs/concepts/docusaurus-compatibility.md).

## How it works

```
 Browser admin ─┐
 agentdoc CLI ──┼──▶ engine (src/ops) ──▶ DataStore (docs-fs) ──▶ GitHub / GitLab / S3 / folder
 MCP server ────┤          │
 Assistant ─────┘          └──▶ publisher (src/publish + themes) ──▶ any static host
```

- One engine, four front doors: every rule (moves, versions, translations, lint, import / export) lives in `src/ops/`; the admin, the CLI, the MCP server and the assistant all call it.
- The project files are the source of truth; one action is one write — one commit on git.
- Publishing keeps a hash per published file in `.agentdoc/publish-state.json`, so content files are never rewritten by a publish.
- Secrets live in `~/.agentdoc/credentials.json` (0600) or in each browser — never in project files, `config.js` or the published site.

## The agentdoc CLI

Every command prints one JSON object with `--json` (`{ ok, data }` or `{ ok: false, error: { code, message, hint } }`); destructive or site-wide commands print a plan unless `--yes`.

```bash
agentdoc docs list                                   # in a project folder
agentdoc docs create guides/install.md --title Install --body @install.md
agentdoc docs move guides/install setup/install.md   # plan: links rewritten, redirect
agentdoc lint                                        # exit 1 on errors
agentdoc build --out build
agentdoc publish --out ../www                        # plan, then --yes (a registered site: publish --site <alias>)
agentdoc versions create 1.0 --yes                   # docs/ → versioned_docs/version-1.0/
agentdoc locales add fr --label Français
agentdoc translate --to fr --limit 5 --json          # work list for an agent
agentdoc reference from-openapi openapi.yaml --into reference/api --yes
agentdoc install --plan plan.json                    # a hosted site with its admin
agentdoc doctor --site acme-docs
```

`agentdoc help` lists every command; the generated [CLI reference](https://github.com/fleox/agentdoc/tree/main/website/docs/reference/cli) has the details.

## MCP server

```bash
claude mcp add agentdoc -- npx -y @fleox-agent-doc/agentdoc@0.1.0 mcp --site acme-docs
```

Tools: `get_site_config`, `list_docs`, `get_doc`, `search_docs`, `create_doc`, `update_doc`, `move_doc`, `delete_doc`, sidebars, categories, versions, locales and translations, blog, pages, assets, redirects, `lint_docs`, `build_preview` and `publish_site` (a dry run unless `confirm: true`). Resources: `agentdoc://config`, `agentdoc://sidebars`, `agentdoc://lint`. Prompts: `write_page`, `review_docs`, `translate_docs`. `--read-only` hides the tools that write.

## Documentation

The documentation lives in [`website/`](https://github.com/fleox/agentdoc/tree/main/website) — an AgentDoc project, written and published with AgentDoc.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Security reports: [SECURITY.md](SECURITY.md).

## License

See [LICENSE](LICENSE).
