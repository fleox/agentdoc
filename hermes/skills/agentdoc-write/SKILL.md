---
name: agentdoc-write
description: "Write, restructure, review and maintain documentation in an AgentDoc site (Docusaurus-compatible) - pick the right page type (tutorial, how-to, reference, explanation), place it in the structure, follow the site's style guide, use admonitions / tabs / code blocks correctly, link by relative .md paths, lint before every publish, show the publish plan and get agreement, translate pages and generate reference docs from OpenAPI or CLI help. Use whenever the user asks to document something, edit or reorganise docs, review doc quality, translate docs or publish doc changes."
version: 0.1.0
author: AgentDoc
license: SEE LICENSE IN LICENSE
platforms: [macos, linux, windows]
metadata:
  hermes:
    tags: [AgentDoc, Documentation, Writing, Style guide, Lint]
    related_skills: [agentdoc-install, agentdoc-manage, agentdoc-admin, agentdoc-extensions]
---

# Write great docs with AgentDoc

Good documentation answers the reader's question in the place they look for it, in the words they use, and stays true. This skill is how to do that in an AgentDoc site.

**Language:** talk to the user in their language. Write the docs in the site's default locale (see `config get i18n`), never in the chat language by accident.

Every command is `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py <command> --json`, one JSON object out (`ok`, `data`, or `error` with a `hint` - act on it). Use `--site <alias>` for a registered site, `--dir <folder>` for a local project (`--project <folder>` for the `docs` command); inside the project folder neither is needed. With the MCP server, the same operations are tools: `get_site_config`, `list_docs`, `get_doc`, `search_docs`, `create_doc`, `update_doc`, `move_doc`, `lint_docs`, `build_preview`, `publish_site`...

## Running the commands (Hermes)

Every `agentdoc <command>` below runs through this skill's Python wrapper: `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py <command> …`. It adds `--json`, prints the CLI's JSON object (`{"ok": true, "data": …}` or `{"ok": false, "error": {code, message, hint}}`) and exits with the CLI's code. In the reference files, `python3 <skill dir>/scripts/agentdoc.py` means the same command with this skill's directory.

- **Requirements:** Python 3.9+ (stdlib only) and **Node.js 20.6+**: the AgentDoc engine is the `@fleox-agent-doc/agentdoc` npm package, fetched by `npx` on first use and pinned to the version of these skills. Without Node.js the wrapper answers `node-missing` with how to install it. `AGENTDOC_CMD` overrides the engine command (e.g. `node /path/to/agentdoc.mjs` from a clone).
- **From Python:** `sys.path.insert(0, "${HERMES_SKILL_DIR}/scripts")`, then `from agentdoc import run, AgentdocError` — `run("site", "list")` returns `data` and raises `AgentdocError(code, message, hint)` when `ok` is false.
- **Plans:** a command that needs `--yes` and didn't get it writes nothing and answers `needsConfirmation: true` on `data` — test it with `needs_confirmation(data)` from the wrapper. The sentence "re-run with --yes" only exists in the human output, never match on text.
- **Secrets** never go through the chat. The user either types them in their own terminal (`python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py credentials set <account>` asks at a hidden prompt), or puts them in environment variables (e.g. in `~/.hermes/.env`) that you pass by name: `credentials set <account> --from-env VAR` (`--from-env KEY_ID,SECRET` for S3).
- **Helpers** in `${HERMES_SKILL_DIR}/scripts/` (each prints one JSON object; `--help` for options):
  - `translate_batch.py`: Get the next batch of docs to translate, or save one translation.

## The loop

1. **Learn the site** before writing anything:
   ```bash
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py config get styleGuide --json
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py docs list --json
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py sidebars get --resolved --json
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py docs search "the topic" --json
   ```
   Read the style guide notes and forbidden terms. Read 1-2 neighbouring pages (`docs get <ref>`) and match their tone, heading style and front matter. If a page on the topic exists, update it instead of creating a duplicate.
2. **Decide the page type and place** (Diataxis, below) and tell the user the plan: path, title, type, outline. Get agreement for anything bigger than a small edit.
3. **Write** with `docs create` / `docs update` (body in a file: `--body @page.md`).
4. **Lint** and fix every error, then warnings you introduced:
   ```bash
   python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py lint --json
   ```
5. **Preview** when rendering matters (tabs, admonitions, tables): the `build_preview` tool, or `serve` for the user.
6. **Publish only with agreement:** `publish --json` prints the plan (files to upload / delete, lint errors). Show it, and run `publish --yes --json` only after the user says so. Never publish with lint errors unless the user explicitly accepts them (`--allow-lint-errors`).

## Diataxis: one page, one job

| Type | Reader wants to... | Shape | Title pattern |
|---|---|---|---|
| **Tutorial** | learn by doing, first time | a guided lesson with a working result, numbered steps, no choices, no detours | "Build your first ..." / "Get started with ..." |
| **How-to guide** | reach a goal they already have | prerequisites, numbered steps, the result, troubleshooting | "Publish to GitHub Pages", "Migrate from ..." (verb first) |
| **Reference** | look up a fact | complete, dry, consistent tables / signatures, one entry per item, examples | the thing itself: "CLI", "Configuration", "Front matter" |
| **Explanation** | understand why / how it works | prose, context, trade-offs, diagrams, links to how-tos | "How publishing works", "Versions and locales" |

Never mix types on one page: a tutorial that stops to explain every option is lost; a reference that tells a story cannot be scanned. Split, and link the pages to each other. Details and examples: references/diataxis.md.

Typical structure: `docs/intro.md` (what it is, who it is for, where to go next), `getting-started/` (tutorials), `guides/` (how-tos), `concepts/` (explanations), `reference/` (reference, often generated).

## Page anatomy

```markdown
---
title: Publish to GitHub Pages
description: Publish your AgentDoc site to GitHub Pages from the CLI or a GitHub Action.
sidebar_position: 3
---

One or two sentences: what this page achieves and for whom.

## Before you start

- A GitHub repository with Pages enabled.

## Publish

1. Run the plan:

   ```bash
   agentdoc publish
   ```

2. ...

## Troubleshooting

:::tip
...
:::

## Next steps

- [Translate your docs](./translations.md)
```

- **Front matter:** `title` (short, specific, no trailing period), `description` (one sentence: shown in search results and link previews; required when the style guide says `requireDescription`), `sidebar_position` when order matters. Optional: `sidebar_label` (shorter label), `slug` (only to keep an old URL), `tags`, `keywords`, `draft: true` (not published), `unlisted: true`. Unknown keys are kept; do not invent new ones.
- **No H1 in the body**: the title is the H1. Sections start at `##`, subsections `###`; keep headings short and unique on the page (they become anchors).
- **First paragraph** states the outcome. No "In this page we will...".
- **Steps** are numbered, one action each, imperative ("Run", "Open"), with the expected result when it is not obvious.
- **Code blocks** always have a language (`bash`, `json`, `ts`, `yaml`...); add `title="agentdoc.config.json"` for files; highlight lines with `{2,4-5}` or `// highlight-next-line`. Commands are copy-pasteable: no `$ ` prompt, no output mixed in (put output in its own block).
- **Admonitions** are for what the reader must not miss: `:::note`, `:::tip`, `:::info`, `:::warning`, `:::danger`, optionally with a title (`:::warning Data loss`). At most one or two per page.
- **Tabs** for the same step in several variants (OS, package manager, language). Use `groupId` so the choice sticks across the site. Tabs need an `.mdx` page.
- **Links:** between docs, ALWAYS relative `.md` paths (`[Install](../getting-started/install.md)`, `[the flags](./cli.md#options)`): they survive moves and are checked by lint. Link text says where it goes, never "click here". Images: relative path or `/img/...` for `static/img/...`, with alt text.
- **Tables** for options and comparisons; keep cells short.

Full syntax and the supported component list: references/markdown.md.

## Style

- Follow the site's `styleGuide` first (`config get styleGuide`); lint reports `style` violations (forbidden terms, title length, missing description).
- Default when the site has none: second person ("you"), present tense, active voice, short sentences, one idea per paragraph, concrete examples over abstractions, the same term for the same thing everywhere. No "simply", "just", "easy", "obviously". Explain acronyms once.
- Write for scanning: descriptive headings, lists for 3+ items, the important word first.
- More in references/style.md.

## Restructuring safely

- **Move / rename:** `docs move <ref> <new-path>` rewrites every inbound relative link and adds a redirect from the old URL. Run it without `--yes` first and show the plan (`rewritten`, `redirect`).
  ```bash
  python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py docs move guides/old guides/new-name.md --json
  python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py docs move guides/old guides/new-name.md --yes --json
  ```
- **Delete:** check `inboundLinks` (`docs get <ref>`); delete with `--redirect-to <permalink>` to keep the URL alive.
- **Order:** `docs reorder <dir> <paths...>`; folder labels with `categories set <dir> --label ...`.
- Big reorganisations: propose the new tree first, then move page by page and lint at the end.

## Reviewing docs

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py lint --all --json
```

Fix errors first (broken links and anchors, missing images, duplicate routes, unsupported MDX), then warnings. Then read for: wrong page type, missing prerequisites, steps without results, outdated commands, pages nobody links to (`orphan-page`). Checklist: references/review-checklist.md.

## Translations

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py translate --to fr --limit 5 --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py locales save fr --source <source> --title "<translated title>" --body @fr.md --json
```

Loop until `remaining` is 0, then `lint --locale fr`. Keep code, link targets, anchors (`{#id}`), admonition keywords, component names and front matter KEYS unchanged; translate titles, descriptions, sidebar labels, prose and image alt text. `--only-stale` refreshes pages whose source changed. Details: references/translations.md.

## Generated reference docs

Never hand-write what a machine can generate:

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py reference from-openapi openapi.yaml --into reference/api --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py reference from-cli-help "mycli help" --into reference/cli --json
```

Plan first, then `--yes`. Regeneration is idempotent and additive: it updates only generated pages (front matter `agentdoc_generated`), never overwrites hand-written pages and never deletes. Put explanations and how-tos around the generated pages, not inside them. Details: references/reference-docs.md.

## Never

- Publish without showing the plan and getting a yes.
- Edit files of the built site or the generated `agentdoc_generated` pages by hand (regenerate instead).
- Use raw `import` lines or custom JSX components (rendered inertly, reported as `unsupported-mdx`).
- Paste secrets, tokens or internal URLs into docs.
