---
title: agentdoc config
description: "The site configuration (agentdoc.config.json): title, url /
  baseUrl, navbar, footer, i18n, blog, theme, llms.txt, style guide."
sidebar_position: 21
sidebar_label: config
agentdoc_generated: "cli-help: agentdoc"
---

The site configuration (agentdoc.config.json): title, url / baseUrl, navbar, footer, i18n, blog, theme, llms.txt, style guide. `set` deep-merges a patch (null resets a key) and is site-wide: plan unless --yes.

```bash
agentdoc config <get|set> [<key.path>] [--patch <json|@file>] [--set key.path=value] [--yes]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`get`](#config-get) | The whole config, or one key (navbar.items, styleGuide…). |  |
| [`set`](#config-set) | Patch the config (plan unless --yes). | yes (plan unless --yes) |

### config get {#config-get}

The whole config, or one key (navbar.items, styleGuide…).

```bash
agentdoc config get [<key.path>]
```

### config set {#config-set}

Patch the config (plan unless --yes).

```bash
agentdoc config set [--patch <json|@file>] [--set navbar.title=Docs] [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--patch` | string | set: partial config as JSON or @file. |
| `--set` | string (repeatable) | set: one key by dot path: --set tagline="Fast docs" --set navbar.title=Docs. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
