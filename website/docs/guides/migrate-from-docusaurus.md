---
title: Migrate from Docusaurus
description: Import an existing Docusaurus site into AgentDoc, fix what needs attention and switch the hosting.
sidebar_position: 1
---

## Before you start

- The Docusaurus site's folder on your computer (the one with `docusaurus.config.ts`). Installing its npm dependencies is not needed.
- Node.js 20 or newer.

## Import

1. Preview the import:

   ```bash
   agentdoc import docusaurus ./website --into ./website-agentdoc --dry-run
   ```

   The report counts docs, categories, versions, locales, blog posts, pages and assets, and lists `unmodeledConfig` (config keys kept but not used, such as third-party plugins) and warnings.

2. Import for real:

   ```bash
   agentdoc import docusaurus ./website --into ./website-agentdoc
   ```

   `docusaurus.config.ts` and `sidebars.ts` are **executed** in Node to read their real values (TypeScript stripped, every `import` / `require` replaced by an inert stub) — like `docusaurus build` would run them. That is code from the repository running on your computer: do it only on a site you trust. For anything else pass `--no-eval`: a static parser reads the config and sidebars and no code from the repository runs.

3. Check the result:

   ```bash
   cd website-agentdoc
   agentdoc lint
   ```

## Fix what needs attention

- **`unsupported-mdx`**: a page uses a custom React component or an `import`. Rewrite that part with Markdown, admonitions, `Tabs` or `details` (see [Docusaurus compatibility](../concepts/docusaurus-compatibility.md)).
- **React pages** in `src/pages/`: recreate them as Markdown pages (`agentdoc pages create index.md ...`).
- **Plugins**: search, sitemap, redirects and `llms.txt` are built in. Others are kept in `extra` and ignored.

## Preview and publish

```bash
agentdoc serve
```

Compare a few pages and URLs with the old site, then follow one of the publishing guides. URLs are the same as with Docusaurus, so links from elsewhere keep working.

:::tip
To keep the sources where they are, install a site whose location is the existing repository: AgentDoc adds `agentdoc.config.json` and leaves the Docusaurus files in place. See the `agentdoc-install` skill or `agentdoc options`.
:::
