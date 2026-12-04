# CLAUDE.md — AgentDoc

AgentDoc is **the static documentation platform your AI agent can write and maintain**: a Docusaurus-style docs site generator
(docs, sidebars, versions, i18n, blog, pages, search) that is **100 % static**. The admin is a React + Vite SPA (strict TypeScript,
Tailwind) running in the browser — or headless in Node through the `agentdoc` CLI / MCP server. There is **no server of ours**,
ever, and **no Docusaurus / webpack build**: AgentDoc renders the site itself (React `renderToStaticMarkup`, in the browser or Node)
and uploads the files to the user's static host.

It is the sibling of AgentCRM (`../agentcrm/`, the product skeleton: ops / AI tools / CLI / MCP / skills / Hermes / extensions) and
AgentCMS (`../cms-ia/`, the static publisher: themes, Markdown, Markdown-in-git store, Tiptap editor). Provenance of copied code is
in `SHARED.md`. When in doubt about a pattern, **read the AgentCRM equivalent first and mirror it**; for publishing / themes /
editor, read AgentCMS.

## Hard rules

1. **Full static.** No backend code, no edge function, no required third-party service. Anything that "needs a server" runs in the
   browser when the admin is open, in the `agentdoc` CLI (human, agent, scheduled GitHub Action), or on a service the user owns.
2. **Docusaurus-compatible content.** The project files (`docs/`, `_category_.json`, `sidebars.json`, `versioned_docs/`,
   `versioned_sidebars/`, `versions.json`, `i18n/`, `blog/`, `src/pages/`, `static/`) are the source of truth and stay
   hand-editable. Import of an existing Docusaurus site and export back to one must be lossless for everything we model; unknown
   front-matter keys and config keys are preserved verbatim.
3. **One engine, four front doors.** Business logic lives in `src/ops/` (pure TS over the `DataStore` API, no React, no DOM). The
   admin (`src/features/`), the CLI (`agent/`), the MCP server (`agent/mcp/`) and the in-admin assistant all call `src/ops/`.
   Rendering lives in `src/publish/` + `src/themes/` and is called only through `src/ops/publish.ts`.
4. **AI tools are declared once** in `src/ai/tools.ts` (`listAiTools()`): MCP, the assistant and `agentdoc tools list|call` expose
   exactly this list.
5. **Secrets never leave the browser / the CLI credentials file**: never in `config.js`, never in the project files, never in git.
6. **Safe MDX only.** No arbitrary JSX / `import` execution. Supported: Markdown (GFM), directives (admonitions), and the components
   of `src/publish/components/` (registry). Anything else is rendered inertly (as text / code) and reported by `lint`
   (`unsupported-mdx`).
7. All code, comments, docs, skills: **English**. UI strings through `t()`; ship `en` + `fr` (en is the source of truth).
8. Forms: every `<form>` has `data-form-type="other"`; buttons use the stable `<span>` icon wrapper (AgentCMS "Form crash prevention").
9. `npm run typecheck`, `npm test`, `npm run build` must pass. Vitest tests next to the code (`*.test.ts`) for every op, store,
   core module and renderer. Tests never touch the network.

## Layout

```
src/
  shared/          Copied infra (SHARED.md): storage connectors (s3, git-pages, local-folder, browser-mirror, memory) + listPrefix,
                   siteFiles facade + batch, git/ transport, crypto/, lib/ (toast, utils)
  lib/runtimeConfig.ts  Runtime config (docs-fs | local | journal) + hosting target + per-browser secrets
  core/            Pure domain, no DOM: types.ts, frontMatter.ts, routes.ts (doc ids, permalinks), sidebar.ts (resolution),
                   project.ts (ProjectModel), links.ts, ids.ts, hlc.ts, pluginRegistry.ts, search.ts
  data/            DataStore API (types.ts), core.ts, backends: docsFs/ (Docusaurus layout over a connector), local.ts (IndexedDB),
                   journal/ (encrypted, optional), memory.ts
  ops/             Business engine (see "Ops contract")
  publish/         Static site build: markdown/ (marked + directives + code meta + heading ids), highlight.ts (shiki),
                   components/ (safe MDX component registry), render.tsx, build.ts (file plan), search index, sitemap, llms.txt,
                   redirects, robots
  themes/          default (Docusaurus-classic look), minimal — React templates, serializable props only
  ai/              tools.ts (AI tool catalog)
  app/ features/ components/ui/ i18n/   Admin SPA
agent/             `agentdoc` CLI (Node ≥ 20, bundled to dist/agent/agentdoc.mjs), mcp/ (stdio MCP server), testing/ fakes
plugin/skills/     Claude Code skills (agentdoc-install, agentdoc-manage, agentdoc-write, agentdoc-admin, agentdoc-extensions)
hermes/            generated Python-agent skills
fixtures/docusaurus-sample/  Neutral Docusaurus 3.10 sample site (fictional "Acme Widgets") + its real-build goldens — see fixtures/README.md
website/           AgentDoc's own documentation (an AgentDoc project, dogfooding)
```

## Data model (`src/core/types.ts`)

Read the file: `DocPage`, `DocFrontMatter`, `CategoryMeta`, `SidebarItem` (Docusaurus shape), `ResolvedSidebarItem`, `SidebarsDoc`,
`VersionDef`, `LocaleDef`, `BlogPost`, `BlogAuthor`, `StandalonePage`, `AssetMeta`, `Redirect`, `SiteConfig`, `StyleGuide`,
`DocUser`, `PublishState`, `LintIssue`. Collections (`src/data/types.ts`): `docs`, `categories`, `sidebars`, `versions`,
`locales`, `blog`, `authors`, `pages`, `assets`, `redirects`, `config` (`site`, `publish-state`, `hosting`, `modules`,
`appearance`, `code-<locale>` theme strings), `users`, `extensions`.

Store ids: doc = `"<version>:<locale>:<path>"` (`docStoreId`), category = `"<version>:<locale>:<dir>"`, blog post / page =
`"<locale>:<path>"`, sidebars = version name, version = name, locale = code, asset = path-safe file id, redirect = `from`.
Every doc exists per version **and** per locale: translations are separate `DocPage`s with `translatedFrom`.

### File layout (`src/data/docsFs/layout.ts`)

| Store doc | File (relative to the project root) |
|---|---|
| doc current / default locale | `docs/<path>` |
| doc version v / default locale | `versioned_docs/version-<v>/<path>` |
| doc current / locale l | `i18n/<l>/docusaurus-plugin-content-docs/current/<path>` |
| doc version v / locale l | `i18n/<l>/docusaurus-plugin-content-docs/version-<v>/<path>` |
| category | `<docs folder>/<dir>/_category_.json` (`.yml` read, written back in its original format) |
| sidebars current / v | `sidebars.json` / `versioned_sidebars/version-<v>-sidebars.json` |
| versions | `versions.json` (names, newest first) + labels / banners in `agentdoc.config.json → versions` |
| locales, site config | `agentdoc.config.json` (= `SiteConfig` + `versions` + `locales`; replaces `docusaurus.config.ts`) |
| blog post / authors | `blog/<path>` (or `i18n/<l>/docusaurus-plugin-content-blog/<path>`) / `blog/authors.yml` |
| page | `src/pages/<path>` (or `i18n/<l>/docusaurus-plugin-content-pages/<path>`) |
| asset | its path (`static/**`, or next to a doc); bytes through `DataStore.files` |
| redirects, publish state, users, extensions, other config | `.agentdoc/redirects.json`, `.agentdoc/publish-state.json`, `.agentdoc/users.json`, `.agentdoc/extensions/<id>.json`, `.agentdoc/config/<id>.json` |

One user action = one `store.write()` = one commit on git. Publish bookkeeping lives in `.agentdoc/publish-state.json` so
publishing never rewrites content files. Front matter round-trips: parse tolerantly, write valid YAML, keep key order and unknown
keys, never rewrite a file whose parsed content did not change.

## URL rules (`src/core/routes.ts`) — must match Docusaurus 3

- **Doc id**: path relative to the docs folder, extension removed, number prefixes (`01-`, `1.`, `1_`, `1 - `) stripped from every
  segment when `numberPrefixParser` (default on); front matter `id` replaces the last segment. Doc ids are unique per version/locale.
- **Permalink**: `baseUrl` + locale segment (non-default locales: `<code>/`) + `routeBasePath` + version segment (current = `next/`
  when other versions exist and current is not `lastVersion`; last version = none; others `<name>/`) + slug. Default slug =
  stripped dir + last segment; `index.md`, `README.md` and a file named like its folder map to the folder URL. Front matter `slug`:
  absolute (`/x`) is relative to the routeBasePath, relative is relative to the dir. A category index doc keeps the folder slug's
  trailing slash (`/guides/`, as Docusaurus' `normalizeUrl`); `trailingSlash: false` removes it, `true` adds one everywhere.
- **Files**: route `/a/b` → `a/b/index.html` (static hosts serve it for `/a/b/`) **and** `a/b.html` is not emitted; `trailingSlash:
  false` adds `a/b.html`. 404 → `404.html`.
- Golden tests: `fixtures/docusaurus-sample/` built by the real Docusaurus 3.10 → `fixtures/docusaurus-sample.{sitemap.xml,sidebar.json,
  docs.json,pages.json}` (routes, sidebar, titles / descriptions, pagination / tags / heading ids / TOC). AgentDoc's model and
  build must match them (`src/core/project.test.ts`, `src/publish/build.test.ts`); regenerate with
  `scripts/extract-docusaurus-golden.mjs` (fixtures/README.md).

## Ops contract (`src/ops/`)

Every op takes `OpsContext` first (`src/ops/context.ts`: `{ store, user: DocUser | null, now(), log?, plugins? }`, `assertCan`,
`OpsError { code: forbidden|notFound|validation|conflict|invalid }`). Ops return plain JSON-able values. A doc reference
(`DocRef`) is a store id, a doc id, a project path (`docs/x.md`) or a permalink, plus optional `{ version, locale }`.

| Module | Exports |
|---|---|
| `project.ts` | `getProject(ctx, { version?, locale? }) → ProjectModel` (cached per store revision) |
| `docs.ts` | `listDocs`, `getDoc`, `createDoc`, `updateDoc`, `deleteDoc`, `moveDoc` (rewrite inbound links + redirect), `reorderDocs`, `searchDocs`, `resolveDocRef` |
| `categories.ts` | `listCategories`, `setCategory`, `deleteCategory` |
| `sidebars.ts` | `getSidebars`, `setSidebars`, `getResolvedSidebars` |
| `versions.ts` | `listVersions`, `createVersion` (snapshot current), `updateVersion`, `deleteVersion` |
| `locales.ts` | `listLocales`, `addLocale`, `updateLocale`, `removeLocale`, `translationStatus`, `saveTranslation` |
| `blog.ts` / `pages.ts` | `listBlogPosts`, `getBlogPost`, `createBlogPost`, `updateBlogPost`, `deleteBlogPost`, `listAuthors`, `setAuthor`, `deleteAuthor` / `listPages`, `getPage`, `createPage`, `updatePage`, `deletePage` |
| `assets.ts` | `listAssets`, `uploadAsset`, `getAssetBytes`, `deleteAsset`, `assetUsage` |
| `site.ts` | `getSiteConfig`, `updateSiteConfig` (patch, `null` resets), `DEFAULT_SITE_CONFIG` |
| `redirects.ts` | `listRedirects`, `addRedirect`, `removeRedirect` |
| `lint.ts` | `lintProject(ctx, { version?, locale?, rules? }) → { issues: LintIssue[], stats }`, `LINT_RULES` |
| `importExport.ts` | `importDocusaurus(ctx, files, opts) → ImportReport`, `exportDocusaurus(ctx) → ProjectFiles`, `parseDocusaurusConfig(source)` |
| `publish.ts` | `buildSite(ctx, opts) → SiteBuild`, `publishSite(ctx, target, opts) → PublishReport` (hash skip, stale deletes, plan when `dryRun`) |
| `seed.ts` | `seedProject(ctx, { template: "empty" | "starter" })` |
| `stats.ts` | `getStats(ctx)` |

`src/ops/index.ts` re-exports everything. Test helper `src/ops/testing.ts`: `setupTestDocs({ fixture?: "starter" | "sample" | "empty" })`
→ `{ store, ctx, as(role), clock }`.

## Publish contract (`src/publish/`, `src/themes/`)

- `buildSite(ctx, { versions?, locales?, only?: string[] /* routes */ })` builds a `ProjectModel` per version × locale, renders every
  route through the active theme, and returns `SiteBuild { files: Map<sitePath, Uint8Array | string>, routes: RouteInfo[], warnings }`.
  Output: one HTML file per route, `404.html`, `theme-assets/<theme>.css` + `theme-assets/<theme>.js` (tiny vanilla JS: color mode,
  sidebar collapse, tabs, copy button, search UI), `search-index-<locale>.json`, `sitemap.xml`, `robots.txt`, `llms.txt`,
  `llms-full.txt`, `<route>.md` raw Markdown, redirect pages, copied `static/` assets, blog RSS / Atom.
- Themes: `ThemeManifest { id, version, name, cssText, clientJs, templates: { base, doc, docIndex, blogList, blogPost, page,
  notFound, search, redirect } }`; templates receive **serializable props only** (resolved sidebar, TOC, breadcrumbs, prev/next,
  HTML body, site config subset, i18n strings). Zero framework JS on the reader side.
- Markdown: `marked` (GFM) + directives (`:::note|tip|info|warning|caution|danger [title]`), code meta (`title="…"`, `{1,3-5}`,
  `showLineNumbers`, `// highlight-next-line` etc.), heading ids (`{#custom-id}` + github slugger), relative `.md` link rewriting to
  permalinks, `<!-- truncate -->`, DOMPurify-safe output. Highlighting with shiki (JS regex engine, languages loaded lazily).
- Safe component registry: `Tabs`/`TabItem` (+ `groupId`, `values`), `Details`/`details`, `Admonition`, `DocCardList`, `CodeBlock`,
  `Mermaid` (```mermaid fences), `Highlight`. `import` lines and unknown JSX are left inert and reported.

## CLI (`agent/`) & MCP

Mirror AgentCRM: `--json` → exactly one `{ ok, data }` / `{ ok: false, error: { code, message, hint } }`, exit 2 for usage errors,
destructive / site-wide = plan unless `--yes`, writes take the site lock, credentials in `~/.agentdoc/credentials.json` (0600),
`sites.json` registry. Commands: `help`, `version`, `status`, `credentials`, `site`, `install --plan`, `init <dir>` (new local
project), `doctor`, `serve` (admin + preview of the built site), `deploy-admin`, `docs list|get|create|update|delete|move|reorder|search`,
`categories`, `sidebars get|set`, `versions list|create|delete`, `locales list|add|remove|status`, `translate`, `blog`, `pages`,
`assets`, `config get|set`, `redirects`, `lint`, `build [--out dir]`, `publish [--yes]`, `import docusaurus <dir>`,
`export docusaurus <dir>`, `reference from-openapi|from-cli-help`, `tools list|call`, `mcp`.

## Extensions & appearance

Ported from AgentCRM's runtime (see `SHARED.md`); full author guide in `plugin/skills/agentdoc-extensions/` and
`website/docs/extensions/`.

- **Kinds** (`src/extensions/types.ts`): `theme` (extends `default` or `minimal`: templates, CSS, client JS), `component` (safe MDX
  components rendered to static HTML at build time, + CSS / client JS) and `module` (publish hooks, AI tools, components, settings
  page, admin feature). ZIP = `manifest.json` + `bundle.js` (+ `style.css`, `client.js`); limits `EXTENSION_LIMITS`, version
  `EXTENSION_API_VERSION` (`src/extensions/api.ts`). Stored in the `extensions` collection (`.agentdoc/extensions/<id>.json`).
- **Runtime** `@agent-doc/runtime` = `globalThis.__AGENTDOC_RUNTIME__` (`src/extensions/runtime.ts`, Node-safe core; admin extras via
  `extendRuntime`), stubs in `public/runtime/` (generated: `npm run gen:runtime-stubs`), public typings
  `types/agentdoc-runtime.d.ts` — `src/extensions/runtime.test.ts` keeps the three in lockstep; `docs.test.ts` keeps the website's
  runtime API page complete. Adding an export = runtime.ts + stub + .d.ts + bump the minor API version.
- **Build integration** (`src/extensions/publish.ts` `preparePublish` / `finish`, called by `src/ops/publish.ts`): the CLI and the
  admin load the same enabled extensions, so both builds are identical. Publish filters are typed in `src/core/pluginRegistry.ts`
  (`DOC_FILTERS`: `markdown.source`, `page.head`, `page.bodyEnd`, `page.html`, `publish.extraFiles`).
- **Safety**: installing an extension runs code → admin only, explicit "I trust the author" in the UI, plan + `--yes` in the CLI,
  never an AI tool. Safe mode: `?safe=1` (or Shift held while the admin boots) in the admin, `AGENTDOC_SAFE=1` in the CLI.
- **Admin main chunk stays lean**: the shell never imports statically the AI catalog (`src/ai/tools.ts`), the engine index / publisher
  (`src/ops/index.ts`, `src/ops/publish.ts`, `src/publish/build.ts`), the themes (`src/themes/index.ts`), the extension runtime /
  registry / package (JSZip). Light mirrors exist for the shell: `src/ai/registry.ts` (AI tool types + `registerAiTool`),
  `src/themes/catalog.ts` (theme list + appearance defaults), `src/extensions/safeMode.ts`; ExtensionHost loads the runtime as a lazy
  chunk (`features/customize/extensionHostRuntime.ts`). `src/app/mainChunk.test.ts` walks the static import graph from `main.tsx`.
- **Appearance of the published site** (`src/appearance/`, `src/ops/appearance.ts`, doc `config/appearance`): accent (OKLCH scale),
  neutral, radius, fonts, shiki code theme pair, logo / dark logo / favicon (published under `theme-assets/brand/`), custom CSS,
  presets. Only explicit values are stored (no appearance = byte-identical build). Themes consume it through
  `ThemeManifest.appearanceCss`.
- **Examples** in `external/` (`paper` theme, `api-endpoint` component, `feedback` module): `npm run build:examples`;
  `src/extensions/e2e.test.ts` builds, packs, installs and publishes them.

## Contracts for parallel agents

Each agent edits only its own folders (+ additive files in `src/components/ui/` and its own i18n namespace). Don't change exported
signatures of another agent's module: add optional fields / new exports instead, and tell the main agent.

| Agent | Owns |
|---|---|
| A Content engine | `src/core/{frontMatter,routes,sidebar,project,links}.ts`, `src/data/docsFs/`, `src/ops/` except `publish.ts`, `fixtures/` |
| B Publish & themes | `src/publish/`, `src/themes/`, `src/ops/publish.ts` |
| C CLI + MCP + AI tools + skills + Hermes + docs | `agent/`, `src/ai/`, `plugin/`, `hermes/`, `scripts/`, `website/`, `.claude-plugin/`, `.github/`, `AGENTS.md`, `README.md`, `changelog.json` |
| D Admin | `src/app/`, `src/features/`, `src/components/`, `src/i18n/`, `src/main.tsx`, `index.html` |

## Commands

```bash
npm install --legacy-peer-deps
npm run dev        # admin at http://localhost:5180
npm run typecheck
npm test
npm run build      # dist/admin + dist/agent/agentdoc.mjs + dist/version.json
node dist/agent/agentdoc.mjs help
```
