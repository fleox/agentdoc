---
title: Publish to a folder
description: Build the static site into a folder and copy it to any web server or static host.
sidebar_position: 5
---

Every AgentDoc site can be published into a folder, then copied anywhere: Netlify drop, a web server, an intranet share.

```bash
agentdoc publish --out ../site
agentdoc publish --out ../site --yes
```

The first command prints the plan, the second writes the files. Like any publish, the next run writes only changed files and removes files that no longer exist.

To render everything from scratch without change tracking, use `build`:

```bash
agentdoc build --out build --clean
```

Serve the folder with any static server. Routes are folders with an `index.html` (`/guides/install/` → `guides/install/index.html`), which every static host serves.
