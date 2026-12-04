---
title: agentdoc redirects
description: Redirects (old site path → new path or URL), published as small HTML pages.
sidebar_position: 22
sidebar_label: redirects
agentdoc_generated: "cli-help: agentdoc"
---

Redirects (old site path → new path or URL), published as small HTML pages. Moves add them automatically.

```bash
agentdoc redirects <list|add|remove> [<from>] [<to>]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#redirects-list) | Every redirect. |  |
| [`add`](#redirects-add) | Add a redirect. | yes |
| [`remove`](#redirects-remove) | Remove a redirect. | yes |

### redirects list {#redirects-list}

Every redirect.

```bash
agentdoc redirects list
```

### redirects add {#redirects-add}

Add a redirect.

```bash
agentdoc redirects add <from> <to> [--reason <r>]
```

### redirects remove {#redirects-remove}

Remove a redirect.

```bash
agentdoc redirects remove <from>
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--reason` | string | add: why (shown in the admin). |
