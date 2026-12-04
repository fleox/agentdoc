# Site config keys (`agentdoc.config.json`)

| Key | Meaning |
|---|---|
| `title`, `tagline`, `favicon`, `image` | Site name, subtitle, favicon and social card (paths under `static/`). |
| `url`, `baseUrl` | Production origin (no trailing slash) and base path (`/` or `/repo/`). |
| `trailingSlash` | `true` / `false` / unset, like Docusaurus. |
| `i18n.defaultLocale`, `i18n.locales` | Locales (prefer `locales add` / `locales remove`). |
| `docs.routeBasePath` | `docs` (default) or `""` to serve docs at the root. |
| `docs.editUrl` | Prefix of "Edit this page" links (`https://github.com/acme/docs/edit/main/`). |
| `docs.showLastUpdateTime`, `docs.showLastUpdateAuthor` | Show the last update under each page. |
| `docs.lastVersion`, `docs.onlyIncludeVersions` | Which version readers see by default / which versions are built. |
| `navbar.title`, `navbar.logo`, `navbar.items` | Items: `{ "type": "docSidebar", "sidebarId": "docs", "label": "Docs" }`, `{ "to": "/blog", "label": "Blog" }`, `{ "href": "https://github.com/acme", "label": "GitHub", "position": "right" }`, `{ "type": "docsVersionDropdown" }`, `{ "type": "localeDropdown" }`, `{ "type": "search" }`. |
| `footer.style`, `footer.links`, `footer.copyright` | Footer columns: `[{ "title": "Docs", "items": [{ "label": "Intro", "to": "/docs/intro" }] }]`. |
| `colorMode` | `{ "defaultMode": "light", "respectPrefersColorScheme": true }`. |
| `announcementBar` | `{ "id": "v2", "content": "Version 2 is out!", "isCloseable": true }` (`null` removes it). |
| `blog` | `{ "enabled": true, "routeBasePath": "blog", "postsPerPage": 10, "feed": true }`, or `null` to disable. |
| `search` | `{ "enabled": true }` - built-in static search. |
| `llms` | `{ "enabled": true, "fullText": true, "rawMarkdown": true }` - `llms.txt`, `llms-full.txt` and a `.md` copy of every page for AI readers. |
| `theme` | `{ "id": "default" }` or `{ "id": "minimal" }`. |
| `styleGuide` | Writing rules shown to agents and checked by lint: `notes`, `forbiddenTerms: [{ "term", "replacement" }]`, `maxTitleLength`, `requireDescription`, `staleAfterDays`. |
| `extra` | Docusaurus keys AgentDoc keeps but does not use (plugins...). Leave them alone. |
