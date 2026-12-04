---
title: Quick start with the CLI
description: Create a documentation project, write a page, preview it and publish it with the agentdoc command line.
sidebar_position: 1
---

This tutorial creates a local documentation site, adds a page, previews it and builds the static files. You need Node.js 20 or newer.

## Create a project

```bash
npx -y @fleox-agent-doc/agentdoc@0.1.0 init my-docs --title "Acme Docs"
cd my-docs
```

The folder now holds a small starter site: `agentdoc.config.json`, `sidebars.json` and a few pages under `docs/`. Inside the folder, every `agentdoc` command works on this project.

:::note
The examples below write `agentdoc` for short. Use `npx -y @fleox-agent-doc/agentdoc@0.1.0`, or install it once with `npm install -g @fleox-agent-doc/agentdoc`.
:::

## Look at the pages

```bash
agentdoc docs list
```

Each line shows the doc id, the title and the URL the page gets.

## Add a page

Write the body in a file, without front matter:

```markdown title="install.md"
## Requirements

- Node.js 20 or newer.

## Install

Run the installer.
```

Then create the page:

```bash
agentdoc docs create guides/install.md --title "Install" --set description="Install Acme on your machine." --body @install.md
```

## Check it

```bash
agentdoc lint
```

`lint` reports broken links and anchors, missing images, front matter problems, unsupported MDX and style guide violations. It exits with code 1 when there is an error.

## Preview it

```bash
agentdoc serve
```

The command opens the admin and a live preview of the site. The preview rebuilds every time a file of the project changes. Press `Ctrl+C` to stop.

## Build or publish

```bash
agentdoc build --out build
```

`build` renders every page, the search index, the sitemap, `llms.txt` and the redirects into `build/`. To publish to a folder with change detection, run `agentdoc publish --out ../site` (it shows the plan first; add `--yes` to apply).

## Next steps

- [Publish to GitHub Pages](../guides/publish-github-pages.md)
- [Write with an agent](../guides/write-with-an-agent.md)
- [CLI reference](../reference/cli/index.md)
