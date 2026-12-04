---
title: agentdoc sidebars
description: "The sidebars of a version (sidebars.json, Docusaurus shape): read
  them as written or resolved, or replace them."
sidebar_position: 14
sidebar_label: sidebars
agentdoc_generated: "cli-help: agentdoc"
---

The sidebars of a version (sidebars.json, Docusaurus shape): read them as written or resolved, or replace them.

```bash
agentdoc sidebars <get|set> [--version <v>] [--resolved] [--file <json|@file>]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`get`](#sidebars-get) | sidebars.json content, or the resolved tree (labels + hrefs) with --resolved. |  |
| [`set`](#sidebars-set) | Replace the sidebars of a version (plan unless --yes). | yes (plan unless --yes) |

### sidebars get {#sidebars-get}

sidebars.json content, or the resolved tree (labels + hrefs) with --resolved.

```bash
agentdoc sidebars get [--resolved]
```

### sidebars set {#sidebars-set}

Replace the sidebars of a version (plan unless --yes).

```bash
agentdoc sidebars set --file <json|@file> [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--version` | string | Docs version ("current" = the working copy, default). |
| `--locale` | string | Locale code (default: the site's default locale). |
| `--resolved` |  | get: the resolved tree. |
| `--file` | string | set: the sidebars object as JSON or @file. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
