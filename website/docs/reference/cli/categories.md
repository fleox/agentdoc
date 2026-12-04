---
title: agentdoc categories
description: "Docs folders' _category_.json: label, position, collapsed state,
  description and link (generated index or a doc)."
sidebar_position: 13
sidebar_label: categories
agentdoc_generated: "cli-help: agentdoc"
---

Docs folders' _category_.json: label, position, collapsed state, description and link (generated index or a doc).

```bash
agentdoc categories <list|set|delete> [<dir>] [--label <l>] [--position <n>] …
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#categories-list) | Category metadata of every docs folder. |  |
| [`set`](#categories-set) | Create or patch a folder's _category_.json. | yes |
| [`delete`](#categories-delete) | Remove a folder's _category_.json (the docs stay). | yes (plan unless --yes) |

### categories list {#categories-list}

Category metadata of every docs folder.

```bash
agentdoc categories list
```

### categories set {#categories-set}

Create or patch a folder's _category_.json.

```bash
agentdoc categories set <dir> [--label <l>] [--position <n>] [--collapsed true|false] [--description <d>] [--link <json>]
```

### categories delete {#categories-delete}

Remove a folder's _category_.json (the docs stay).

```bash
agentdoc categories delete <dir> [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--version` | string | Docs version ("current" = the working copy, default). |
| `--locale` | string | Locale code (default: the site's default locale). |
| `--label` | string | set: sidebar label. |
| `--position` | string | set: position among siblings. |
| `--collapsed` | string | set: true / false. |
| `--collapsible` | string | set: true / false. |
| `--description` | string | set: description (generated index). |
| `--link` | string | set: category link JSON, e.g. &#123;"type":"generated-index"} or &#123;"type":"doc","id":"guides/index"}; "null" removes it. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
