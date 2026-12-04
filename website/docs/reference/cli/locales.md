---
title: agentdoc locales
description: "Site locales and translations: list, add / update / remove a
  locale, translation status of a locale (missing / stale / up to date), save
  one translated doc."
sidebar_position: 16
sidebar_label: locales
agentdoc_generated: "cli-help: agentdoc"
---

Site locales and translations: list, add / update / remove a locale, translation status of a locale (missing / stale / up to date), save one translated doc.

```bash
agentdoc locales <list|add|update|remove|status|save> [<code>] …
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#locales-list) | Locales (the default one is the translation source). |  |
| [`add`](#locales-add) | Add a locale. | yes |
| [`update`](#locales-update) | Change a locale's label or direction. | yes |
| [`remove`](#locales-remove) | Remove a locale (plan unless --yes). | yes (plan unless --yes) |
| [`status`](#locales-status) | Translation status of every doc for a locale. |  |
| [`save`](#locales-save) | Save the translation of one source doc (records the source hash for staleness). | yes |

### locales list {#locales-list}

Locales (the default one is the translation source).

```bash
agentdoc locales list
```

### locales add {#locales-add}

Add a locale.

```bash
agentdoc locales add <code> --label <l> [--direction ltr|rtl]
```

### locales update {#locales-update}

Change a locale's label or direction.

```bash
agentdoc locales update <code> [--label <l>] [--direction ltr|rtl]
```

### locales remove {#locales-remove}

Remove a locale (plan unless --yes).

```bash
agentdoc locales remove <code> [--delete-translations] [--yes]
```

### locales status {#locales-status}

Translation status of every doc for a locale.

```bash
agentdoc locales status <code> [--pending]
```

### locales save {#locales-save}

Save the translation of one source doc (records the source hash for staleness).

```bash
agentdoc locales save <code> --source <ref> --body <text|@file|-> [--title <t>] [--front-matter <json>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--version` | string | Docs version ("current" = the working copy, default). |
| `--label` | string | add / update: display label (e.g. Français). |
| `--direction` | string | add / update: ltr \| rtl. |
| `--delete-translations` |  | remove: delete the translated files too. |
| `--pending` |  | status: only missing and stale docs. |
| `--source` | string | save: the source doc (doc id, path or store id). |
| `--title` | string | save: translated title. |
| `--front-matter` | string | Front matter as JSON or @file.json (patch on update; null removes a key). |
| `--set` | string (repeatable) | One front matter key: --set title="Install" --set sidebar_position=2 (repeatable). |
| `--body` | string | Markdown body: text, @file.md or - (stdin). Without the front matter block. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
