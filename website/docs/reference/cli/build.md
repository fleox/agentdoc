---
title: agentdoc build
description: Render the whole static site (HTML per route, search index,
  sitemap, llms.txt, redirects, assets) into a folder of this computer.
sidebar_position: 25
sidebar_label: build
agentdoc_generated: "cli-help: agentdoc"
---

Render the whole static site (HTML per route, search index, sitemap, llms.txt, redirects, assets) into a folder of this computer. Nothing is uploaded.

```bash
agentdoc build [--out <dir>] [--versions a,b] [--locales x,y] [--clean]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--out` | string | Output folder (default: &lt;project>/build, or ./build). |
| `--versions` | string | Only these versions (comma separated). |
| `--locales` | string | Only these locales (comma separated). |
| `--clean` |  | Empty the output folder first. |
