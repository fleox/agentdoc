---
title: Project layout
description: The files of an AgentDoc project — the Docusaurus layout plus agentdoc.config.json — and how they map to pages, versions and locales.
sidebar_position: 1
---

An AgentDoc project is a Docusaurus project folder. The files are the source of truth: you can edit them by hand, review them in pull requests and open them with Docusaurus.

```text
my-docs/
├── agentdoc.config.json          site config + version labels + locales
├── sidebars.json                 sidebars of the current version
├── docs/                         the current docs
│   ├── intro.md
│   └── guides/
│       ├── _category_.json       folder label, position, index page
│       └── 01-install.md
├── versions.json                 released versions, newest first
├── versioned_docs/version-1.0/   docs of version 1.0
├── versioned_sidebars/version-1.0-sidebars.json
├── i18n/fr/docusaurus-plugin-content-docs/current/...   translations
├── blog/                         blog posts + authors.yml
├── src/pages/                    standalone Markdown pages
├── static/                       files copied as is (images, downloads)
└── .agentdoc/                    AgentDoc bookkeeping (redirects, publish state)
```

## agentdoc.config.json

It replaces `docusaurus.config.ts`: the site config (title, url, baseUrl, navbar, footer, i18n, docs options, theme, style guide) as JSON, plus `versions` (labels and banners per version) and `locales` (code, label, direction). Keys AgentDoc does not use are kept under `extra`. See the [configuration reference](../reference/configuration.md).

## Pages and URLs

URLs follow the Docusaurus rules:

- the doc id is the path without extension, with number prefixes (`01-`) removed; front matter `id` replaces the last segment;
- the URL is `baseUrl` + locale (non-default locales) + `docs.routeBasePath` + version (`next/` for unreleased docs when versions exist) + slug;
- `index.md`, `README.md` and a file named like its folder map to the folder URL;
- front matter `slug` overrides the path.

## The `.agentdoc/` folder

- `redirects.json` — redirects, including those added when a page moves;
- `publish-state.json` — hashes of the last published files, so publishing uploads only what changed and never rewrites your content files;
- `translations.json` — the source hash of each translation (stale detection).

Commit it with the rest of the project.
