---
title: Introduction
description: AgentDoc is a Docusaurus-compatible documentation platform that is 100% static and that your AI agent can write, check and publish.
sidebar_position: 0
slug: /intro
---

AgentDoc is **the static documentation platform your AI agent can write and maintain**. It builds Docusaurus-style documentation sites — docs, sidebars, versions, translations, blog, pages, search — without a server and without a Docusaurus build.

## Why AgentDoc

- **Your files, your storage.** A project is a plain Docusaurus folder (`docs/`, `_category_.json`, `sidebars.json`, `versioned_docs/`, `i18n/`, `blog/`, `static/`) plus one `agentdoc.config.json`. It lives in a GitHub or GitLab repository, an S3-compatible bucket or a folder on your computer.
- **No server, no build pipeline.** AgentDoc renders the site itself and uploads only the files that changed to any static host: GitHub Pages, GitLab Pages, Cloudflare Pages, a bucket, a folder.
- **Made for agents.** The same engine runs behind the `agentdoc` CLI (one JSON object per command), an MCP server, Claude Code skills and the browser admin. Agents get guard rails: lint before publish, plans before destructive changes, a style guide they can read.
- **Docusaurus in, Docusaurus out.** Import an existing site without losing anything AgentDoc models; export back to a plain Docusaurus project at any time.

## Where to start

- [Quick start with the CLI](./getting-started/cli.md) — create a project in one command.
- [Use it from Claude Code](./getting-started/claude-code.md) — install the skills and let your agent write.
- [Migrate from Docusaurus](./guides/migrate-from-docusaurus.md) — bring an existing site.
- [How AgentDoc works](./architecture.md) — the engine, the four front doors, publishing.

:::tip
This site is itself an AgentDoc project: its sources are in the `website/` folder of the repository.
:::
