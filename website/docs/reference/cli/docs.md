---
title: agentdoc docs
description: Read and write doc pages of the project (Docusaurus docs/ folder).
sidebar_position: 12
sidebar_label: docs
agentdoc_generated: "cli-help: agentdoc"
---
Read and write doc pages of the project (Docusaurus docs/ folder): list, read (front matter + body + headings + inbound links), create, update, delete, move with link rewriting + redirect, reorder a folder, full-text search.

```bash
agentdoc docs <list|get|create|update|delete|move|reorder|search> [args] [--version <v>] [--locale <l>]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#docs-list) | Docs of one version × locale with ref, title, permalink, file and position. |  |
| [`get`](#docs-get) | One doc: front matter, body, permalink, headings, sidebar, inbound links. &lt;ref> = doc id, path, permalink or store id. |  |
| [`search`](#docs-search) | Full-text search with excerpts. |  |
| [`create`](#docs-create) | Create a doc (path relative to the docs folder). | yes |
| [`update`](#docs-update) | Patch the front matter and / or replace the body. | yes |
| [`delete`](#docs-delete) | Delete a doc (plan with its inbound links unless --yes). | yes (plan unless --yes) |
| [`move`](#docs-move) | Move / rename a doc, rewrite inbound links, add a redirect (plan unless --yes). | yes (plan unless --yes) |
| [`reorder`](#docs-reorder) | Order a folder's docs (sidebar_position 1..n). | yes |

### docs list {#docs-list}

Docs of one version × locale with ref, title, permalink, file and position.

```bash
agentdoc docs list [--dir <folder>] [--query <text>] [--no-drafts]
```

### docs get {#docs-get}

One doc: front matter, body, permalink, headings, sidebar, inbound links. &lt;ref> = doc id, path, permalink or store id.

```bash
agentdoc docs get <ref> [--body-only]
```

### docs search {#docs-search}

Full-text search with excerpts.

```bash
agentdoc docs search <query> [--limit <n>]
```

### docs create {#docs-create}

Create a doc (path relative to the docs folder).

```bash
agentdoc docs create <path> [--title <t>] [--body <text|@file|->] [--front-matter <json>] [--set k=v] [--format md|mdx]
```

### docs update {#docs-update}

Patch the front matter and / or replace the body.

```bash
agentdoc docs update <ref> [--body <text|@file|->] [--front-matter <json>] [--set k=v] [--replace-front-matter]
```

### docs delete {#docs-delete}

Delete a doc (plan with its inbound links unless --yes).

```bash
agentdoc docs delete <ref> [--redirect-to <path>] [--yes]
```

### docs move {#docs-move}

Move / rename a doc, rewrite inbound links, add a redirect (plan unless --yes).

```bash
agentdoc docs move <ref> <new-path> [--no-rewrite-links] [--no-redirect] [--yes]
```

### docs reorder {#docs-reorder}

Order a folder's docs (sidebar_position 1..n).

```bash
agentdoc docs reorder <dir> <path> <path>…
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--version` | string | Docs version ("current" = the working copy, default). |
| `--locale` | string | Locale code (default: the site's default locale). |
| `--dir` | string | list: only docs under this folder (relative to the docs folder). A project folder (agentdoc.config.json) is taken as --project. |
| `--project` | string | Work on the local AgentDoc project in this folder (what --dir means for the other commands). |
| `--query` | string | list: substring of title / id / path. |
| `--no-drafts` |  | list: hide draft docs. |
| `--limit` | string | search: maximum hits. |
| `--body-only` |  | get: print only the Markdown body. |
| `--title` | string | create: page title. |
| `--format` | string | create: md (default) or mdx. |
| `--front-matter` | string | Front matter as JSON or @file.json (patch on update; null removes a key). |
| `--set` | string (repeatable) | One front matter key: --set title="Install" --set sidebar_position=2 (repeatable). |
| `--body` | string | Markdown body: text, @file.md or - (stdin). Without the front matter block. |
| `--replace-front-matter` |  | update: replace the whole front matter. |
| `--redirect-to` | string | delete: redirect the old URL here. |
| `--no-rewrite-links` |  | move: don't rewrite links in other docs. |
| `--no-redirect` |  | move: don't add a redirect from the old URL. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
