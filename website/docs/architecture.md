---
title: How AgentDoc works
description: The engine, the four front doors (admin, CLI, MCP, assistant), storage connectors and the publisher — and why there is no server.
sidebar_position: 5
---

AgentDoc is one TypeScript engine with four front doors. Nothing runs on a server of ours: the engine runs in your browser or in Node.js on your machine or CI.

```mermaid
flowchart LR
  Admin[Browser admin] --> Ops
  CLI[agentdoc CLI] --> Ops
  MCP[MCP server] --> Tools[AI tool catalog] --> Ops
  Assistant[In-admin assistant] --> Tools
  Ops[Engine: src/ops] --> Store[DataStore: docs-fs]
  Store --> Conn[Storage connector: git, S3, folder]
  Ops --> Publish[Publisher: src/publish + themes] --> Host[Static host]
```

## The pieces

- **Core** (`src/core/`): the domain model — doc ids, URLs, sidebar resolution, links — as pure functions that reproduce Docusaurus behaviour.
- **DataStore** (`src/data/`): the project as collections (`docs`, `categories`, `sidebars`, `versions`, `locales`, `blog`, `pages`, `assets`, `redirects`, `config`). The `docs-fs` backend maps each document to a file of the Docusaurus layout on a storage connector; one user action is one write — one commit on git.
- **Ops** (`src/ops/`): every business rule — create, move with link rewriting, version, translate, lint, import / export. All front doors call ops, so the admin, the CLI and agents follow the same rules and permissions.
- **Publisher** (`src/publish/`, `src/themes/`): renders routes with React on the server side (`renderToStaticMarkup`), highlights code with shiki, builds the search index, sitemap and `llms.txt`, and uploads changed files.
- **AI tools** (`src/ai/tools.ts`): the tool catalog, declared once, exposed by MCP, the assistant and `agentdoc tools`.

## Storage connectors

The same connectors serve as project locations and as hosting targets: GitHub / GitLab (through their APIs, no git binary), S3-compatible buckets (signed requests), a local folder (File System Access in the browser, `node:fs` in the CLI).

## Security model

- Secrets live in the CLI credentials file (`~/.agentdoc/credentials.json`, mode 0600) or in each browser's storage. They are never written in project files, in `config.js` or in the published site.
- Content is never executed: MDX is limited to a safe component registry; `import` lines and unknown JSX are inert.
- Destructive and site-wide operations show a plan before running.
