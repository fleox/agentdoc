---
title: agentdoc install
description: Create (or adopt) a docs site from a JSON plan (see `options`).
sidebar_position: 5
sidebar_label: install
agentdoc_generated: "cli-help: agentdoc"
---

Create (or adopt) a docs site from a JSON plan (see `options`): checks access, opens the project on its location (git repo, bucket, folder), fills it when empty (starter / empty template, or a Docusaurus import), uploads the admin + config.js to &lt;hosting>/admin/, registers the site. An existing Docusaurus repo is adopted in place. --dry-run only checks. Publishing the site is a separate `publish`.

```bash
agentdoc install --plan <file|-> [--dry-run]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--plan` | string | Plan file path, or - for stdin. |
| `--dry-run` |  | Validate the plan and test every access without writing anything. |
