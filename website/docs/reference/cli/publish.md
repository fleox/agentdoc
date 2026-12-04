---
title: agentdoc publish
description: Build the site and upload it to the site's hosting (or to a local
  --out folder).
sidebar_position: 26
sidebar_label: publish
agentdoc_generated: "cli-help: agentdoc"
---

Build the site and upload it to the site's hosting (or to a local --out folder): only changed files are uploaded, files of the previous publish that no longer exist are deleted. Without --yes prints the plan (files to upload / delete, lint errors). Refused while lint reports errors unless --allow-lint-errors.

```bash
agentdoc publish [--yes] [--force] [--out <dir>] [--allow-lint-errors]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--out` | string | Publish into this local folder instead of the hosting. |
| `--force` |  | Re-upload every file (ignore the unchanged-file cache). |
| `--allow-lint-errors` |  | Publish even when lint reports errors. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
