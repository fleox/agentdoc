---
title: agentdoc assets
description: "Static files (static/**, images next to docs): list, upload a
  local file, download one, see which docs use it, delete it."
sidebar_position: 20
sidebar_label: assets
agentdoc_generated: "cli-help: agentdoc"
---

Static files (static/**, images next to docs): list, upload a local file, download one, see which docs use it, delete it.

```bash
agentdoc assets <list|upload|download|usage|delete> [args]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#assets-list) | Files with path, MIME type and size. |  |
| [`upload`](#assets-upload) | Upload a file (default path static/img/&lt;name>). | yes |
| [`download`](#assets-download) | Save a file's bytes locally. |  |
| [`usage`](#assets-usage) | Docs that reference the file. |  |
| [`delete`](#assets-delete) | Delete a file (refused while used unless --force; plan unless --yes). | yes (plan unless --yes) |

### assets list {#assets-list}

Files with path, MIME type and size.

```bash
agentdoc assets list [--prefix <p>]
```

### assets upload {#assets-upload}

Upload a file (default path static/img/&lt;name>).

```bash
agentdoc assets upload <local-file> [--path static/img/x.png]
```

### assets download {#assets-download}

Save a file's bytes locally.

```bash
agentdoc assets download <ref> --out <file>
```

### assets usage {#assets-usage}

Docs that reference the file.

```bash
agentdoc assets usage <ref>
```

### assets delete {#assets-delete}

Delete a file (refused while used unless --force; plan unless --yes).

```bash
agentdoc assets delete <ref> [--force] [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--prefix` | string | list: path prefix. |
| `--path` | string | upload: project path of the file. |
| `--out` | string | download: local file to write. |
| `--force` |  | delete: even when docs use it. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
