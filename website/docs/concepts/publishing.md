---
title: How publishing works
description: What agentdoc build produces, how publish uploads only changed files, and why it never needs a server.
sidebar_position: 4
---

Publishing has two steps: **build** renders the site to files, **upload** sends the files that changed to the hosting.

## Build

For every version × locale, AgentDoc resolves the project (doc ids, URLs, sidebars, previous / next links), renders each route with the active theme and produces:

- one `index.html` per route, and `404.html`;
- the theme's CSS and a small script (color mode, sidebar, tabs, copy buttons, search) — no framework runs in the reader's browser;
- `search-index-<locale>.json` for the built-in search;
- `sitemap.xml`, `robots.txt`;
- `llms.txt`, `llms-full.txt` and a raw `.md` file next to each page, for AI readers;
- redirect pages, blog feeds, and the files of `static/`.

The same code runs in Node (CLI) and in the browser (admin).

## Upload

AgentDoc keeps the hash of every file it published in `.agentdoc/publish-state.json`. On the next publish it uploads only new or changed files and deletes files it published before that no longer exist. Files it never published (for example the admin in `admin/`) are never touched. On git hosts the upload is a single commit.

Without `--yes`, `agentdoc publish` only prints this plan. It also refuses to publish while `lint` reports errors, unless you pass `--allow-lint-errors`.

## Where it runs

Anywhere Node.js 20 runs: your computer, a CI job ([GitHub Actions guide](../guides/ci.md)), or the browser admin. There is no AgentDoc service in between.
