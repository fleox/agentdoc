---
title: agentdoc doctor
description: Health check of a docs site or local project.
sidebar_position: 9
sidebar_label: doctor
agentdoc_generated: "cli-help: agentdoc"
---

Health check of a docs site or local project: config, credentials, project access, the project loads, lint errors, the published site, the hosted admin (version, config.js without secrets). Every problem has a `fix`. Exit 1 when a check fails.

```bash
agentdoc doctor [--site <alias> | --dir <project>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
