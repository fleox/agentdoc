---
title: agentdoc lint
description: "Check the docs: broken links / anchors, missing images, front
  matter, duplicate titles / routes, orphan pages, unsupported MDX, stale /
  missing translations,…"
sidebar_position: 24
sidebar_label: lint
agentdoc_generated: "cli-help: agentdoc"
---

Check the docs: broken links / anchors, missing images, front matter, duplicate titles / routes, orphan pages, unsupported MDX, stale / missing translations, style guide. Exit 1 when there is an error — run it before every publish.

```bash
agentdoc lint [--all] [--min-severity error|warning|info] [--rule <r>]… [--version <v>] [--locale <l>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--version` | string | Docs version ("current" = the working copy, default). |
| `--locale` | string | Locale code (default: the site's default locale). |
| `--all` |  | Every version and locale. |
| `--min-severity` | string | error \| warning \| info (default info). |
| `--rule` | string (repeatable) | Only this rule (repeatable). |
