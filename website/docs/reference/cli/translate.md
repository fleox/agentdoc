---
title: agentdoc translate
description: "Translation work list for an agent: the docs of the default locale
  that are missing (or stale) in &lt;locale>, each with its source title,
  translatable front…"
sidebar_position: 17
sidebar_label: translate
agentdoc_generated: "cli-help: agentdoc"
---

Translation work list for an agent: the docs of the default locale that are missing (or stale) in &lt;locale>, each with its source title, translatable front matter and Markdown body. Translate each one and save it with `locales save &lt;locale> --source &lt;ref> --body @file --title …`, then run translate again until `remaining` is 0. Writes nothing.

```bash
agentdoc translate --to <locale> [--only-stale] [--limit <n>] [--version <v>] [--doc <ref>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--version` | string | Docs version ("current" = the working copy, default). |
| `--to` | string | Target locale code. |
| `--only-stale` |  | Only translations whose source changed since they were made. |
| `--limit` | string | Docs per batch (default 10): keep the batch small enough to translate in one go. |
| `--doc` | string | Only this source doc. |
