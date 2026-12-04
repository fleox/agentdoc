---
title: agentdoc tools
description: The AI tool catalog (src/ai/tools.ts) — exactly what the MCP server
  and the in-admin assistant expose.
sidebar_position: 29
sidebar_label: tools
agentdoc_generated: "cli-help: agentdoc"
---

The AI tool catalog (src/ai/tools.ts) — exactly what the MCP server and the in-admin assistant expose: list the tools with their JSON schemas, or call one with a JSON input.

```bash
agentdoc tools <list|call> [<name>] [--input <json|@file>]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#tools-list) | Tools with description, input schema and whether they write. |  |
| [`call`](#tools-call) | Run one tool on the project as the site's CLI user. | yes |

### tools list {#tools-list}

Tools with description, input schema and whether they write.

```bash
agentdoc tools list
```

### tools call {#tools-call}

Run one tool on the project as the site's CLI user.

```bash
agentdoc tools call <name> --input <json|@file>
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--input` | string | call: the tool input as a JSON object or @file. |
