---
title: Configuration
description: Every key of agentdoc.config.json, the site configuration that replaces docusaurus.config.ts.
sidebar_position: 3
---

`agentdoc.config.json` holds the site configuration as JSON, plus `versions` (metadata per version) and `locales`. Change it with `agentdoc config set` (a deep merge; `null` resets a key) or by hand.

## Site

| Key | Type | Description |
| --- | --- | --- |
| `title` | string | Site name (navbar, page titles). |
| `tagline` | string | Subtitle. |
| `url` | string | Production origin without trailing slash: `https://docs.acme.com`. |
| `baseUrl` | string | Base path with leading and trailing slash: `/` or `/repo/`. |
| `favicon`, `image` | string | Paths under `static/`: favicon and social card. |
| `trailingSlash` | boolean | Like Docusaurus: `true` adds a slash to URLs, `false` removes it (a category index doc is served at `/guides/` by default) and also emits `page.html`. |
| `noIndex` | boolean | Ask search engines not to index the site. |
| `onBrokenLinks` | `ignore` \| `log` \| `warn` \| `throw` | How the build reacts to broken links. |

## Docs

| Key | Description |
| --- | --- |
| `docs.routeBasePath` | URL segment of the docs: `docs` (default) or `""` for docs at the root. |
| `docs.editUrl` | Prefix of the "Edit this page" links. |
| `docs.showLastUpdateTime`, `docs.showLastUpdateAuthor` | Show when / by whom a page was last updated. |
| `docs.numberPrefixParser` | Strip `01-` prefixes from ids and URLs (default true). |
| `docs.lastVersion` | Version shown by default (default: the newest release). |
| `docs.onlyIncludeVersions` | Build only these versions. |
| `docs.breadcrumbs` | Show breadcrumbs. |

## Navigation and appearance

| Key | Description |
| --- | --- |
| `navbar.title`, `navbar.logo` | Title and logo (`{ "src", "srcDark", "alt", "href" }`). |
| `navbar.items` | Items: `docSidebar`, `doc`, links (`to` / `href`), `docsVersionDropdown`, `localeDropdown`, `search`, `dropdown`, `html`; `position` left or right. |
| `footer` | `{ "style": "light" \| "dark", "links": [columns], "copyright" }`, or `null`. |
| `colorMode` | `{ "defaultMode", "disableSwitch", "respectPrefersColorScheme" }`. |
| `announcementBar` | `{ "id", "content", "backgroundColor", "textColor", "isCloseable" }`, or `null`. |
| `tableOfContents` | `{ "minHeadingLevel", "maxHeadingLevel" }`. |
| `sidebar` | `{ "hideable", "autoCollapseCategories" }`. |
| `theme` | `{ "id": "default" \| "minimal", "options": {} }`. |

## Features

| Key | Description |
| --- | --- |
| `i18n` | `{ "defaultLocale", "locales" }` — manage with `agentdoc locales`. |
| `blog` | `{ "enabled", "routeBasePath", "title", "description", "postsPerPage", "feed" }`, or `null` to disable. |
| `pages` | `{ "enabled" }` — standalone pages. |
| `search` | `{ "enabled", "resultLimit" }` — built-in static search. |
| `llms` | `{ "enabled", "fullText", "rawMarkdown" }` — `llms.txt`, `llms-full.txt`, raw `.md` pages. |
| `styleGuide` | `{ "notes", "forbiddenTerms": [{ "term", "replacement" }], "maxTitleLength", "requireDescription", "staleAfterDays" }` — read by agents, checked by lint. |
| `extra` | Docusaurus config keys kept verbatim (plugins…), restored on export. |

## Versions and locales

```json
{
  "versions": { "1.0": { "label": "1.0 (LTS)", "banner": "unmaintained" } },
  "locales": [{ "code": "en", "label": "English" }, { "code": "fr", "label": "Français", "direction": "ltr" }]
}
```

The version order comes from `versions.json`. Prefer `agentdoc versions` and `agentdoc locales` to edit them.
