---
name: agent-cli-internals
description: Contributor notes for the agentdoc CLI and MCP server (agent/), the AI tool catalog they expose (src/ai/), reference generators, the distributed agent skills (plugin/skills), the generated Hermes skills + Python scripts (hermes/), the website/ docs project, the extension CLI and the automatic npm release (tag → GitHub Actions → trusted publishing). Invoke when changing agent/ commands or ops, the MCP server, an AI tool, a skill, hermes/, the release flow, or when asked to test AgentDoc end to end in this repository.
---

# agentdoc CLI, MCP, skills — contributor notes (this repo)

Read [CLAUDE.md](../../../CLAUDE.md) ("CLI & MCP", "Contracts for parallel agents") and [AGENTS.md](../../../AGENTS.md) first. Don't commit, push or publish unless the user asked in this conversation: pushing a `v*` tag publishes to npm.

## One engine, four front doors

The admin (`src/features/`), the CLI (`agent/commands/`), the MCP server (`agent/mcp/server.ts`) and the in-admin assistant all call `src/ops/` over the `DataStore` API. A business rule in a command is a bug: move it to an op, test it there (`setupTestDocs()` from `src/ops/testing.ts`), call it from every door.

- **AI tools** are declared once in `src/ai/tools.ts` (`AI_TOOLS`); extensions add theirs with `registerAiTool` (lives in the dependency-free `src/ai/registry.ts` with the `AiTool` / `JsonSchema` types, re-exported by `tools.ts`, so the extension runtime does not pull the catalog). Every door lists `listAiTools()`. Handlers call ops only and return compact JSON (`summarizeDoc`, `docDetails`). `publish_site` needs a target: the front door installs `setPublishTargetResolver` (the CLI session does it in `tools call` and `mcp`).
- A new tool needs a precise description, a JSON schema (inputs are validated by `callTool` / `checkToolInput` before the handler) and `mutating` set right. Add it to `EXPECTED` in `src/ai/tools.test.ts` and to `website/docs/reference/ai-tools.md`.

## CLI architecture

- **State**: `~/.agentdoc` or `$AGENTDOC_HOME` (`agent/home.ts`): `sites.json` (registered sites, never secrets), `credentials.json` (0600; types `s3`, `github`, `gitlab`, `passphrase`, `anthropic`), `locks/<alias>.lock`. `$AGENTDOC_DIST` points the CLI at another `dist/` (tests), `$AGENTDOC_SITE` picks the site.
- **Sessions** (`agent/ops/session.ts`): `resolveSource` picks a registered site or a LOCAL project folder (`--site` > `--dir` > `$AGENTDOC_SITE` / `agentdoc.site.json` > the folder containing `agentdoc.config.json` > the only site > the default). `openStore` registers the Node `local-folder` connector (`agent/ops/fsConnector.ts`) in the storage registry, sets the runtime override and opens the docs-fs store with the credential's secrets. `withSession(io, options, { write }, work, human)` locks on writes (local folders: `dirLockName`), prints the work's result, closes; a work returning `undefined` printed a plan itself. `docs` uses `--project` for the folder because `--dir` filters docs.
- **Plans**: `confirmOrPlan` prints `{ needsConfirmation: true, plan }` unless `--yes`. `docs move` previews through `agent/ops/dryRun.ts` (the op on an in-memory copy, mutations recorded). `publish` previews with `publishSite({ dryRun: true })` and refuses lint errors unless `--allow-lint-errors`.
- **Publish targets** (`agent/ops/publishTarget.ts`): `connectorPublishTarget` wraps the shared `src/publish/target.ts` (the admin uses the same one: uploads and deletes are staged and applied by `flush()`, so a whole publish is ONE commit on git hosts) and `dirPublishTarget` (`--out`, paths can't escape the folder).
- **Import** (`agent/ops/evalConfig.ts`): `docusaurus.config.*` / `sidebars.*` are evaluated with `new Function` after stripping TS (`node:module` `stripTypeScriptTypes`, regex fallback) and replacing every import / require with an inert Proxy stub; results are JSON round-tripped. Failures become warnings and `importDocusaurus` falls back to `parseDocusaurusConfig`. Keep it dependency-free: it must work from the bundle.
- **Reference generators** (`agent/ops/reference/`): pure `openApiToReference` / `cliHelpToReference` → `GeneratedReference`; `planReference` / `applyReference` (one `runStaged` write) through the injectable `ReferenceOps`. Generated docs carry `agentdoc_generated`.
- **Preview** (`agent/ops/preview.ts` + `serve`): builds in memory, rebuilds on folder changes (`treeSignature` polling) or store changes, injects a reload script polling `/__agentdoc_build`.
- **Errors**: throw `CliError(code, message, hint)`; engine errors are mapped in `knownError` (`agent/output.ts`). Exit 0 ok, 1 failure, 2 usage / validation. An `internal` code reaching an agent is a bug.
- **Browser code in Node**: `agent/browserEnv.ts`; `tsconfig.agent.json` keeps the DOM lib. The bundle must run with Node alone (`agent/bundle.test.ts`).
- **Extensions & appearance** (`agent/commands/ext.ts`, `agent/commands/appearance.ts`): `ext new|check|preview|pack|install|list|enable|disable|uninstall|export` and `appearance` call `src/extensions/` / `src/ops/appearance.ts`. The CLI loads the same enabled extensions as the admin (`preparePublish`), so builds are identical; their AI tools join `tools` and the MCP server. `ext install` is a plan unless `--yes` and is never an AI tool; `AGENTDOC_SAFE=1` disables extensions.
- **Import of untrusted repositories**: `import docusaurus --no-eval` (install plans: `"evalConfig": false`) reads the config statically and runs no code from the repository.
- **MCP** (`agentdoc mcp`): stdio JSON-RPC 2.0, protocol `2025-06-18` (older accepted), tools = `listAiTools()`, resources `agentdoc://config|sidebars|lint`, prompts `write_page`, `review_docs`, `translate_docs`. `createMcpServer` takes injectable `call` and `resources` (tests use fakes).

## Three audiences, one source

| Folder | For | Rule |
|---|---|---|
| `agent/` | the `agentdoc` CLI (npm `@fleox/agentdoc`, bundled to `dist/agent/agentdoc.mjs` + chunks) | `--json` → one object |
| `plugin/skills/` | Claude Code plugin + any agent | the source of truth: 5 skills, English only (no accents), pinned `npx -y @fleox/agentdoc@<version>` |
| `hermes/` | Hermes Agent / Python agents | generated by `scripts/build-hermes.mjs` (helpers in `HELPERS`, e.g. `translate_batch.py`) |

`npm run check:skills` (after `npm run build`) validates commands / actions against `help --json`, pins, frontmatter and English prose.

## Tests

- `agent/cli.test.ts` (contract + usage errors, REQUIRED command list), `agent/mcp/server.test.ts`, `agent/ops/evalConfig.test.ts`, `agent/ops/reference/reference.test.ts`, `src/ai/tools.test.ts` (fake ops via `vi.mock`), `agent/bundle.test.ts`.
- End to end, the CLI in-process on temp folders (fakes in `agent/testing/`: `fakeGithub.ts`, `fakeS3.ts`): `e2e-local`, `e2e-publish` (folder / fake S3 / fake GitHub Pages, ONE commit per publish), `e2e-import`, `e2e-roundtrip` (lossless Docusaurus import / export on `fixtures/docusaurus-sample`), `e2e-i18n`, `e2e-install`, `e2e-mcp`, `e2e-extensions` (needs `npm run build:examples`). `agent/testing/engine.ts` still skips a suite when an op throws "not implemented yet" — every op is implemented now, so any such skip is a regression.
- Tests never touch the network; `AGENTDOC_HOME` / `AGENTDOC_DIST` point at temp folders.
- Before handing over: `npm run typecheck`, `npm test`, `npm run build`, `npm run check:skills`, `npm run check:hermes` (+ `npm run build:examples` when extensions changed).

## The website

`website/` is an AgentDoc project. After changing commands, regenerate its CLI reference:

```bash
npm run build
node dist/agent/agentdoc.mjs reference from-cli-help "node dist/agent/agentdoc.mjs help" --into reference/cli --dir website --yes
node dist/agent/agentdoc.mjs lint --dir website
```

## Releases (npm `@fleox/agentdoc`, automatic from GitHub)

Same setup as agent-photo / agent-3d: **pushing a `v*` tag publishes**. Nobody runs `npm publish` by hand and no npm token is stored anywhere — `.github/workflows/release.yml` uses npm **trusted publishing** (OIDC, `id-token: write`; trusted publisher on npmjs.com = GitHub Actions, `fleox/agentdoc`, workflow `release.yml`, no environment).

1. `changelog.json` entry (newest first: `version`, `date`, `breaking`, `changes[]`, `actions[]` such as `deploy-admin`) — normally already in the feature commit. It becomes the GitHub Release notes.
2. Bump `package.json → agentdoc.dataSchema` / `minSkillsVersion` when needed.
3. On an up-to-date, clean `main`: `npm version patch|minor|major`. The `version` script runs `scripts/sync-version.mjs` (plugin.json, skills' `metadata.version` + pinned `@fleox/agentdoc@x.y.z`, README, `website/docs`), rebuilds, regenerates Hermes and the website CLI reference (`website/docs/reference/cli`, which carries the version — CI fails when it is stale) and stages it all in the version commit + annotated tag `vX.Y.Z`.
4. `git push --follow-tags`. `release.yml` then: checks the tag equals `package.json` version → `npm ci --legacy-peer-deps` → typecheck, tests, build, bundle test, check:skills, check:hermes → smoke test of the packed tarball (`npm pack` + `npx agentdoc version`) → `npm install -g npm@latest` (trusted publishing needs npm ≥ 11.5.1) → `npm publish --provenance --access public --ignore-scripts` → `gh release create` with the notes built from `changelog.json`.
5. Both publish steps are idempotent: a version already on the registry is skipped, an existing GitHub Release is left alone — re-running the workflow or re-pushing a tag is safe.
6. Verify from outside the repo: `cd /tmp && npx -y @fleox/agentdoc@<v> version --json` (the registry can take a few minutes; npm may briefly show a `0.0.0-stage` placeholder).

History: 0.1.0 was published by hand (npm only allows configuring trusted publishing on an existing package), then `v0.1.0` was tagged to validate the workflow (publish skipped, release created). If the trusted-publisher link breaks (repo renamed, workflow file renamed), the publish step fails with an auth error: fix the trusted publisher on npmjs.com, never add an `NPM_TOKEN` secret. If the workflow fails before the publish step, fix it on `main` and move the tag (`git tag -fa vX.Y.Z -m vX.Y.Z && git push -f origin vX.Y.Z`, with the user's agreement); once a version is on npm it can't be republished — release the next patch.

Releasing is outward-facing: run `npm version` / push a tag only when the user asked for a release in this conversation. No Claude attribution in commits, tags or PRs.
