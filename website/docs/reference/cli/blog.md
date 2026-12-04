---
title: agentdoc blog
description: Blog posts (blog/) and authors (blog/authors.yml).
sidebar_position: 18
sidebar_label: blog
agentdoc_generated: "cli-help: agentdoc"
---

Blog posts (blog/) and authors (blog/authors.yml).

```bash
agentdoc blog <list|get|create|update|delete|authors|set-author> [args]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#blog-list) | Posts, newest first. |  |
| [`get`](#blog-get) | One post with its body. |  |
| [`create`](#blog-create) | Create a post. | yes |
| [`update`](#blog-update) | Patch a post. | yes |
| [`delete`](#blog-delete) | Delete a post (plan unless --yes). | yes (plan unless --yes) |
| [`authors`](#blog-authors) | Authors of blog/authors.yml. |  |
| [`set-author`](#blog-set-author) | Create or update an author. | yes |

### blog list {#blog-list}

Posts, newest first.

```bash
agentdoc blog list [--drafts]
```

### blog get {#blog-get}

One post with its body.

```bash
agentdoc blog get <ref>
```

### blog create {#blog-create}

Create a post.

```bash
agentdoc blog create <slug> --title <t> --body <text|@file|-> [--date YYYY-MM-DD] [--authors a,b] [--tags x,y]
```

### blog update {#blog-update}

Patch a post.

```bash
agentdoc blog update <ref> [--body …] [--front-matter <json>] [--set k=v]
```

### blog delete {#blog-delete}

Delete a post (plan unless --yes).

```bash
agentdoc blog delete <ref> [--yes]
```

### blog authors {#blog-authors}

Authors of blog/authors.yml.

```bash
agentdoc blog authors
```

### blog set-author {#blog-set-author}

Create or update an author.

```bash
agentdoc blog set-author <id> --name <n> [--title <t>] [--url <u>] [--image-url <u>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--locale` | string | Locale code (default: the site's default locale). |
| `--drafts` |  | list: include drafts. |
| `--title` | string | create: post title; set-author: author title. |
| `--date` | string | create: YYYY-MM-DD (default today). |
| `--authors` | string | create: author ids, comma separated. |
| `--tags` | string | create: tags, comma separated. |
| `--name` | string | set-author: display name. |
| `--url` | string | set-author: link. |
| `--image-url` | string | set-author: avatar URL. |
| `--front-matter` | string | Front matter as JSON or @file.json (patch on update; null removes a key). |
| `--set` | string (repeatable) | One front matter key: --set title="Install" --set sidebar_position=2 (repeatable). |
| `--body` | string | Markdown body: text, @file.md or - (stdin). Without the front matter block. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
