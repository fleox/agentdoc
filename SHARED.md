# SHARED.md — provenance of code copied from AgentCRM (`../agentcrm/`) and AgentCMS (`../cms-ia/`)

AgentDoc's foundation is AgentCRM's infrastructure, copied with a blind
rename (`agentcrm`→`agentdoc`, `AgentCRM`→`AgentDoc`, `AGENTCRM`→`AGENTDOC`,
`ACRMENC1`→`ADOCENC1`, `acrm`→`adoc`) and then stripped of everything CRM.
Most of those files were themselves copied from AgentCMS (cms-ia), see
`../agentcrm/SHARED.md`. When fixing a bug in one of them, check whether the
AgentCRM / cms-ia original needs the same fix (and vice versa).

"Renamed" below means only the blind rename was applied.

## Storage, git, crypto (unchanged infrastructure)

| AgentDoc file | AgentCRM origin | cms-ia origin | Changes in AgentDoc |
|---|---|---|---|
| `src/shared/storage/types.ts` | same path | `src/services/storage/types.ts` | Renamed. |
| `src/shared/storage/registry.ts` | same path | `src/services/storage/registry.ts` | Renamed. |
| `src/shared/storage/http.ts` | same path | `src/services/storage/http.ts` | Renamed. **Quiet probes:** `withQuietStorageErrors(fn)` runs `fn` without error toasts (errors still thrown); every storage toast goes through `reportStorageError()` (`performRequest`, `unsupported`, the local-folder access error). The scope is a tab-wide counter, so a request of another feature failing during the few seconds of a probe is not toasted either. **The AgentCRM / cms-ia originals toast every failed request, also during "Test connection"** (one "check the storage credentials in Settings" toast per request next to the inline result) — port when touching them. |
| `src/shared/storage/batch.ts` | same path | `src/services/storage/batch.ts` | Renamed. |
| `src/shared/storage/testConnection.ts` | same path | `src/services/storage/testConnection.ts` | Renamed (probe file `.agentdoc-probe.txt`). The probe runs inside `withQuietStorageErrors` (see `http.ts`): its result is shown inline only. |
| `src/shared/storage/mime.ts`, `kvStore.ts`, `sigv4.ts` (+ `sigv4.test.ts`) | same paths | `src/services/storage/*` | Renamed. |
| `src/shared/storage/storage.test.ts` | same path | `src/services/storage/storage.test.ts` | Renamed. |
| `src/shared/storage/connectors/s3.ts`, `localFolder.ts`, `browserMirror.ts` | same paths | `src/services/storage/connectors/*` | Renamed. |
| `src/shared/storage/connectors/gitPages.ts` | same path | `src/services/storage/connectors/gitPages.ts` | Token reuse no longer tied to the git-json backend: an empty `token` falls back to `getGitToken(settings)` (the user's own token for that repo, whatever uses it — docs-fs project, journal, hosting). **Wave 2:** `commitBatch(ops, { message })` uses the caller's human commit message (data branches keep `[skip ci]`); `revision()` = branch head (one request, for polling); `getMany(paths)` reads many files over one tree listing with the transport's batched `readTexts` (GitHub GraphQL 50 blobs / request + parallel REST fallback, GitLab parallel raw reads); `listPrefixItems()` (paths + sizes from the tree); one head check serves every call within 1.5 s (was: one `headSha` request per `get` — 100+ requests to load a project) and `commitBatch` always lists the current head. **The AgentCRM / cms-ia originals have the per-`get` head check and the fixed commit message too** — port when touching them. The tarball / zipball API was not used: it answers with a redirect to codeload.github.com, which is not reliably CORS-enabled for the browser admin, and would need gzip + tar parsing in the client. |
| `src/shared/storage/types.ts` (AgentDoc additions) | — | — | Optional connector methods `revision()`, `getMany()`, `listPrefixItems()`, and `CommitOptions` for `commitBatch`. |
| `src/shared/storage/connectors/memory.ts` | same path | — (AgentCRM) | Renamed. |
| `src/shared/storage/connectors/connectors.test.ts` | same path | `src/services/storage/connectors/connectors.test.ts` | Paths `crm/…` → `docs/…`. |
| `src/shared/siteFiles.ts` | same path | `src/services/siteFiles.ts` | Renamed. |
| `src/shared/git/*.ts` (`index`, `types`, `encoding`, `http`, `handleStore`, `blobCache`, `github`, `gitlab`, `localFs`, `git.test.ts`) | same paths | `src/services/git/*` | Renamed (IndexedDB names, picker id, bootstrap commit message). |
| `src/shared/crypto/index.ts` (+ `crypto.test.ts`) | same path | `src/services/docstore/sqliteCrypto.ts` | Renamed — magic **`ADOCENC1`** (files encrypted by AgentCRM, `ACRMENC1`, are not readable). Test strings. |
| `src/shared/lib/toast.ts`, `src/shared/lib/utils.ts` | same paths | `src/lib/toast.ts`, `src/lib/utils.ts` | Renamed. |

## Runtime config, data layer, core

| AgentDoc file | AgentCRM origin | cms-ia origin | Changes in AgentDoc |
|---|---|---|---|
| `src/lib/runtimeConfig.ts` | same path | `src/lib/runtimeConfig.ts` | **New union** `docs-fs` (Docusaurus project on a storage connector: `connector`, public `settings`, `root`) / `local` / `journal`; optional **`hosting`** `{ connectorId, settings }` on every config (where the built site is published), secret keys stripped from it too; git-json / Firebase removed; `datasetId` per backend; `dataConnectorOf()`; `getGitToken` keyed on any `{ provider, owner, repo, project }`. |
| `src/lib/runtimeConfig.test.ts` | same path | — | Rewritten for docs-fs / hosting (secrets never serialised, per-dataset scoping, `forgetSecrets`). |
| `src/data/types.ts` | same path | `src/services/docstore/types.ts` | Docs collections + `BackendKind` (decided by the main agent). |
| `src/data/core.ts`, `patch.ts`, `memory.ts` | same paths | `src/services/docstore/core.ts` (core only) | Renamed; comment only. |
| `src/data/local.ts` | same path | `src/services/docstore/localStore.ts` | Renamed (collections come from `COLLECTIONS`). |
| `src/data/registry.ts` | same path | — (AgentCRM) | `firebaseCache` option removed; docs-fs mentioned as the lazy backend. |
| `src/data/index.ts` | same path | — (AgentCRM) | Registers `memory`, `local`, `journal`; **`docs-fs` lazily from `./docsFs`**; Firebase / git-json registrations removed. |
| `src/data/docsFs/index.ts` | — | — | **Stub**: `createDocsFsStore()` throws "docs-fs backend not implemented yet". |
| `src/data/journal/*` (`access`, `codec`, `index`, `journalStore`, `merge`, `rekey` + tests) | same paths | — (AgentCRM) | Renamed; tests use the docs collections (`docs`, `config`, `redirects`). |
| `src/data/files/{index,ids,journal,local,memory}.ts` (+ `files.test.ts`) | same paths | — (AgentCRM) | Comment (backends table, `assets` collection); git-json / Firebase tests removed. |
| `src/core/hlc.ts`, `ids.ts` (+ tests) | same paths | — (AgentCRM) | Renamed. |
| `src/core/pluginRegistry.ts` (+ test) | same path | `src/core/pluginRegistry.ts` | Typed **docs** actions (`DocActionPayloads`: `doc.created`, `doc.updated`, `doc.deleted`, `doc.moved`, `site.published`, `config.updated`) replace the CRM ones. |
| `src/core/opsContextLike.ts` | same path | — (AgentCRM) | `DocUser` instead of `CrmUser`. |
| `src/ops/context.ts` | same path | — (AgentCRM) | Docs `OpsAction`s and the admin / editor / viewer matrix; `depth` (automations) removed. |
| `src/ops/context.test.ts` | same path | — | Rewritten for the docs permissions + `emit`. |
| `src/ops/staged.ts` | same path | — (AgentCRM) | Comments; `depth` removed. |

## Admin shell and UI kit

| AgentDoc file | AgentCRM origin | cms-ia origin | Changes in AgentDoc |
|---|---|---|---|
| `src/main.tsx` | same path | `src/main.tsx` | Minimal: i18n + `<App />` (no extension runtime, features or safe mode yet). |
| `src/app/App.tsx` | — | — | Placeholder ("AgentDoc admin — coming soon", via `t()`). |
| `src/i18n/index.ts`, `parity.test.ts` | same paths | `src/i18n/*` | Parity test tolerates a missing `src/features/`. |
| `src/i18n/en.json`, `fr.json` | same paths | — | CRM keys removed (nav, field types, activities, files…); roles admin / editor / viewer; `app.placeholder`, `app.tagline`. |
| `src/index.css`, `index.html`, `public/config.js`, `public/favicon.svg` | same paths | same paths | Renamed; one comment. The `runtime/*` import map is kept (extensions come later; `public/runtime/` does not exist yet). |
| `src/components/ui/{Button,Checkbox,ConfirmDialog,Display,Input,Menu,Overlay,Popover,Table,Tabs,Toast,download}.tsx/.ts` (+ `Popover.test.tsx`) | same paths | — (AgentCRM kit) | Renamed. |
| `src/components/ui/colors.ts` | same path | — | `OptionColor` / `OPTION_COLORS` defined locally (was `core/fields`). |
| `src/components/ui/Markdown.tsx` | same path | — | Stored-file images (`file:<id>`, files bridge, lightbox) removed: https images only. |
| `src/components/ui/index.ts` | same path | — | CRM exports removed. |

## CLI (`agent/`)

| AgentDoc file | AgentCRM origin | cms-ia origin | Changes in AgentDoc |
|---|---|---|---|
| `agent/bin.ts`, `cli.ts`, `output.ts`, `browserEnv.ts`, `paths.ts`, `semver.ts`, `home.ts`, `credentialSources.ts`, `lucide-umd.d.ts` | same paths | `agent/*` (same names) | Renamed; texts. |
| `agent/credentials.ts` | same path | `agent/credentials.ts` | `firebase` credential type removed; texts. |
| `agent/sites.ts` | same path | `agent/sites.ts` | Texts. |
| `agent/remote.ts` | same path | `agent/remote.ts` | Firebase `apiKey` exception removed from `findSecretKeys`. |
| `agent/ops/hosting.ts`, `agent/ops/fsConnector.ts` | same paths | `agent/ops/hosting.ts` | `Target` type moved here (was `ops/plan.ts`). **Wave 2 (fsConnector):** walks skip `node_modules`, `.git`, `.docusaurus`, `.cache`… (any depth) and `build` / `dist` / `coverage` (root); `listPrefix` walks only the prefix folder and prunes sub-folders that can't match; `revision()` = sha1 of (path, size, mtime) — what docs-fs polls (no file read). The AgentCRM original walks the whole root on every `list` / `listPrefix` — same fix applies. |
| `agent/ops/publishTarget.ts` | — | — | `connectorPublishTarget` now wraps `src/publish/target.ts` (staged + one `commitBatch` in `flush()`): a publish to a git host is ONE commit (it was one commit per 50-file upload chunk plus one for deletes). `src/app/hosting.ts` (admin) still has its own non-staged target — see the note to agent G. |
| `agent/commands/index.ts` | same path | `agent/commands/*` | Only help, version, status, credentials, site, serve; AgentDoc help text. |
| `agent/commands/meta.ts` | same path | — | `version` + `status` only (`options` removed: depended on `catalog.ts` / install plans); advice no longer names deploy-admin / doctor. |
| `agent/commands/credentials.ts` | same path | `agent/commands/credentials.ts` | Firebase session hooks removed. |
| `agent/commands/site.ts` | same path | — | docs-fs / journal credential warnings; `site add` takes the hosting from `runtime.hosting` and no longer opens the store (`TODO(contract)`). |
| `agent/commands/serve.ts`, `types.ts`, `util.ts` | same paths | — | util: CRM filter / sort parsing removed. |
| `agent/cli.test.ts`, `agent/bundle.test.ts` | same paths | same paths | Rewritten for the remaining commands (site registry round trip, no install / MCP). |
| `agent/testing/{cli,fakeS3,fakeGithub}.ts` | same paths | `agent/testing/*` | Renamed. |

## Build, CI, plugin

| AgentDoc file | AgentCRM origin | cms-ia origin | Changes in AgentDoc |
|---|---|---|---|
| `vite.config.ts`, `vite.agent.config.ts`, `tsconfig.json`, `tsconfig.agent.json`, `tailwind.config.js`, `postcss.config.js` | same paths | same paths | Renamed (bundle `dist/agent/agentdoc.mjs`). |
| `scripts/write-version.mjs`, `write-admin-manifest.mjs` | same paths | same paths | Reads `package.json → agentdoc` with defaults; texts. |
| `scripts/check-skills.mjs`, `sync-version.mjs`, `build-hermes.mjs` | same paths | same paths | Skip cleanly while `plugin/skills` / `hermes/` don't exist; Hermes tags / helpers for the AgentDoc skills (install, manage, write, admin, extensions); npm package regex `@fleox-agent-doc/agentdoc`. |
| `package.json` | same path | — | `build:examples`, `gen:runtime-stubs` removed; `check:hermes` runs the Python tests only when `hermes/tests` exists. |
| `.github/workflows/{ci,release}.yml`, `.github/ISSUE_TEMPLATE/*`, `.github/pull_request_template.md` | same paths | same paths | Renamed; issue template backends. |
| `.claude-plugin/marketplace.json` | same path | same path | AgentDoc descriptions and tags. |
| `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md` | same paths | same paths | Product names; security model for docs-fs / roles admin–editor–viewer. |

## Removed from the copy (CRM-only)

Firebase backend and sessions (`src/data/firebase*`, `agent/firebase*`), git-json
backend (`src/data/gitJson*`), HTTP file store (`src/data/files/http.ts`, Firebase
only), CRM search (`src/core/search.ts`), CRM UI (`FieldInput`, `FieldValue`,
`ObjectIcon`, `fieldContext`, `files/`), CLI `catalog.ts`, `mcp/server.ts`
(+ test), `ops/{session,install,plan,dryRun}.ts`, commands `install`, `doctor`,
`deploy-admin`, `tools`, `mcp`, `options`, scripts `build-examples.mjs`,
`gen-runtime-stubs.mjs`. The AgentCRM originals are the starting point when they
are rebuilt for docs.

## Extensions & appearance (Phase 5)

| AgentDoc file | AgentCRM origin | cms-ia origin | Changes in AgentDoc |
|---|---|---|---|
| `src/appearance/color.ts` | same path | — | Header comment only. |
| `src/appearance/palettes.ts` | same path | — | `NEUTRAL_SCALES` only (the default accent scale is not needed: no appearance = the theme's own colors). |
| `src/appearance/{types,fonts,presets,schema}.ts` | same paths | — | Rewritten for the PUBLISHED site: `SiteAppearance { preset, accent, neutral, radius, font, headingFont?, codeTheme, logo?, logoDark?, favicon?, customCss? }` (no density / sidebar / buttons / contrast / defaultMode — color mode stays in the site config); serif fonts; docs presets; `explicitAppearance` keeps valid keys one by one. |
| `src/appearance/css.ts`, `codeThemes.ts`, `codeThemeLoaders.ts` | — (`css.ts` replaces `apply.ts`) | — | New: `docsAppearanceCss` (theme `appearanceCss` → `--ad-*` variables, explicit values only), `accentColors` (readable steps per mode), `adminAccentVars`; shiki light / dark pairs. |
| `src/extensions/api.ts` | same path | — | `RUNTIME_GLOBAL = "__AGENTDOC_RUNTIME__"`; runtime specifiers without `react-dom/client` / `lucide-react` (extensions bundle their icons); `client` limit (128 KB). |
| `src/extensions/package.ts` | same path | — | Kinds `theme` / `component` / `module`, optional `client.js`, no category / dependsOn, AgentDoc reserved ids. |
| `src/extensions/loader.ts`, `nodeImport.ts` | same paths | — | Renamed only. |
| `src/extensions/registry.ts` | same path | — | Per-kind activation: theme → `registerTheme(themeManifestOf(...))` (extends a built-in theme), component → `registerMdxComponent`, module → AI tools, components, plugin filters / actions, site CSS / JS, admin feature through an injectable registrar (`setFeatureRegistrar`); `registered` summary per extension. |
| `src/extensions/runtime.ts` | same path | — | Node-safe core API (definitions, ops, plugin registry, HTML / MDX / theme helpers, appearance engine) + admin keys filled by `extendRuntime()` (`adminRuntime.ts`). |
| `src/extensions/{types,testing,runtime.test,package.test,e2e.test}.ts` | same paths | — | Rewritten for the docs kinds; `publish.ts` / `assets.ts` (build integration) are new. |
| `src/ops/extensions.ts` | same path | — | No module dependencies; `selectTheme`; `selected` in summaries; uninstall keeps the site `theme.id` (builds warn and fall back). |
| `src/ops/appearance.ts`, `modules.ts` | same paths | — | Appearance ops for `SiteAppearance` (`setAppearanceImage`, `listAppearancePresets`); modules = module extensions + `config/modules` configuration (no built-in module catalog). |
| `agent/ops/extensions.ts` | same path | — | `installCliExtensionSync()` plugs the loader into every build; `AGENTDOC_SAFE`; no session object. |
| `agent/ops/extPackage.ts` | same path | — | + `client.js`. |
| `agent/ops/extCheck.ts`, `extScaffold.ts` | same paths | — | Docs kinds; the check renders the starter demo site (+ a page using every component); scaffold pinned to the CLI version, `--into`. |
| `agent/ops/extScreenshot.ts` | — | `agent/ops/extScreenshot.ts` | Renamed (profile / query prefixes). |
| `agent/ops/extPreview.ts` | — | `agent/ops/extPreview.ts` (idea) | Rewritten: starter demo site + extensions → folder, optional screenshots through `agent/ops/preview.ts`'s server. |
| `agent/commands/ext.ts`, `appearance.ts` | `agent/commands/ext.ts`, `customize.ts` | — | `ext preview`, `--select`, `--into`; `appearance get|set|preset|logo|reset`. |
| `scripts/gen-runtime-stubs.mjs`, `scripts/build-examples.mjs` | same paths | — | AgentDoc specifiers; examples paper / api-endpoint / feedback; `client.js`. |
| `external/vite.extension.ts`, `external/tsconfig.base.json` | same paths | — | AgentDoc runtime externals. |
| `public/runtime/*.js` | same paths | — | Regenerated / rewritten for `__AGENTDOC_RUNTIME__`. |
| `src/features/customize/*` | same path | — | Rewritten: Settings → Design (published-site appearance + live preview) and Settings → Extensions; `ExtensionHost` overlay. |

## Third-party data

| AgentDoc file | Origin | Changes in AgentDoc |
|---|---|---|
| `src/publish/markdown/emoji.ts` | Shortcode → emoji table of `node-emoji` 2.2.0 (data: `emojilib` 2.4.0, both MIT), the table `remark-emoji` uses when Docusaurus renders `:tada:` (`markdown.emoji`, default true) | Generated once from those packages (`search("")`, every name checked against `get()`), sorted; no code copied. |
