---
title: agentdoc init
description: Create a new AgentDoc project in a local folder (Docusaurus layout
  + agentdoc.config.json) — the zero-config start.
sidebar_position: 6
sidebar_label: init
agentdoc_generated: "cli-help: agentdoc"
---

Create a new AgentDoc project in a local folder (Docusaurus layout + agentdoc.config.json) — the zero-config start: then `cd &lt;dir>` and every command works on it (docs, lint, build, serve, publish --out).

```bash
agentdoc init <dir> [--template starter|empty] [--title <t>] [--url <https://…>] [--locale <code>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--template` | string | starter (a small working site, default) or empty. |
| `--title` | string | Site title. |
| `--url` | string | Production URL (https://docs.example.com). |
| `--locale` | string | Default locale (default en). |
