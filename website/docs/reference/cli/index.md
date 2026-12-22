---
title: agentdoc CLI
description: Every command of the agentdoc command line (0.1.1).
sidebar_position: 0
agentdoc_generated: "cli-help: agentdoc"
---
Run `agentdoc help <command>` for the same information in a terminal, and add `--json` to any command for one machine-readable JSON object.

## Commands

| Command | Summary |
| --- | --- |
| [`help`](./help.md) | List commands with their subcommands and options (--json gives a machine-readable list). |
| [`version`](./version.md) | Print the AgentDoc version (CLI, minimum skills version, data schema). |
| [`status`](./status.md) | Versions overview — run it first: this tool (= the skills) vs the latest npm release, and every registered docs site's hosted admin vs this release. |
| [`options`](./options.md) | Machine-readable install choices: where a docs project can live (git repo, bucket, folder), where the site is published (Pages, bucket, folder), templates, credential types and the install plan format with an example. Ask the user where the content lives first, then where to publish. |
| [`install`](./install.md) | Create (or adopt) a docs site from a JSON plan (see `options`): checks access, opens the project on its location (git repo, bucket, folder), fills it when empty (starter / empty template, or a Docusaurus import), uploads the admin + config.js to &lt;hosting>/admin/, registers the site. An existing Docusaurus repo is adopted in place. --dry-run only checks. Publishing the site is a separate `publish`. |
| [`init`](./init.md) | Create a new AgentDoc project in a local folder (Docusaurus layout + agentdoc.config.json) — the zero-config start: then `cd &lt;dir>` and every command works on it (docs, lint, build, serve, publish --out). |
| [`credentials`](./credentials.md) | Store, list, copy, verify or remove access keys per account (&lt;type>:&lt;name>; types: s3, github, gitlab, passphrase, anthropic) in ~/.agentdoc/credentials.json (0600). `set` reads the secret from --from-env, --from-gh, --from-aws-profile, --generate (passphrases) or a hidden prompt the USER types in. |
| [`site`](./site.md) | The registry of docs sites this computer drives (~/.agentdoc/sites.json, no secrets): list, show, add an existing site, choose the default, rename, forget (local only — nothing is deleted online), attach credentials. |
| [`doctor`](./doctor.md) | Health check of a docs site or local project: config, credentials, project access, the project loads, lint errors, the published site, the hosted admin (version, config.js without secrets). Every problem has a `fix`. Exit 1 when a check fails. |
| [`serve`](./serve.md) | Serve the admin on this computer (127.0.0.1) and, for a project (the folder you are in, --project or --site), a live preview of the built site that rebuilds when the content changes. Runs until stopped (Ctrl+C). |
| [`deploy-admin`](./deploy-admin.md) | Upload this release's browser admin (+ version.json + config.js, never secrets) to &lt;hosting>/admin/ of a docs site. Prints the plan unless --yes; refuses downgrades and admins that store a newer data format. |
| [`docs`](./docs.md) | Read and write doc pages of the project (Docusaurus docs/ folder): list, read (front matter + body + headings + inbound links), create, update, delete, move with link rewriting + redirect, reorder a folder, full-text search. |
| [`categories`](./categories.md) | Docs folders' _category_.json: label, position, collapsed state, description and link (generated index or a doc). |
| [`sidebars`](./sidebars.md) | The sidebars of a version (sidebars.json, Docusaurus shape): read them as written or resolved, or replace them. |
| [`versions`](./versions.md) | Docs versions (versions.json, versioned_docs/): list them, release one (snapshot of the current docs, like `docusaurus docs:version`), change a label / banner, delete one. |
| [`locales`](./locales.md) | Site locales and translations: list, add / update / remove a locale, translation status of a locale (missing / stale / up to date), save one translated doc. |
| [`translate`](./translate.md) | Translation work list for an agent: the docs of the default locale that are missing (or stale) in &lt;locale>, each with its source title, translatable front matter and Markdown body. Translate each one and save it with `locales save &lt;locale> --source &lt;ref> --body @file --title …`, then run translate again until `remaining` is 0. Writes nothing. |
| [`blog`](./blog.md) | Blog posts (blog/) and authors (blog/authors.yml). |
| [`pages`](./pages.md) | Standalone Markdown pages (src/pages/*.md): home, about, changelog… Not part of any sidebar. |
| [`assets`](./assets.md) | Static files (static/**, images next to docs): list, upload a local file, download one, see which docs use it, delete it. |
| [`config`](./config.md) | The site configuration (agentdoc.config.json): title, url / baseUrl, navbar, footer, i18n, blog, theme, llms.txt, style guide. `set` deep-merges a patch (null resets a key) and is site-wide: plan unless --yes. |
| [`redirects`](./redirects.md) | Redirects (old site path → new path or URL), published as small HTML pages. Moves add them automatically. |
| [`reference`](./reference.md) | Generate reference docs from a machine-readable source — an OpenAPI 3 / Swagger 2 file (JSON or YAML), or a CLI's `help --json` (a file, or a command to run). Idempotent and additive: creates missing pages, updates generated ones that changed, never touches hand-written pages, never deletes. One write. Plan unless --yes. |
| [`lint`](./lint.md) | Check the docs: broken links / anchors, missing images, front matter, duplicate titles / routes, orphan pages, unsupported MDX, stale / missing translations, style guide. Exit 1 when there is an error — run it before every publish. |
| [`build`](./build.md) | Render the whole static site (HTML per route, search index, sitemap, llms.txt, redirects, assets) into a folder of this computer. Nothing is uploaded. |
| [`publish`](./publish.md) | Build the site and upload it to the site's hosting (or to a local --out folder): only changed files are uploaded, files of the previous publish that no longer exist are deleted. Without --yes prints the plan (files to upload / delete, lint errors). Refused while lint reports errors unless --allow-lint-errors. |
| [`import`](./import.md) | Import an existing Docusaurus site (docs, _category_ files, sidebars, versions, i18n, blog, pages, static files, docusaurus.config) into a local AgentDoc project folder or a registered site. Unknown config / front matter keys are kept verbatim; the report lists what is not modeled. docusaurus.config / sidebars are EXECUTED in Node (their imports stubbed) to read the real values — only on a repository you trust; --no-eval reads them with a static parser and runs no code from the repository (use it for anything you did not write). |
| [`export`](./export.md) | Export the project as a plain Docusaurus site (docusaurus.config.ts + sidebars + docs, versions, i18n, blog, pages, static) — the way out, or to build it with real Docusaurus. |
| [`appearance`](./appearance.md) | The look of the published site (config/appearance): get, set accent / neutral / radius / fonts / code theme / custom CSS, apply a preset, set the logo / dark logo / favicon from an image file, reset. The built-in themes (and theme extensions that inherit them) turn it into CSS variables; Google fonts are linked only when chosen. Writes print a plan unless --yes. |
| [`ext`](./ext.md) | Extensions — themes (the published site's templates + CSS), MDX components (rendered at build time) and modules (publish hooks, admin settings page, AI tools), loaded at build time and in the admin, no rebuild of AgentDoc: new theme\|component\|module &lt;id> scaffolds a project (Vite, typings), check &lt;dir\|zip> validates, loads it in a throw-away project and renders the demo site (exit 1 on errors), preview renders the demo site with it to a folder (+ screenshots with a local Chrome), pack builds the ZIP, install adds it to a project (plan first; installing runs code), list, enable / disable (--select a theme), uninstall, export. |
| [`tools`](./tools.md) | The AI tool catalog (src/ai/tools.ts) — exactly what the MCP server and the in-admin assistant expose: list the tools with their JSON schemas, or call one with a JSON input. |
| [`mcp`](./mcp.md) | Run the MCP server on stdio (JSON-RPC 2.0, protocol 2025-06-18 / 2025-03-26 / 2024-11-05): tools = the AI catalog (read-only mode hides the ones that write), resources = agentdoc://config, agentdoc://sidebars, agentdoc://lint, prompts = write_page, review_docs, translate_docs. For Claude Code / Claude Desktop / Cursor. |

## Global options

| Option | Value | Description |
| --- | --- | --- |
| `--json` |  | Print one JSON object on stdout: &#123; ok, data } or &#123; ok: false, error: &#123; code, message, hint } }. |
| `--help` |  | Show the command's usage and options instead of running it. |
