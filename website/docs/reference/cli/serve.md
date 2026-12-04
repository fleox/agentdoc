---
title: agentdoc serve
description: Serve the admin on this computer (127.0.0.1) and, for a project
  (the folder you are in, --project or --site), a live preview of the built site
  that rebuilds…
sidebar_position: 10
sidebar_label: serve
agentdoc_generated: "cli-help: agentdoc"
---

Serve the admin on this computer (127.0.0.1) and, for a project (the folder you are in, --project or --site), a live preview of the built site that rebuilds when the content changes. Runs until stopped (Ctrl+C).

```bash
agentdoc serve [--port <n>] [--dir <admin folder>] [--project <dir> | --site <alias>] [--no-admin] [--no-preview] [--no-open]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--port` | string, default `4173` | First port to try for the admin (the next free one is used; the preview takes the following one). |
| `--dir` | string | Serve this folder as the admin instead of the bundled one (e.g. a local-folder hosting's admin/). |
| `--project` | string | Preview this local project folder. |
| `--site` | string | Preview this registered site. |
| `--no-admin` |  | Only the site preview. |
| `--no-preview` |  | Only the admin. |
| `--no-open` |  | Don't open a browser. |
