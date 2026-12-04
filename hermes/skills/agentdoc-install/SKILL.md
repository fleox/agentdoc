---
name: agentdoc-install
description: "Create a new AgentDoc documentation site (Docusaurus-compatible, 100% static, no server) or migrate an existing Docusaurus site to it - ask where the content lives (a GitHub / GitLab repository, an S3-compatible bucket or a folder of this computer) and where the site is published (GitHub / GitLab / Cloudflare Pages, a bucket, a folder), help create tokens and keys without ever asking for secrets in the chat, write the install plan, install, then verify with lint and doctor. Use when the user wants to start a docs site, set up AgentDoc, or move a Docusaurus site to AgentDoc."
version: 0.1.0
author: AgentDoc
license: SEE LICENSE IN LICENSE
platforms: [macos, linux, windows]
metadata:
  hermes:
    tags: [AgentDoc, Documentation, Install, Docusaurus, Hosting]
    related_skills: [agentdoc-manage, agentdoc-write, agentdoc-admin, agentdoc-extensions]
---

# Create or migrate an AgentDoc site

AgentDoc is a Docusaurus-style documentation platform (docs, sidebars, versions, i18n, blog, pages, search) that is 100% static: there is no AgentDoc server and no webpack build. The project files keep the Docusaurus layout (`docs/`, `_category_.json`, `sidebars.json`, `versioned_docs/`, `i18n/`, `blog/`, `static/`) plus one `agentdoc.config.json`; they live wherever the user wants. The `agentdoc` CLI, its MCP server and the browser admin all drive the same engine.

**Language:** talk to the user in their language; keep commands, files and plans in English.

Every command is `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py <command> --json` (Node.js 20+). Each prints ONE JSON object: `{"ok": true, "data": ...}` or `{"ok": false, "error": {"code", "message", "hint"}}`. When `ok` is false, read `error.hint` and act on it. Exit code 2 = a usage error in your command. A command that answers `needsConfirmation: true` wrote nothing: show the plan to the user and re-run it with `--yes` only after they agree.

## Running the commands (Hermes)

Every `agentdoc <command>` below runs through this skill's Python wrapper: `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py <command> …`. It adds `--json`, prints the CLI's JSON object (`{"ok": true, "data": …}` or `{"ok": false, "error": {code, message, hint}}`) and exits with the CLI's code. In the reference files, `python3 <skill dir>/scripts/agentdoc.py` means the same command with this skill's directory.

- **Requirements:** Python 3.9+ (stdlib only) and **Node.js 20.6+**: the AgentDoc engine is the `@fleox-agent-doc/agentdoc` npm package, fetched by `npx` on first use and pinned to the version of these skills. Without Node.js the wrapper answers `node-missing` with how to install it. `AGENTDOC_CMD` overrides the engine command (e.g. `node /path/to/agentdoc.mjs` from a clone).
- **From Python:** `sys.path.insert(0, "${HERMES_SKILL_DIR}/scripts")`, then `from agentdoc import run, AgentdocError` — `run("site", "list")` returns `data` and raises `AgentdocError(code, message, hint)` when `ok` is false.
- **Plans:** a command that needs `--yes` and didn't get it writes nothing and answers `needsConfirmation: true` on `data` — test it with `needs_confirmation(data)` from the wrapper. The sentence "re-run with --yes" only exists in the human output, never match on text.
- **Secrets** never go through the chat. The user either types them in their own terminal (`python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py credentials set <account>` asks at a hidden prompt), or puts them in environment variables (e.g. in `~/.hermes/.env`) that you pass by name: `credentials set <account> --from-env VAR` (`--from-env KEY_ID,SECRET` for S3).

## 1. Start with status

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py status --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py options --json
```

`status` lists the docs sites this computer already manages (maybe the user wants `agentdoc-manage`). `options` lists project locations, hostings, templates, credential types and the install plan format.

## 2. Pick the path

Ask what the user has and wants:

| Situation | Path |
|---|---|
| Just trying, or docs kept in a local git clone | **Local project** (section 3) - zero credentials. |
| An existing Docusaurus site | **Migration** (section 4) - lossless import, or adopt the repository in place. |
| A team site edited from the browser admin, published automatically | **Installed site** (sections 5-7) - git repo or bucket + hosting. |

## 3. Local project (zero config)

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py init my-docs --title "Acme Docs" --url https://docs.acme.com --json
cd my-docs
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py docs list --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py serve --json
```

`init` writes a starter site (`--template empty` for a bare one). Inside the folder every command works without `--site`. `serve` runs the admin and a live preview that rebuilds on every change (it keeps running: start it in the background or let the user run it). `build --out <dir>` renders the static site; `publish --out <dir>` publishes into any folder.

## 4. Migrate a Docusaurus site

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py import docusaurus ./website --into ./website-agentdoc --dry-run --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py import docusaurus ./website --into ./website-agentdoc --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py lint --dir ./website-agentdoc --json
```

- The dry run reports docs, categories, versions, locales, blog posts, pages and assets, plus `unmodeledConfig` (config keys kept verbatim but not used) and `warnings`. Show both to the user.
- `docusaurus.config.ts` and `sidebars.ts` are **executed** in Node (their npm imports replaced by inert stubs) to read the real values: that runs code from the repository on the user's computer. Do it only for the user's own site. For a repository the user did not write (a third-party or downloaded site), add `--no-eval` (static parse, no code runs) - and say so. Plugins and swizzled React components are never run. Pages using custom JSX components are rendered inertly and reported by `lint` as `unsupported-mdx`: list them with the user and rewrite them with the supported components (see references/migrate-docusaurus.md).
- A Docusaurus repository can also be adopted in place by an install plan whose location points at it: the files stay as they are, `agentdoc.config.json` is added.
- Compare the result with `serve` (preview) before switching hosting.

## 5. Ask where the CONTENT lives (installed site)

Recommend in this order:

1. a **GitHub or GitLab repository** - reviewable history, one commit per save, a GitHub Action can lint and publish on push. It can be public (docs are public).
2. an **S3-compatible bucket** (private) - no git account; the admin edits the files in place.
3. a **folder of this computer** - single computer.

## 6. Then ask where the SITE is published

- `github-pages` - committed to a branch / folder served by Pages. When the content lives in the SAME repository, publish to another branch (`gh-pages`) or a dedicated folder: the plan is refused otherwise.
- `gitlab-pages`, `cloudflare-pages` - same idea.
- `s3` - a public bucket with static website hosting behind HTTPS.
- `local-folder` - a folder to copy anywhere.
- no hosting (`"hosting": false`) - publish later.

The browser admin is uploaded to `<site>/admin/` (`"admin": false` to skip). It holds no secret: each browser asks once for its own token or keys.

## 7. Credentials - never in the chat

Secrets are NEVER typed into the conversation and never written in a plan. The user stores each one in their own terminal; in their own terminal they run `python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py credentials set github:acme` (hidden prompt). Alternatives: `--from-gh` (the signed-in GitHub CLI), `--from-env VAR` (`--from-env KEY_ID,SECRET` for S3), `--from-aws-profile <profile>`.

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py credentials types --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py credentials list --json
```

Least-privilege tokens: references/github.md and references/s3.md.

## 8. Plan, dry run, install

Write `plan.json` (no secrets, only account ids) - full format and examples in references/plans.md:

```json
{
  "alias": "acme-docs",
  "name": "Acme Docs",
  "project": { "location": { "type": "github", "settings": { "owner": "acme", "repo": "docs" }, "credential": "github:acme" }, "template": "starter", "title": "Acme Docs" },
  "hosting": { "type": "github-pages", "settings": { "owner": "acme", "repo": "docs", "branch": "gh-pages" }, "credential": "github:acme" }
}
```

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py install --plan plan.json --dry-run --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py install --plan plan.json --json
```

Fix every failed check from its `detail` before installing. An existing project at the location is kept; an empty one gets the template (or `"template": "import"` with `"importFrom": "/abs/path/to/docusaurus-site"`).

## 9. Verify and publish

```bash
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py doctor --site acme-docs --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py lint --site acme-docs --json
python3 ${HERMES_SKILL_DIR}/scripts/agentdoc.py publish --site acme-docs --json
```

`publish` without `--yes` prints the plan (files to upload / delete, lint errors). Show it, and publish with `--yes` once the user agrees. Then tell the user the site URL, the admin URL, and offer:

- the MCP server for their agent (references/mcp.md);
- a GitHub Action that lints and publishes on every push (see the `agentdoc-manage` skill);
- writing the first pages with the `agentdoc-write` skill.

Never write AgentDoc data files by hand when a command exists; never store a secret anywhere but the credentials file.
