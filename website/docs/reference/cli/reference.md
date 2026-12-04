---
title: agentdoc reference
description: Generate reference docs from a machine-readable source — an OpenAPI
  3 / Swagger 2 file (JSON or YAML), or a CLI's `help --json` (a file, or a
  command to run).
sidebar_position: 23
sidebar_label: reference
agentdoc_generated: "cli-help: agentdoc"
---

Generate reference docs from a machine-readable source — an OpenAPI 3 / Swagger 2 file (JSON or YAML), or a CLI's `help --json` (a file, or a command to run). Idempotent and additive: creates missing pages, updates generated ones that changed, never touches hand-written pages, never deletes. One write. Plan unless --yes.

```bash
agentdoc reference <from-openapi|from-cli-help> <source> --into <docs-folder> [--label <l>] [--position <n>] [--yes]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`from-openapi`](#reference-from-openapi) | Overview + one page per tag + schemas. | yes (plan unless --yes) |
| [`from-cli-help`](#reference-from-cli-help) | Index + one page per command. | yes (plan unless --yes) |

### reference from-openapi {#reference-from-openapi}

Overview + one page per tag + schemas.

```bash
agentdoc reference from-openapi <openapi.json|yaml> --into reference/api [--yes]
```

### reference from-cli-help {#reference-from-cli-help}

Index + one page per command.

```bash
agentdoc reference from-cli-help <help.json|"<cli> help"> --into reference/cli [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--version` | string | Docs version ("current" = the working copy, default). |
| `--locale` | string | Locale code (default: the site's default locale). |
| `--into` | string | Docs folder to generate into (relative to the docs folder). |
| `--label` | string | Sidebar label of the folder. |
| `--position` | string | Sidebar position of the folder. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
