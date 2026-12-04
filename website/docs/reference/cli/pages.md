---
title: agentdoc pages
description: "Standalone Markdown pages (src/pages/*.md): home, about,
  changelog… Not part of any sidebar."
sidebar_position: 19
sidebar_label: pages
agentdoc_generated: "cli-help: agentdoc"
---

Standalone Markdown pages (src/pages/*.md): home, about, changelog… Not part of any sidebar.

```bash
agentdoc pages <list|get|create|update|delete> [args]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#pages-list) | Pages with id, path and title. |  |
| [`get`](#pages-get) | One page with its body. |  |
| [`create`](#pages-create) | Create a page (path relative to src/pages/). | yes |
| [`update`](#pages-update) | Patch a page. | yes |
| [`delete`](#pages-delete) | Delete a page (plan unless --yes). | yes (plan unless --yes) |

### pages list {#pages-list}

Pages with id, path and title.

```bash
agentdoc pages list
```

### pages get {#pages-get}

One page with its body.

```bash
agentdoc pages get <ref>
```

### pages create {#pages-create}

Create a page (path relative to src/pages/).

```bash
agentdoc pages create <path> --body <text|@file|-> [--title <t>]
```

### pages update {#pages-update}

Patch a page.

```bash
agentdoc pages update <ref> [--body …] [--front-matter <json>] [--set k=v]
```

### pages delete {#pages-delete}

Delete a page (plan unless --yes).

```bash
agentdoc pages delete <ref> [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--locale` | string | Locale code (default: the site's default locale). |
| `--title` | string | create: page title. |
| `--front-matter` | string | Front matter as JSON or @file.json (patch on update; null removes a key). |
| `--set` | string (repeatable) | One front matter key: --set title="Install" --set sidebar_position=2 (repeatable). |
| `--body` | string | Markdown body: text, @file.md or - (stdin). Without the front matter block. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
