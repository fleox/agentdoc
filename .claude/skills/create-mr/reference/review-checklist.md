# Auto-review checklist (AgentDoc)

What Claude looks for during Step 6 of `/create-mr`. Findings are sorted into
five buckets; each finding becomes a single `AskUserQuestion`. The hard rules
and contracts are in [CLAUDE.md](../../../../CLAUDE.md); what must stay in sync is
in [AGENTS.md](../../../../AGENTS.md).

## 1. Bugs

- One user action = one `store.write()` (with a `message`) = one commit on git.
  Multi-step ops (move with link rewriting, version cut, reference generation)
  go through `runStaged`.
- Docusaurus parity: doc ids, number prefixes, slugs, `index.md` / `README.md`,
  version and locale URL segments, `trailingSlash` (`src/core/routes.ts`). A
  route change must keep the golden tests on `fixtures/docusaurus-sample` green.
- Round trip: unknown front matter / config keys preserved, key order kept, a
  file whose parsed content did not change is not rewritten.
- Publishing: hash skip from `.agentdoc/publish-state.json`; deletes only files
  it published before (never the admin in `admin/`); failed deletes retried.
- Links: relative `.md` links resolved per version / locale; moves rewrite
  inbound links and add a redirect.
- Translations: `translatedFrom.hash` updated on save, stale detection intact.
- Safe MDX: unknown JSX / `import` stay inert and are reported by lint; no HTML
  injection (DOMPurify-safe output).
- Dates are epoch ms in stored docs.
- Appearance: only explicit values are stored; a project without appearance
  must build byte-identical output.
- CLI: no `process.exit()` after printing; one JSON object with `--json`;
  plans unless `--yes` for destructive / site-wide commands; writes take the
  site lock.

## 2. Architecture

- **One engine, four front doors**: a business rule in a page, a CLI command, the
  MCP server or the assistant instead of `src/ops/`.
- **AI tools declared once** in `src/ai/tools.ts`; every door lists
  `listAiTools()`; `mutating` is correct; `publish_site` stays a dry run unless
  `confirm: true`.
- `src/ops/`, `src/core/`, `src/publish/` stay free of React-in-the-admin, DOM
  and `window` (the CLI runs them in Node; themes render serializable props).
- Contract signatures of another agent's module unchanged (add optional fields).
- Admin main chunk stays lean: no static import from the shell of
  `src/ai/tools.ts`, `src/ops/index.ts`, `src/ops/publish.ts`,
  `src/publish/build.ts`, `src/themes/index.ts`, the extension runtime /
  registry or JSZip — use the light mirrors (`src/ai/registry.ts`,
  `src/themes/catalog.ts`, `src/extensions/safeMode.ts`) or a lazy import
  (`src/app/mainChunk.test.ts`).
- Extensions: the CLI and the admin load the same enabled extensions, so both
  builds stay identical; publish filters are typed in
  `src/core/pluginRegistry.ts`. A runtime export change touches runtime.ts,
  the stub in `public/runtime/` and `types/agentdoc-runtime.d.ts` together.

## 3. Style / conventions

- Strict TypeScript, no `any` without a reason, names matching the surrounding
  code, no dead code. UI strings through `t()` with `en` and `fr`.
- Forms: `data-form-type="other"`, buttons with the `<span>` icon wrapper.

## 4. Documentation

- Comments in English, only where the why is not obvious.
- Skills (`plugin/skills/`), `website/docs`, `README.md`, `changelog.json`
  updated with the behaviour they describe; Hermes regenerated.
- A new CLI command: `help --json` entry, test, skill mention, regenerated CLI
  reference.

## 5. Security

- No secret in `config.js`, the project files, a plan, a log, a `--json` answer,
  a skill step or the published site.
- Skills never ask for a secret in the chat.
- Content never executed; imported `docusaurus.config` is evaluated only by the
  CLI on the user's own files, with stubbed dependencies (`--no-eval` for
  untrusted repositories).
- URLs coming from content or config (links, images, front matter
  `custom_edit_url` / `image`, logo, favicon, `editUrl`) go through the safe URL
  helpers: `javascript:` / `vbscript:` / `data:text/html` are dropped.
- Installing an extension runs code: admin only with an explicit "I trust the
  author", plan + `--yes` in the CLI, never an AI tool; safe mode (`?safe=1`,
  `AGENTDOC_SAFE=1`) keeps working.
- No real customer site, pilot project or private content in fixtures, tests,
  docs or examples (the neutral fixture is `fixtures/docusaurus-sample`).
