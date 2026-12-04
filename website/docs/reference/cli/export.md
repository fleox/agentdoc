---
title: agentdoc export
description: Export the project as a plain Docusaurus site (docusaurus.config.ts
  + sidebars + docs, versions, i18n, blog, pages, static).
sidebar_position: 28
sidebar_label: export
agentdoc_generated: "cli-help: agentdoc"
---

Export the project as a plain Docusaurus site (docusaurus.config.ts + sidebars + docs, versions, i18n, blog, pages, static) — the way out, or to build it with real Docusaurus.

```bash
agentdoc export docusaurus <out-dir> [--overwrite]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`docusaurus`](#export-docusaurus) | Write a Docusaurus project to a folder. |  |

### export docusaurus {#export-docusaurus}

Write a Docusaurus project to a folder.

```bash
agentdoc export docusaurus <out-dir>
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--overwrite` |  | Write into a non-empty folder. |
