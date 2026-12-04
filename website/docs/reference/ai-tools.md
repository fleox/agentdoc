---
title: AI tools and MCP
description: Every tool of the AgentDoc AI catalog, exposed by the MCP server,
  the admin assistant and agentdoc tools.
sidebar_position: 2
---

The AI tool catalog is declared once in `src/ai/tools.ts`. The MCP server, the in-admin assistant and `agentdoc tools list|call` expose exactly this list. Every tool calls the same engine as the CLI, so permissions and validation are identical.

## Using the tools

- **MCP:** `agentdoc mcp --site <alias>` or `agentdoc mcp --dir <project>` (stdio, protocol 2025-06-18; `--read-only` hides the tools that write).
- **CLI:** `agentdoc tools list --json`, `agentdoc tools call get_doc --input '{"ref":"intro"}' --json`.

Tool errors are returned as results with `isError: true` and an `error` object (`code`, `message`, `hint`), so the model can correct itself.

## MCP resources and prompts

| Resource | Content |
| --- | --- |
| `agentdoc://config` | Site config (with the style guide), versions and locales. |
| `agentdoc://sidebars` | Sidebars of the current version, as written and resolved. |
| `agentdoc://lint` | The current lint report of every version and locale. |

Prompts: `write_page` (topic, type, audience), `review_docs` (scope), `translate_docs` (locale, onlyStale).

## Tools

### get_site_config

Read the site configuration: title, url / baseUrl, docs routeBasePath, i18n, navbar, footer, blog, theme, llms.txt, and the STYLE GUIDE (styleGuide: tone notes, forbidden terms, title length, required description). Call it before writing so new pages follow the site's conventions.

No input.

### update_site_config

**Writes.** Patch the site configuration (deep merge; a key set to null resets it to the default). E.g. `{ "tagline": "…" }`, `{ "navbar": { "items": [...] } }`, `{ "styleGuide": { "forbiddenTerms": [{ "term": "simply" }] } }`. Changes every page on the next publish: confirm with the user first.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `patch` | object | yes | Partial SiteConfig. |

### get_stats

Counts of the project: docs, words, versions, locales, blog posts, pages, assets, and when the site was last published.

No input.

### list_docs

List the docs of one version × locale (default: current version, default locale) with ref (doc id), title, permalink, file path, sidebar position, draft flag and word count. Filter by folder (dir) or a substring (query). Use it to understand the structure before adding or moving pages.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `dir` | string |  | Only docs under this folder, relative to the docs folder ("guides"). |
| `query` | string |  | Substring matched on title, id and path. |
| `includeDrafts` | boolean |  | Include draft docs (default true). |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |
| `limit` | integer |  | Maximum docs returned (default 200). |

### get_doc

Read one doc: front matter, Markdown body, permalink, headings (with anchor ids for #links), sidebar, breadcrumbs, prev / next and the inbound links (docs that link to it). Read a doc before updating it.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `ref` | string | yes | The doc: its doc id ("guides/install"), project path ("docs/guides/01-install.md"), permalink ("/docs/guides/install") or store id — all returned by list_docs / search_docs. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### search_docs

Full-text search over the docs (title, headings, body) of one version × locale. Returns ranked hits with an excerpt. Search before creating a page to avoid duplicates.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `query` | string | yes | Words to search for. |
| `limit` | integer |  | Maximum hits (default 20). |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### create_doc

**Writes.** Create a doc page. path is relative to the docs folder ("guides/install.md"; ".md" added when missing; number prefixes like "01-" order files). Give a title (written to front matter), a one-sentence description and the Markdown body. Fails with "conflict" when the file exists — then use update_doc.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `path` | string | yes | Path relative to the docs folder, e.g. "guides/install.md". |
| `title` | string |  | Page title (front matter title, also the H1). |
| `frontMatter` | object |  | Docusaurus front matter keys: title, description, sidebar_label, sidebar_position, slug, tags, keywords, draft, unlisted, hide_table_of_contents, pagination_prev / pagination_next… Unknown keys are kept verbatim. |
| `body` | string |  | Markdown body WITHOUT the front matter block. Start sections at ## (the title is the H1). Admonitions: :::note\|tip\|info\|warning\|danger [Title] … :::. Code fences with a language and optional title="file.ts". Link other docs by relative .md path (../guides/install.md). Allowed components: `<Tabs>`/`<TabItem>`, `<details>`, `<DocCardList />`, `mermaid` code fences. No import lines or other JSX. |
| `format` | "md" \| "mdx" |  | File format (default md; mdx only when using components such as Tabs). |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### update_doc

**Writes.** Update a doc: patch its front matter (a key set to null removes it; replaceFrontMatter: true replaces the whole block) and / or replace its body. Read it with get_doc first and send the COMPLETE new body — there is no partial body edit.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `ref` | string | yes | The doc: its doc id ("guides/install"), project path ("docs/guides/01-install.md"), permalink ("/docs/guides/install") or store id — all returned by list_docs / search_docs. |
| `frontMatter` | object |  | Docusaurus front matter keys: title, description, sidebar_label, sidebar_position, slug, tags, keywords, draft, unlisted, hide_table_of_contents, pagination_prev / pagination_next… Unknown keys are kept verbatim. |
| `body` | string |  | Markdown body WITHOUT the front matter block. Start sections at ## (the title is the H1). Admonitions: :::note\|tip\|info\|warning\|danger [Title] … :::. Code fences with a language and optional title="file.ts". Link other docs by relative .md path (../guides/install.md). Allowed components: `<Tabs>`/`<TabItem>`, `<details>`, `<DocCardList />`, `mermaid` code fences. No import lines or other JSX. |
| `replaceFrontMatter` | boolean |  | Replace the front matter instead of patching it. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### move_doc

**Writes.** Move / rename a doc to a new path (relative to the docs folder). By default rewrites every inbound relative link, adds a redirect from the old URL and moves its translations. Site-wide change: show the user the plan first.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `ref` | string | yes | The doc: its doc id ("guides/install"), project path ("docs/guides/01-install.md"), permalink ("/docs/guides/install") or store id — all returned by list_docs / search_docs. |
| `newPath` | string | yes | New path relative to the docs folder, e.g. "reference/cli.md". |
| `rewriteLinks` | boolean |  | Rewrite links in other docs (default true). |
| `redirect` | boolean |  | Add a redirect from the old URL (default true). |
| `withTranslations` | boolean |  | Move the translations too (default true). |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### delete_doc

**Writes.** Delete a doc file. Check its inboundLinks with get_doc first (they will break) and pass redirectTo (a site path or another doc's permalink) to keep the old URL working. Destructive: confirm with the user.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `ref` | string | yes | The doc: its doc id ("guides/install"), project path ("docs/guides/01-install.md"), permalink ("/docs/guides/install") or store id — all returned by list_docs / search_docs. |
| `redirectTo` | string |  | Redirect the old URL to this site path. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### reorder_docs

**Writes.** Set the order of the docs of one folder in the autogenerated sidebar: writes sidebar_position 1..n in the given order (only the docs whose position changes are rewritten).

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `dir` | string |  | Folder relative to the docs folder ("" = the root). |
| `orderedPaths` | string[] | yes | Doc paths (relative to the docs folder) in the wanted order. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### list_categories

List the docs folders' category metadata (_category_.json): label, position, collapsed, link (doc or generated index), description.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### set_category

**Writes.** Create or update a folder's _category_.json (label, position, collapsed, collapsible, description, link). link: `{ "type": "generated-index", "title"?, "description"? }` gives the category its own index page; `{ "type": "doc", "id": "<doc id>" }` makes a doc its landing page.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `dir` | string | yes | Folder relative to the docs folder ("guides"). |
| `label` | string |  |  |
| `position` | number |  |  |
| `collapsed` | boolean |  |  |
| `collapsible` | boolean |  |  |
| `description` | string |  |  |
| `link` | object \| null |  | Category link, or null to remove it. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### get_sidebars

Read the sidebars of a version as written in sidebars.json (Docusaurus shape: autogenerated / doc / category / link items). resolved: true returns them expanded (labels and hrefs, what readers see).

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |
| `resolved` | boolean |  | Return the resolved tree instead of the file content. |

### set_sidebars

**Writes.** Replace the sidebars of a version (sidebars.json). Docusaurus shape: `{ "<sidebarId>": [ { "type": "autogenerated", "dirName": "." } | "doc-id" | { "type": "category", "label": "…", "items": [...] } | { "type": "link", "label": "…", "href": "…" } ] }`. Prefer autogenerated sidebars + _category_.json; read get_sidebars first.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `sidebars` | object | yes | Sidebar id → items. |

### list_versions

List the docs versions ("current" = the working copy in docs/, then released versions newest first) with label, URL path and banner.

No input.

### create_version

**Writes.** Release a version: snapshot the current docs and sidebars as version `<name>` (versioned_docs/version-`<name>`, versions.json), like `docusaurus docs:version`. The new version becomes the default one readers see. Site-wide: confirm with the user first.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | yes | Version name, e.g. "2.0". |
| `label` | string |  | Display label. |

### list_locales

List the site's locales (code, label, direction). The first / default locale is the source of every translation.

No input.

### translation_status

Translation coverage of a locale: for each source doc, "missing" (no translation), "stale" (the source changed since it was translated) or "upToDate". Work through missing and stale docs with get_doc (source) + save_translation.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `locale` | string | yes | Target locale code. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `onlyPending` | boolean |  | Only missing and stale docs. |

### save_translation

**Writes.** Save the translation of a source doc into a locale (creates or replaces i18n/`<locale>`/…/`<path>`, records the source hash so staleness is tracked). Translate the title and description too; keep code blocks, link targets, anchors and front matter keys unchanged.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `source` | string | yes | The SOURCE doc (default locale): doc id, path, permalink or store id. |
| `locale` | string | yes | Target locale code. |
| `title` | string |  | Translated title. |
| `frontMatter` | object |  | Translated front matter values (description, sidebar_label…). |
| `body` | string | yes | The translated Markdown body. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |

### list_blog_posts

List blog posts (newest first) with id, title, date, authors, tags and draft flag.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |
| `includeDrafts` | boolean |  |  |
| `limit` | integer |  |  |

### create_blog_post

**Writes.** Create a blog post (blog/`<date>`-`<slug>`.md). Put a `<!-- truncate -->` line after the intro paragraph so the list shows an excerpt. authors are ids from blog/authors.yml.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `slug` | string | yes | URL slug, e.g. "release-1-0". |
| `title` | string | yes |  |
| `date` | string |  | YYYY-MM-DD (default: today). |
| `authors` | string[] |  |  |
| `tags` | string[] |  |  |
| `body` | string | yes | Markdown body WITHOUT the front matter block. Start sections at ## (the title is the H1). Admonitions: :::note\|tip\|info\|warning\|danger [Title] … :::. Code fences with a language and optional title="file.ts". Link other docs by relative .md path (../guides/install.md). Allowed components: `<Tabs>`/`<TabItem>`, `<details>`, `<DocCardList />`, `mermaid` code fences. No import lines or other JSX. |
| `frontMatter` | object |  | Docusaurus front matter keys: title, description, sidebar_label, sidebar_position, slug, tags, keywords, draft, unlisted, hide_table_of_contents, pagination_prev / pagination_next… Unknown keys are kept verbatim. |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### update_blog_post

**Writes.** Update a blog post: patch its front matter (null removes a key) and / or replace its body.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `ref` | string | yes | Post id or path (list_blog_posts). |
| `frontMatter` | object |  | Docusaurus front matter keys: title, description, sidebar_label, sidebar_position, slug, tags, keywords, draft, unlisted, hide_table_of_contents, pagination_prev / pagination_next… Unknown keys are kept verbatim. |
| `body` | string |  | Markdown body WITHOUT the front matter block. Start sections at ## (the title is the H1). Admonitions: :::note\|tip\|info\|warning\|danger [Title] … :::. Code fences with a language and optional title="file.ts". Link other docs by relative .md path (../guides/install.md). Allowed components: `<Tabs>`/`<TabItem>`, `<details>`, `<DocCardList />`, `mermaid` code fences. No import lines or other JSX. |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### list_pages

List the standalone Markdown pages (src/pages/*.md: home, about, changelog…) with id, path and title.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### create_page

**Writes.** Create a standalone Markdown page in src/pages/ (path "about.md" → /about). Not part of any sidebar.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `path` | string | yes |  |
| `title` | string |  |  |
| `body` | string | yes | Markdown body WITHOUT the front matter block. Start sections at ## (the title is the H1). Admonitions: :::note\|tip\|info\|warning\|danger [Title] … :::. Code fences with a language and optional title="file.ts". Link other docs by relative .md path (../guides/install.md). Allowed components: `<Tabs>`/`<TabItem>`, `<details>`, `<DocCardList />`, `mermaid` code fences. No import lines or other JSX. |
| `frontMatter` | object |  | Docusaurus front matter keys: title, description, sidebar_label, sidebar_position, slug, tags, keywords, draft, unlisted, hide_table_of_contents, pagination_prev / pagination_next… Unknown keys are kept verbatim. |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### update_page

**Writes.** Update a standalone page: patch its front matter and / or replace its body.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `ref` | string | yes | Page id or path. |
| `frontMatter` | object |  | Docusaurus front matter keys: title, description, sidebar_label, sidebar_position, slug, tags, keywords, draft, unlisted, hide_table_of_contents, pagination_prev / pagination_next… Unknown keys are kept verbatim. |
| `body` | string |  | Markdown body WITHOUT the front matter block. Start sections at ## (the title is the H1). Admonitions: :::note\|tip\|info\|warning\|danger [Title] … :::. Code fences with a language and optional title="file.ts". Link other docs by relative .md path (../guides/install.md). Allowed components: `<Tabs>`/`<TabItem>`, `<details>`, `<DocCardList />`, `mermaid` code fences. No import lines or other JSX. |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |

### list_assets

List static files (images, downloads) with project path, MIME type and size. Reference an image from a doc by a relative path or by its site path ("/img/logo.svg" for static/img/logo.svg).

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `prefix` | string |  | Only paths starting with this ("static/img/"). |
| `limit` | integer |  |  |

### list_redirects

List the redirects (old site path → new path or URL), including those added automatically when docs moved.

No input.

### add_redirect

**Writes.** Add a redirect from an old site path ("/old/page") to a new site path or absolute URL. Published as a small HTML page with a canonical link.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `from` | string | yes |  |
| `to` | string | yes |  |
| `reason` | string |  |  |

### lint_docs

Check the docs: broken links and anchors, missing images, front matter problems, duplicate titles / routes, orphan pages, unsupported MDX, stale or missing translations, style guide violations. Each issue has a rule, severity, file, line and often a fix. ALWAYS run it after writing and before publishing; fix every error.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `all` | boolean |  | Every version and locale (default: current version, default locale). |
| `rules` | string[] |  | Only these rules. |
| `minSeverity` | "error" \| "warning" \| "info" |  | Drop issues below this severity (default info). |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |
| `limit` | integer |  | Maximum issues returned (default 200). |

### build_preview

Render ONE page exactly as it will be published and return its HTML (route = site path like "/docs/guides/install", or ref = a doc). Use it to check how Markdown, admonitions, tabs and code blocks render. Nothing is uploaded.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `route` | string |  | Site path of the page. |
| `ref` | string |  | A doc instead of a route. |
| `version` | string |  | Docs version: "current" (the working copy, default) or a released version name such as "1.2" (see list_versions). |
| `locale` | string |  | Locale code (default: the site's default locale, see list_locales). |
| `maxChars` | integer |  | Truncate the HTML (default 60000). |

### publish_site

**Writes.** Build the whole site and publish it to the site's hosting. By DEFAULT it is a dry run returning the plan (files to upload, unchanged, to delete) — show it to the user, and only after they agree call again with confirm: true. Run lint_docs first: publishing is refused while lint reports errors unless allowLintErrors: true.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `confirm` | boolean |  | Actually publish (default false = plan only). |
| `force` | boolean |  | Re-upload every file, ignoring the unchanged-file cache. |
| `allowLintErrors` | boolean |  | Publish even when lint reports errors. |

### get_appearance

Read the appearance of the PUBLISHED docs site: accent color, neutral grays, corner radius, body / heading fonts, code highlighting theme, logo / favicon (summarised), custom CSS — the effective values and the ones the project sets explicitly — plus the site theme and the available presets, fonts and code themes.

No input.

### set_appearance

**Writes.** Change the appearance of the published site (merged; a key set to null goes back to the theme default). Keys: accent ("#rrggbb"), neutral (zinc|slate|stone|gray|neutral), radius (none|sm|md|lg|xl), font / headingFont (font ids from get_appearance), codeTheme (pair id), customCss (plain CSS ≤ 50 KB). Logos and favicons are set by the user (Settings → Appearance or `agentdoc appearance logo`). Every page changes on the next publish: confirm with the user first.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `patch` | object | yes | E.g. `{ "accent": "#0f766e", "font": "inter", "codeTheme": "vitesse" }`. |

### apply_appearance_preset

**Writes.** Apply a built-in appearance preset to the published site (replaces accent, grays, radius, fonts and code theme; keeps logo, favicon and custom CSS). Presets: default, ocean, forest, sunset, graphite, editorial, violet. Confirm with the user first.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `preset` | "default" \| "ocean" \| "forest" \| "sunset" \| "graphite" \| "editorial" \| "violet" | yes | Preset id. |

### list_extensions

Installed extensions of the project: themes (full site themes), components (extra MDX components such as `<ApiEndpoint>`) and modules (admin pages, AI tools, publish hooks) — id, kind, name, version, author, enabled, and for themes whether it is the selected site theme. Installing new code is done by the user (Settings → Extensions or `agentdoc ext install`).

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `kind` | "theme" \| "component" \| "module" |  | Only this kind. |

### set_extension_enabled

**Writes.** Enable or disable an installed extension (nothing is uninstalled). For a theme, select: true also makes it the site theme (site config theme.id; "default" / "minimal" select a built-in theme). Changes the published site on the next publish: confirm with the user first.

| Input | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | yes | Extension id (list_extensions), or "default" / "minimal" with select: true. |
| `enabled` | boolean | yes | true to enable, false to disable. |
| `select` | boolean |  | Themes: also make it the site theme. |
