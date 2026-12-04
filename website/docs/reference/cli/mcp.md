---
title: agentdoc mcp
description: Run the MCP server on stdio (JSON-RPC 2.0, protocol 2025-06-18 /
  2025-03-26 / 2024-11-05).
sidebar_position: 30
sidebar_label: mcp
agentdoc_generated: "cli-help: agentdoc"
---

Run the MCP server on stdio (JSON-RPC 2.0, protocol 2025-06-18 / 2025-03-26 / 2024-11-05): tools = the AI catalog (read-only mode hides the ones that write), resources = agentdoc://config, agentdoc://sidebars, agentdoc://lint, prompts = write_page, review_docs, translate_docs. For Claude Code / Claude Desktop / Cursor.

```bash
agentdoc mcp [--site <alias> | --dir <project>] [--read-only] [--as <user>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--read-only` |  | Expose only the tools that don't write. |
