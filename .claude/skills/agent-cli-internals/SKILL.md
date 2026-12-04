---
name: agent-cli-internals
description: Contributor notes for the agentdoc CLI and MCP server (agent/), the AI tool catalog they expose (src/ai/), reference generators, the distributed agent skills (plugin/skills), the generated Hermes skills + Python scripts (hermes/), the website/ docs project and releases to npm. Invoke when changing agent/ commands or ops, the MCP server, an AI tool, a skill, hermes/, the release flow, or when asked to test AgentDoc end to end in this repository.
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
- **Publish targets** (`agent/ops/publishTarget.ts`): `connectorPublishTarget` (git: one commit per batch) and `dirPublishTarget` (`--out`). Switch to `src/publish/target.ts` once it exists.
- **Import** (`agent/ops/evalConfig.ts`): `docusaurus.config.*` / `sidebars.*` are evaluated with `new Function` after stripping TS (`node:module` `stripTypeScriptTypes`, regex fallback) and replacing every import / require with an inert Proxy stub; results are JSON round-tripped. Failures become warnings and `importDocusaurus` falls back to `parseDocusaurusConfig`. Keep it dependency-free: it must work from the bundle.
- **Reference generators** (`agent/ops/reference/`): pure `openApiToReference` / `cliHelpToReference` → `GeneratedReference`; `planReference` / `applyReference` (one `runStaged` write) through the injectable `ReferenceOps`. Generated docs carry `agentdoc_generated`.
- **Preview** (`agent/ops/preview.ts` + `serve`): builds in memory, rebuilds on folder changes (`treeSignature` polling) or store changes, injects a reload script polling `/__agentdoc_build`.
- **Errors**: throw `CliError(code, message, hint)`; engine errors are mapped in `knownError` (`agent/output.ts`). Exit 0 ok, 1 failure, 2 usage / validation. An `internal` code reaching an agent is a bug.
- **Browser code in Node**: `agent/browserEnv.ts`; `tsconfig.agent.json` keeps the DOM lib. The bundle must run with Node alone (`agent/bundle.test.ts`).
- **MCP** (`agentdoc mcp`): stdio JSON-RPC 2.0, protocol `2025-06-18` (older accepted), tools = `listAiTools()`, resources `agentdoc://config|sidebars|lint`, prompts `write_page`, `review_docs`, `translate_docs`. `createMcpServer` takes injectable `call` and `resources` (tests use fakes).

## Three audiences, one source

| Folder | For | Rule |
|---|---|---|
| `agent/` | the `agentdoc` CLI (npm `@fleox-agent-doc/agentdoc`, bundled to `dist/agent/agentdoc.mjs` + chunks) | `--json` → one object |
| `plugin/skills/` | Claude Code plugin + any agent | the source of truth: 5 skills, English only (no accents), pinned `npx -y @fleox-agent-doc/agentdoc@<version>` |
| `hermes/` | Hermes Agent / Python agents | generated by `scripts/build-hermes.mjs` (helpers in `HELPERS`, e.g. `translate_batch.py`) |

`npm run check:skills` (after `npm run build`) validates commands / actions against `help --json`, pins, frontmatter and English prose.

## Tests

- `agent/cli.test.ts` (contract + usage errors, REQUIRED command list), `agent/mcp/server.test.ts`, `agent/ops/evalConfig.test.ts`, `agent/ops/reference/reference.test.ts`, `src/ai/tools.test.ts` (fake ops via `vi.mock`), `agent/e2e-local.test.ts` (real engine on temp folders; `agent/testing/engine.ts` skips the suites while ops are contract stubs throwing "not implemented yet"), `agent/bundle.test.ts`.
- Tests never touch the network; `AGENTDOC_HOME` / `AGENTDOC_DIST` point at temp folders.
- Before handing over: `npm run typecheck`, `npm test`, `npm run build`, `npm run check:skills`, `npm run check:hermes`.

## The website

`website/` is an AgentDoc project. After changing commands, regenerate its CLI reference:

```bash
npm run build
node dist/agent/agentdoc.mjs reference from-cli-help "node dist/agent/agentdoc.mjs help" --into reference/cli --dir website --yes
node dist/agent/agentdoc.mjs lint --dir website
```

## Releases

1. `changelog.json` entry (newest first) in the feature commit.
2. Bump `package.json → agentdoc.dataSchema` / `minSkillsVersion` when needed.
3. `npm version patch|minor` (syncs plugin.json, skills, README, website docs; rebuilds; regenerates Hermes).
4. Push the tag: `.github/workflows/release.yml` publishes with provenance.
5. Verify from outside the repo: `cd /tmp && npx -y @fleox-agent-doc/agentdoc@<v> version --json`.

No Claude attribution in commits or PRs.
