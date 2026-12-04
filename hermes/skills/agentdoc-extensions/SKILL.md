---
name: agentdoc-extensions
description: "(Preview) Customise how an AgentDoc documentation site looks and which components its pages can use - choose and configure the built-in themes, and learn the planned extension model (themes and safe MDX components packaged as extensions). Use when the user asks for a custom design, a new theme, or a component AgentDoc does not support yet."
version: 0.1.0
author: AgentDoc
license: SEE LICENSE IN LICENSE
platforms: [macos, linux, windows]
metadata:
  hermes:
    tags: [AgentDoc, Documentation, Extensions, Plugins, Themes]
    related_skills: [agentdoc-install, agentdoc-manage, agentdoc-write, agentdoc-admin]
---

# AgentDoc extensions (preview)

**Language:** talk to the user in their language; keep commands and files in English.

AgentDoc renders sites itself (no Docusaurus / webpack build) with a theme and a registry of SAFE components: arbitrary JSX, `import` lines and swizzled React components are never executed. This keeps publishing possible from a browser or a CI job without a Node build, and keeps pages safe.

## Running the commands (Hermes)

Every `agentdoc <command>` below runs through this skill's Python wrapper: `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py <command> …`. It adds `--json`, prints the CLI's JSON object (`{"ok": true, "data": …}` or `{"ok": false, "error": {code, message, hint}}`) and exits with the CLI's code. In the reference files, `python3 <skill dir>/scripts/agentdoc.py` means the same command with this skill's directory.

- **Requirements:** Python 3.9+ (stdlib only) and **Node.js 20.6+**: the AgentDoc engine is the `@fleox-agent-doc/agentdoc` npm package, fetched by `npx` on first use and pinned to the version of these skills. Without Node.js the wrapper answers `node-missing` with how to install it. `AGENTDOC_CMD` overrides the engine command (e.g. `node /path/to/agentdoc.mjs` from a clone).
- **From Python:** `sys.path.insert(0, "${HERMES_SKILL_DIR}/scripts")`, then `from agentdoc import run, AgentdocError` — `run("site", "list")` returns `data` and raises `AgentdocError(code, message, hint)` when `ok` is false.
- **Plans:** a command that needs `--yes` and didn't get it writes nothing and answers `needsConfirmation: true` on `data` — test it with `needs_confirmation(data)` from the wrapper. The sentence "re-run with --yes" only exists in the human output, never match on text.
- **Secrets** never go through the chat. The user either types them in their own terminal (`python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py credentials set <account>` asks at a hidden prompt), or puts them in environment variables (e.g. in `~/.hermes/.env`) that you pass by name: `credentials set <account> --from-env VAR` (`--from-env KEY_ID,SECRET` for S3).

## What works today

- **Themes:** `default` (Docusaurus classic look) and `minimal`. Switch with `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py config set --set theme.id=minimal --json` (plan, then `--yes`), preview with `serve`.
- **Color mode, navbar, footer, logo, announcement bar:** site config (skill `agentdoc-admin`).
- **Components available in pages:** `Tabs` / `TabItem` (with `groupId`), `details`, `Admonition` and `:::note|tip|info|warning|danger` directives, `DocCardList`, `CodeBlock`, mermaid code fences, `Highlight`.

## When the user wants more

1. Check whether Markdown + admonitions + tabs can express it (they usually can) - see the `agentdoc-write` skill.
2. If a page needs a component AgentDoc lacks, `lint` reports it as `unsupported-mdx` and the page renders it inertly. Note it for the user rather than inventing workarounds with raw HTML.
3. Custom themes and component packs will be installable as extensions in a later release (the same model as AgentCRM / AgentCMS extensions: a validated bundle, never arbitrary code in content). Until then, `export docusaurus <out-dir>` gives a plain Docusaurus project for designs AgentDoc cannot produce.

Do not edit generated files or the published site by hand: the next publish overwrites them.
