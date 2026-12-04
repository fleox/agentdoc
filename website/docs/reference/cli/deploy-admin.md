---
title: agentdoc deploy-admin
description: Upload this release's browser admin (+ version.json + config.js,
  never secrets) to &lt;hosting>/admin/ of a docs site.
sidebar_position: 11
sidebar_label: deploy-admin
agentdoc_generated: "cli-help: agentdoc"
---

Upload this release's browser admin (+ version.json + config.js, never secrets) to &lt;hosting>/admin/ of a docs site. Prints the plan unless --yes; refuses downgrades and admins that store a newer data format.

```bash
agentdoc deploy-admin [--site <alias> | --all] [--yes] [--allow-downgrade]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Site alias. |
| `--all` |  | Every registered site with a hosting. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
| `--allow-downgrade` |  | Allow installing an older admin than the hosted one. |
