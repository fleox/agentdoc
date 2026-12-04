---
title: agentdoc versions
description: Docs versions (versions.json, versioned_docs/).
sidebar_position: 15
sidebar_label: versions
agentdoc_generated: "cli-help: agentdoc"
---

Docs versions (versions.json, versioned_docs/): list them, release one (snapshot of the current docs, like `docusaurus docs:version`), change a label / banner, delete one.

```bash
agentdoc versions <list|create|update|delete> [<name>] [--label <l>] [--banner <b>] [--yes]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#versions-list) | Versions, current first, with label, path and banner. |  |
| [`create`](#versions-create) | Snapshot the current docs + sidebars as a released version (plan unless --yes). | yes (plan unless --yes) |
| [`update`](#versions-update) | Change a version's label, banner or URL path. | yes |
| [`delete`](#versions-delete) | Delete a released version and its docs (plan unless --yes). | yes (plan unless --yes) |

### versions list {#versions-list}

Versions, current first, with label, path and banner.

```bash
agentdoc versions list
```

### versions create {#versions-create}

Snapshot the current docs + sidebars as a released version (plan unless --yes).

```bash
agentdoc versions create <name> [--label <l>] [--yes]
```

### versions update {#versions-update}

Change a version's label, banner or URL path.

```bash
agentdoc versions update <name> [--label <l>] [--banner none|unreleased|unmaintained] [--path <p>]
```

### versions delete {#versions-delete}

Delete a released version and its docs (plan unless --yes).

```bash
agentdoc versions delete <name> [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--label` | string | Display label. |
| `--banner` | string | update: none \| unreleased \| unmaintained. |
| `--path` | string | update: URL segment. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
