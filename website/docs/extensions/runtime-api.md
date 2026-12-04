---
title: Runtime API reference
description: Every export of @agent-doc/runtime and every type of types/agentdoc-runtime.d.ts.
sidebar_position: 4
---

Extensions import their API from `@agent-doc/runtime` (keep it external in the bundler; `agentdoc ext new` copies the typings, `types/agentdoc-runtime.d.ts`, into the project). Admin-only exports are undefined when the CLI builds the site: use them only in settings pages and admin routes.

This page is checked by `src/extensions/docs.test.ts`: every runtime export and every public type is listed.

## Values

| Export | Where | What |
|---|---|---|
| `apiVersion` | everywhere | Extension API version of the host (e.g. "1.0.0"). |
| `minApiVersion` | everywhere | Oldest apiVersion the host still loads. |
| `defineTheme` | everywhere | Typed identity helper for a theme's default export. |
| `defineComponents` | everywhere | Typed identity helper for a component extension's default export. |
| `defineModule` | everywhere | Typed identity helper for a module's default export. |
| `ops` | everywhere | The business engine (src/ops): getSiteConfig, listDocs, getDoc, searchDocs, getModuleConfig, setModuleConfig, isModuleEnabled, getAppearance, listExtensions… Every op takes the context first. |
| `addFilter` | everywhere | Adds a filter (publish hooks: markdown.source, page.head, page.bodyEnd, page.html, publish.extraFiles). Returns the remover. In modules prefer register(api). |
| `removeFilter` | everywhere | Removes a filter. |
| `applyFilters` | everywhere | Runs a filter chain (for hooks your own extension defines). |
| `addAction` | everywhere | Subscribes to a docs action (doc.created, doc.updated, doc.deleted, doc.moved, site.published, config.updated). |
| `removeAction` | everywhere | Unsubscribes. |
| `doAction` | everywhere | Emits an action. |
| `registerAiTool` | everywhere | Adds an AI tool to the catalog (MCP, assistant, agentdoc tools). Returns the remover. |
| `registerMdxComponent` | everywhere | Registers an MDX component. Returns the remover. |
| `listMdxComponents` | everywhere | Names of the registered MDX components. |
| `escapeHtml` | everywhere | Escapes text for HTML. |
| `escapeAttr` | everywhere | Escapes a value for an HTML attribute. |
| `isSafeUrl` | everywhere | True for http(s), relative and mailto URLs (data:image optionally). |
| `attrString` | everywhere | An MDX attribute as a string (string / number literals). |
| `attrBool` | everywhere | An MDX attribute as a boolean (bare, {true}, "true"). |
| `parseLiteral` | everywhere | Parses a JS literal (strings, numbers, booleans, arrays, objects) without evaluating anything. |
| `renderToHtml` | everywhere | Renders a React element to static HTML. |
| `renderAdmonition` | everywhere | The HTML of a built-in admonition. |
| `renderDocCards` | everywhere | The HTML of a DocCardList. |
| `Head` | everywhere | The <head> of the built-in themes (meta, canonical, alternates, theme assets). |
| `RawHtml` | everywhere | Outputs an HTML string (the page body). |
| `RedirectDocument` | everywhere | The redirect page document. |
| `TocList` | everywhere | Nested table-of-contents list. |
| `tocTree` | everywhere | TOC entries as a tree. |
| `htmlAttrs` | everywhere | The <html> attributes of every page (lang, dir, color mode). |
| `t` | everywhere | A translated theme string (with {placeholders}). |
| `normalizeHref` | everywhere | Strips query, hash and trailing slash (active-link comparison). |
| `containsActive` | everywhere | True when a sidebar item is or contains the active page. |
| `isExternalHref` | everywhere | True for absolute URLs. |
| `builtinTheme` | everywhere | CSS, client script, head script, templates and appearanceCss of a built-in theme. |
| `listThemes` | everywhere | Registered themes (built-ins and loaded theme extensions). |
| `docsAppearanceCss` | everywhere | The built-in themes' appearance → CSS (--ad-* variables). |
| `accentColors` | everywhere | The scale of an accent and the readable steps for light / dark mode. |
| `generateScale` | everywhere | A 50…950 OKLCH scale whose 500 step is the given color. |
| `contrastRatio` | everywhere | WCAG contrast ratio of two colors. |
| `foregroundOn` | everywhere | A readable text color on a background. |
| `findFont` | everywhere | A font definition by id. |
| `googleFontsHref` | everywhere | The Google Fonts stylesheet URL for some font ids (null when all are local). |
| `useOps` | admin | The ops context of the signed-in user. |
| `useCan` | admin | Whether the user may do an action (settings.write, extensions.write…). |
| `useDocsData` | admin | Store, user, ops context and revision. |
| `useSiteConfig` | admin | The site config (live). |
| `useModuleConfig` | admin | A module's configuration (live). |
| `useAppearance` | admin | The effective appearance (live). |
| `runOp` | admin | Runs a write op with success / error toasts. |
| `Button` | admin | Admin UI kit component. |
| `IconButton` | admin | Admin UI kit component. |
| `Input` | admin | Admin UI kit component. |
| `Textarea` | admin | Admin UI kit component. |
| `Select` | admin | Admin UI kit component. |
| `Label` | admin | Admin UI kit component. |
| `FormField` | admin | Admin UI kit component. |
| `FieldRow` | admin | Admin UI kit component. |
| `SectionCard` | admin | Admin UI kit component. |
| `Note` | admin | Admin UI kit component. |
| `Checkbox` | admin | Admin UI kit component. |
| `Switch` | admin | Admin UI kit component. |
| `Modal` | admin | Admin UI kit component. |
| `Card` | admin | Admin UI kit component. |
| `Badge` | admin | Admin UI kit component. |
| `Spinner` | admin | Admin UI kit component. |
| `EmptyState` | admin | Admin UI kit component. |
| `PageHeader` | admin | Admin UI kit component. |
| `Markdown` | admin | Admin UI kit component. |
| `confirmDialog` | admin | A confirmation dialog (Promise<boolean>). |
| `toast` | admin | Toasts. |
| `cn` | admin | Joins class names. |
| `i18n` | admin | The admin's i18next instance. |
| `addBundles` | admin | Adds translation bundles for a namespace (t("<ns>:key")). |
| `activeLocale` | admin | The admin language (en / fr). |

## Types

Declared in `types/agentdoc-runtime.d.ts`:

`UserRole`, `DocUser`, `OpsContextLike`, `OpsContext`, `ResolvedSidebarItem`, `RouteKind`, `NeutralName`, `RadiusName`, `SiteAppearance`, `ThemeStrings`, `NavLink`, `ResolvedNavItem`, `FooterColumn`, `SiteChrome`, `PageHead`, `SidebarView`, `Crumb`, `PagerLink`, `TocItemView`, `BaseProps`, `DocTemplateProps`, `DocIndexTemplateProps`, `TagsListTemplateProps`, `TagTemplateProps`, `AuthorView`, `BlogPostCard`, `BlogListTemplateProps`, `BlogPostTemplateProps`, `PageTemplateProps`, `SearchTemplateProps`, `NotFoundTemplateProps`, `RedirectTemplateProps`, `ThemeTemplates`, `ThemeManifest`, `JsxValue`, `JsxAttr`, `MdxNode`, `MdxComponentNode`, `MarkdownIssue`, `DocCard`, `MarkdownStrings`, `MdxRenderApi`, `MdxBlockRenderer`, `MdxComponentDef`, `DocPage`, `DocActionPayloads`, `DocActionName`, `DocActionHandler`, `PageHookInfo`, `MarkdownHookInfo`, `ExtraFilesHookInfo`, `DocFilterPayloads`, `DocFilterName`, `DocFilterHandler`, `JsonSchema`, `AiTool`, `ExtensionKind`, `ExtensionManifest`, `MdxComponentInput`, `ThemeDefinition`, `ComponentDefinition`, `ModuleApi`, `ModuleFeature`, `ModuleDefinition`, `SiteConfigLite`, `RuntimeOps`.

The theme template props (`BaseProps`, `DocTemplateProps`, `DocIndexTemplateProps`, `BlogListTemplateProps`, `BlogPostTemplateProps`, `PageTemplateProps`, `SearchTemplateProps`, `NotFoundTemplateProps`, `RedirectTemplateProps`, `TagsListTemplateProps`, `TagTemplateProps`) are exactly what the built-in themes receive; `ThemeManifest` / `ThemeTemplates` describe a registered theme; `MdxNode`, `MdxComponentNode`, `MdxRenderApi`, `MdxComponentDef` the component renderer; `DocFilterPayloads`, `PageHookInfo`, `MarkdownHookInfo`, `ExtraFilesHookInfo` the publish hooks; `ExtensionManifest`, `ThemeDefinition`, `ComponentDefinition`, `ModuleDefinition`, `ModuleApi`, `ModuleFeature` the package and its default export; `SiteAppearance` the design values.
