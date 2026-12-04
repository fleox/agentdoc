---
name: agentdoc-extensions
description: "Change how an AgentDoc documentation site looks and extend what it can render - set the published site's design (accent color, grays, corners, fonts, code colors, logo, favicon, custom CSS, presets), and create, test and ship extensions - themes (templates + CSS of the published site), MDX components rendered at build time (e.g. an API endpoint block) and modules (publish hooks, admin settings page, AI tools) - then install, enable, select, disable, export or uninstall them on a project. Use when the user wants a custom design, a new theme, a component AgentDoc does not support yet, a widget on every page, or asks how AgentDoc extensions work."
version: 0.1.0
author: AgentDoc
license: SEE LICENSE IN LICENSE
platforms: [macos, linux, windows]
metadata:
  hermes:
    tags: [AgentDoc, Documentation, Extensions, Plugins, Themes]
    related_skills: [agentdoc-install, agentdoc-manage, agentdoc-write, agentdoc-admin]
---

# Design and extend AgentDoc sites

**Language:** talk to the user in their language; code, comments, files and these instructions stay in English.

Every command is `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py <command> --json` (one JSON object: `ok`, `data`, or `error` with a `hint` - act on it). Use `--dir <folder>` for a local project or `--site <alias>` for a registered site; inside the project folder neither is needed.

## Running the commands (Hermes)

Every `agentdoc <command>` below runs through this skill's Python wrapper: `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py <command> …`. It adds `--json`, prints the CLI's JSON object (`{"ok": true, "data": …}` or `{"ok": false, "error": {code, message, hint}}`) and exits with the CLI's code. In the reference files, `python3 <skill dir>/scripts/agentdoc.py` means the same command with this skill's directory.

- **Requirements:** Python 3.9+ (stdlib only) and **Node.js 20.6+**: the AgentDoc engine is the `@fleox-agent-doc/agentdoc` npm package, fetched by `npx` on first use and pinned to the version of these skills. Without Node.js the wrapper answers `node-missing` with how to install it. `AGENTDOC_CMD` overrides the engine command (e.g. `node /path/to/agentdoc.mjs` from a clone).
- **From Python:** `sys.path.insert(0, "${HERMES_SKILL_DIR}/scripts")`, then `from agentdoc import run, AgentdocError` — `run("site", "list")` returns `data` and raises `AgentdocError(code, message, hint)` when `ok` is false.
- **Plans:** a command that needs `--yes` and didn't get it writes nothing and answers `needsConfirmation: true` on `data` — test it with `needs_confirmation(data)` from the wrapper. The sentence "re-run with --yes" only exists in the human output, never match on text.
- **Secrets** never go through the chat. The user either types them in their own terminal (`python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py credentials set <account>` asks at a hidden prompt), or puts them in environment variables (e.g. in `~/.hermes/.env`) that you pass by name: `credentials set <account> --from-env VAR` (`--from-env KEY_ID,SECRET` for S3).

## First: does it need code at all?

Most "make it look like X" requests are **appearance**, not an extension:

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py appearance get --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py appearance preset --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py appearance set --accent "#0f766e" --font inter --code-theme vitesse --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py appearance logo ./logo.svg --json
```

- Values: `accent` (#rrggbb, a full OKLCH scale is generated, light and dark use readable steps), `neutral` (zinc, slate, stone, gray, neutral), `radius` (none, sm, md, lg, xl), `font` / `heading-font` (system, Google fonts such as inter, source-serif-4, fraunces; listed by `appearance get`), `code-theme` (github, vitesse, one, min, solarized, catppuccin, rose-pine, everforest, material, gruvbox, night-owl), `custom-css` (plain CSS or `@file.css`, uses the `--ad-*` variables). Presets: default, ocean, forest, sunset, graphite, editorial, violet.
- `appearance logo <file> [--kind logo|logo-dark|favicon]` takes a PNG / JPEG / GIF / WebP / SVG / ICO of 200 KB or less; `--remove` deletes it. `appearance reset [--branding]` goes back to the theme as shipped.
- Every write prints a plan (`needsConfirmation: true`); show it, get a yes, re-run with `--yes`. Nothing changes on the live site until the next `publish`.
- Built-in themes: `default` and `minimal` (`config set --set theme.id=minimal`). Color mode, navbar, footer, announcement bar: site config (skill `agentdoc-admin`).
- MCP / assistant tools with the same effect: `get_appearance`, `set_appearance`, `apply_appearance_preset`, `list_extensions`, `set_extension_enabled`.

Build an extension only when appearance and the built-in components (tabs, admonitions, details, DocCardList, mermaid) can't express it.

## How AgentDoc runs extensions (read before writing one)

AgentDoc renders the site itself (React to static HTML, in the browser admin or in Node). An extension is **one ES module** (`bundle.js`) plus `manifest.json`, with an optional `style.css` (published with the site) and `client.js` (a small vanilla script published with the site), packed in a ZIP:

- Installing stores the package **in the project** (`.agentdoc/extensions/<id>.json`, committed with the docs). Every build - admin, `agentdoc build` / `publish`, CI - loads the enabled extensions first, so every front door produces the same site.
- The bundle gets React, react-dom, react-i18next and the AgentDoc API (`@agent-doc/runtime`) from the host; keep them **external** (the scaffold does). Bundle anything else (icons, tiny libraries).
- **theme** - `defineTheme({ extends: "default", templates: { doc, … }, appearanceDefaults })`: React templates rendered to static HTML with serializable props, plus CSS / client JS. Selected as the site theme (`ext enable <id> --select`).
- **component** - `defineComponents({ components: { ApiEndpoint: { kind: "block", render(node, api) } } })`: MDX tags rendered at build time to static HTML. Attributes are inert literals, never evaluated.
- **module** - `defineModule({ register(api), aiTools, settingsPage, components })`: publish hooks (`page.head`, `page.bodyEnd`, `page.html`, `markdown.source`, `publish.extraFiles`), an admin settings page (module config), AI tools (MCP, assistant, `tools`).

## Safety rules (always)

- **Installing runs code** whenever the site is built and in the admin of every user who opens it. Before `ext install … --yes`, show the plan (id, version, author, upgrade or not, size, client.js) and get an explicit yes. Say so when the ZIP comes from an unknown source. Installing is never done through an AI tool.
- `ext install`, `ext enable`, `ext disable`, `ext uninstall` and `appearance` writes print a plan unless `--yes`.
- Never put secrets in module config or in a bundle: the project files are in git and the site is public. Module config refuses well-known secret keys.
- `client.js` runs on every page for every reader: keep it tiny, no tracking without the user's explicit request, no third-party scripts.
- If an extension breaks things: `ext disable <id> --yes`, `AGENTDOC_SAFE=1` for one CLI run, or open the admin with `?safe=1`.

## The toolchain: `agentdoc ext`

| Action | What it does |
|---|---|
| `ext new theme\|component\|module <id> [--into <path>] [--name "…"] [--author "…"]` | Scaffolds a standalone project: `package.json` (scripts build / typecheck / check / preview / pack pinned to this CLI), `vite.config.ts`, `tsconfig.json` mapped to `types/agentdoc-runtime.d.ts`, `manifest.json`, `src/index.tsx`, `src/style.css`, README. |
| `ext check [<dir\|zip>] [--kind …] [--no-call]` | Validates the manifest, sizes, imports, default export; loads it in a throw-away project, reports the theme / components / hooks / AI tools / settings page it registers, calls AI tools without required inputs, renders the demo site (plus a page using every component). Exit 1 when `data.valid` is false. |
| `ext preview [<dir\|zip>…] [--out <folder>] [--screenshots] [--color-scheme dark] [--page <path>]` | Renders the starter demo site with one theme and any components / modules into a folder; `--screenshots` captures desktop and mobile PNGs with a local Chrome (`<out>/.screenshots`). Look at them before telling the user it is done. |
| `ext pack [<dir>] [--out <zip>]` | Writes `<id>-<version>.zip`. |
| `ext install <zip\|dir> [--select] [--disabled] [--force] [--yes]` | Trial-loads it first (refused as `invalid-package` when it fails), then plans / installs. `--select` makes a theme the site theme. Upgrades keep the enabled state. |
| `ext list`, `ext enable <id> [--select]`, `ext disable <id>`, `ext uninstall <id>`, `ext export <id> [--out <zip>]` | Manage installed extensions (`load` shows `loaded`, `error`, `disabled`…). |

## Workflow

1. **Pick the kind and an id** (lowercase, digits, dashes, 3-50 characters; not default, minimal, docs, blog, pages, settings, extensions, appearance, agentdoc, core, runtime, admin, app, custom, theme). Prefix it with the company (`acme-api-blocks`).
2. **Scaffold:**
   ```bash
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py ext new component acme-api-blocks --author "Acme" --json
   cd acme-api-blocks && npm install
   ```
3. **Read the reference for what you build:** [references/theme-recipes.md](references/theme-recipes.md), [references/component-recipes.md](references/component-recipes.md), [references/module-recipes.md](references/module-recipes.md), [references/runtime-api.md](references/runtime-api.md) (authoritative signatures: the project's `types/agentdoc-runtime.d.ts`), [references/testing.md](references/testing.md).
4. **Implement, then verify after every meaningful change:**
   ```bash
   npm run typecheck && npm run build
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py ext check . --json
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py ext preview . --out preview --screenshots --json
   ```
5. **Install** (plan, the user's yes, then `--yes`), build and preview the real site:
   ```bash
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py ext install . --dir ../docs --json
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py ext install . --dir ../docs --yes --json
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py build --out build --dir ../docs --json
   ```
   For a release, bump `version` in `manifest.json` and install again (in-place upgrade). Publishing follows the usual plan-then-`--yes` rule (skill `agentdoc-write`).

## Golden rules

- The default export's `id` and `apiVersion` equal `manifest.json`'s.
- Templates and components produce static HTML: escape every value (`escapeHtml`, `escapeAttr`), never trust attributes, report misuse with `api.report(...)` so `lint` shows it.
- Use the `--ad-*` CSS variables so the project's appearance (accent, grays, fonts, radius) applies to your CSS, in light and dark mode.
- Component names are PascalCase and must not shadow built-ins (Tabs, TabItem, Details, Admonition, DocCardList, CodeBlock, Mermaid, Highlight).
- AI tool names start with the extension id in snake_case, with an agent-oriented description and an honest `mutating`.
- Hooks run on every build: keep them fast, deterministic (no dates, no randomness: unchanged files are skipped by hash) and free of network calls.
- Admin pages: every `<form>` has `data-form-type="other"`; read and write module config through `ops.getModuleConfig` / `ops.setModuleConfig`.
