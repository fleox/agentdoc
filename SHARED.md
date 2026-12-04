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
| `src/shared/storage/http.ts` | same path | `src/services/storage/http.ts` | Renamed. |
| `src/shared/storage/batch.ts` | same path | `src/services/storage/batch.ts` | Renamed. |
| `src/shared/storage/testConnection.ts` | same path | `src/services/storage/testConnection.ts` | Renamed (probe file `.agentdoc-probe.txt`). |
| `src/shared/storage/mime.ts`, `kvStore.ts`, `sigv4.ts` (+ `sigv4.test.ts`) | same paths | `src/services/storage/*` | Renamed. |
| `src/shared/storage/storage.test.ts` | same path | `src/services/storage/storage.test.ts` | Renamed. |
| `src/shared/storage/connectors/s3.ts`, `localFolder.ts`, `browserMirror.ts` | same paths | `src/services/storage/connectors/*` | Renamed. |
| `src/shared/storage/connectors/gitPages.ts` | same path | `src/services/storage/connectors/gitPages.ts` | Token reuse no longer tied to the git-json backend: an empty `token` falls back to `getGitToken(settings)` (the user's own token for that repo, whatever uses it — docs-fs project, journal, hosting). |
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
| `agent/ops/hosting.ts`, `agent/ops/fsConnector.ts` | same paths | `agent/ops/hosting.ts` | `Target` type moved here (was `ops/plan.ts`). Unused until deploy-admin / publish come back. |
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
