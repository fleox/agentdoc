# AGENTS.md — maintenance rules for AI agents working on AgentDoc

Read `CLAUDE.md` first (architecture, hard rules, contracts). This file lists what must stay in sync when you change something.

## One engine, four front doors

- Business rules live in `src/ops/` only. The admin (`src/features/`), the CLI (`agent/commands/`), the MCP server (`agent/mcp/`) and the assistant call ops — never re-implement a rule (URLs, link rewriting, versioning, lint…) in a command or a page.
- Rendering lives in `src/publish/` + `src/themes/` and is called only through `src/ops/publish.ts` (`buildSite`, `publishSite`).
- AI tools are declared once in `src/ai/tools.ts`. MCP `tools/list`, `agentdoc tools list` and the assistant expose exactly `listAiTools()`. A new tool needs: a precise, agent-oriented description, a JSON schema whose `required` keys exist in `properties`, `mutating` set right (read-only MCP mode and the assistant's confirmation depend on it), a handler calling ops only, and a line in the tool test. `publish_site` stays a dry run unless `confirm: true`.

## Engine invariants

- The project files are the source of truth and stay Docusaurus-compatible and hand-editable. Unknown front matter and config keys are preserved verbatim; a file whose parsed content did not change is never rewritten.
- One user action = one `store.write()` = one commit on git. Multi-step operations (move with link rewriting, reference generation, version cut) go through `runStaged` (`src/ops/staged.ts`).
- Publishing never rewrites content files: its bookkeeping is `.agentdoc/publish-state.json`. It deletes only files it published before.
- Content is never executed: safe MDX components only; everything else is inert and reported by lint (`unsupported-mdx`).
- Generated reference pages carry `agentdoc_generated` in their front matter; regeneration is additive and idempotent (`agent/ops/reference/`), never overwrites a hand-written page, never deletes.

## Skills follow the code

- `plugin/skills/` is the single source of the agent skills. When a CLI command, option, output field or error code changes, update every skill / reference that mentions it **in the same change**.
- `npm run check:skills` (CI, after the build) fails when a skill calls a command or action missing from `help --json`, pins another version than `package.json`, uses non-portable frontmatter, or contains non-English prose (accented letters included — write "Diataxis", "French").
- Skills are 100% English; agents translate for the user at runtime.
- Commands in skills are always pinned: `npx -y @fleox-agent-doc/agentdoc@<version> <command> --json`. `npm version` runs `scripts/sync-version.mjs`, which bumps every pin (skills, README, `website/docs`).
- Never write a skill step that asks the user to paste a secret in the chat. Secrets go through `credentials set` (hidden prompt in the user's terminal) or `--from-env` / `--from-gh` / `--from-aws-profile`.
- Never write a skill step that publishes without showing the plan and getting the user's agreement.

## Hermes is generated

- `hermes/skills/` is generated from `plugin/skills/` + `hermes/python/` by `npm run hermes:build`. Never edit it by hand; regenerate and commit.
- `npm run check:hermes` fails when it is stale and runs the Python tests (`hermes/tests/`, fake engine, stdlib only).
- Python helpers stay stdlib-only, Python 3.9+, print one JSON object, and are listed in `HELPERS` of `scripts/build-hermes.mjs`.

## CLI contract

- `--json` → exactly one `{ ok, data }` or `{ ok: false, error: { code, message, hint } }` on stdout; logs on stderr.
- Exit 0 ok, 1 failure (including `lint` with errors), 2 usage error (bad arguments, invalid plan, validation).
- Destructive or site-wide commands (publish, docs move / delete, versions create / delete, locales remove, sidebars set, config set, import --overwrite, reference generation, deploy-admin) print `{ needsConfirmation: true, plan }` unless `--yes`. Agents must show the plan and get the user's agreement.
- Every error a user can hit has a `hint` saying what to do (`agent/output.ts` maps engine errors).
- Writes take the site lock (`lockSite`; local folders lock on a hash of their path); reads don't.
- Project resolution (`agent/ops/session.ts`): `--site` > `--dir` > `$AGENTDOC_SITE` / `agentdoc.site.json` > the project folder you are in (`agentdoc.config.json`) > the only site > the default.
- New command: add it to `agent/commands/index.ts` with `usage`, `summary`, `options` and `subcommands`; add it to the REQUIRED list and a usage-error case in `agent/cli.test.ts`; cover it in `agent/e2e-local.test.ts`; mention it in the relevant skill; regenerate the website CLI reference.

## Documentation (`website/`)

- `website/` is AgentDoc's own documentation and an AgentDoc project (dogfooding). Edit it with AgentDoc (`agentdoc docs … --dir website`), lint it (`agentdoc lint --dir website`).
- `website/docs/reference/cli/` is generated: after changing commands run `node dist/agent/agentdoc.mjs reference from-cli-help "node dist/agent/agentdoc.mjs help" --into reference/cli --dir website --yes`. CI fails when it is stale ("CLI reference up to date").
- `website/docs/reference/ai-tools.md` mirrors `src/ai/tools.ts`: after changing a tool, `npm run build && node scripts/gen-ai-tools-doc.mjs` rewrites its "## Tools" section (the text above it is hand-written). CI runs it with `--check`.

## Versions and releases

- `package.json` version = plugin version = skills' `metadata.version` = pinned commands. `dist/version.json` (built) carries `minSkillsVersion` and `dataSchema` from `package.json → agentdoc`.
- Bump `agentdoc.dataSchema` when an older admin could no longer read data written by the new one; `deploy-admin` refuses downgrades below it.
- Every release has a `changelog.json` entry (newest first) with `changes[]` and `actions[]` (e.g. `deploy-admin`), committed with the feature it describes. See `website/docs/contributing/releasing.md`.

## Tests

- `npx vitest run agent scripts src/ai` — CLI contract, AI tool catalog, MCP protocol, config evaluation, reference generators, bundle (when `dist/agent` exists), and the end-to-end suites (`agent/e2e-*.test.ts`, the CLI in-process, no network):
  - `e2e-local` — init → docs → lint → move → versions / translations → reference → export / import;
  - `e2e-publish` — publish to a folder (plan, re-publish skips everything, an edit uploads only its files, stale files deleted), to a fake S3 bucket and to fake GitHub Pages (exactly ONE commit per publish), a project in a fake GitHub repo (one commit per docs write, with its human message);
  - `e2e-roundtrip` — `fixtures/docusaurus-sample` import → export → re-import is byte-identical (one documented loss: `presets.classic.theme.customCss`);
  - `e2e-i18n` — version + locale + `translate` / `locales save` loop → `/fr/` and `/next/` routes, hreflang, dropdowns;
  - `e2e-mcp` — an MCP session on a real project (in-process, and over the bundle's real stdio when built);
  - `e2e-install` — install on local folders + deploy-admin → doctor all green;
  - `e2e-import` — `import docusaurus` executes the config, `--no-eval` / `evalConfig: false` run no repository code;
  - `e2e-extensions` — the example `feedback` module installed on a project exposes its AI tool in `tools list|call` and MCP (needs `npm run build:examples`, skipped otherwise).
- `src/publish/security.test.ts` builds a site from hostile content (`xss-payload.fixture.mdx` + a hostile site config) and asserts nothing executable comes out. Add a payload there when you add a renderer feature that outputs a URL or HTML.
- `npx tsc --noEmit -p tsconfig.agent.json` — the CLI typechecks with the DOM lib (it reuses browser-written modules through `agent/browserEnv.ts`).
- Tests never touch the network: stub `fetch` with the fakes (`agent/testing/fakeS3.ts`, `fakeGithub.ts`); point `AGENTDOC_HOME` and `AGENTDOC_DIST` at temp folders.

## Contributor skills

`.claude/skills/` holds Claude Code skills for working **on** this repository (not shipped in the npm package nor checked by `check:skills`): `agent-cli-internals`, `repo-presentation`, `create-mr`. Keep them true when the code they describe changes.
