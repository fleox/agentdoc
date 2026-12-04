# `@agent-doc/runtime`

The API extensions import. The authoritative signatures are in the project's `types/agentdoc-runtime.d.ts` (copied by `ext new`). Keep `react`, `react/jsx-runtime`, `react-dom`, `react-i18next` and `@agent-doc/runtime` external; bundle everything else.

## Everywhere (admin and CLI builds)

| Export | What |
|---|---|
| `apiVersion`, `minApiVersion` | the host's extension API range |
| `defineTheme`, `defineComponents`, `defineModule` | typed identity helpers for the default export |
| `ops` | the business engine: `getSiteConfig`, `listDocs`, `getDoc`, `searchDocs`, `getModuleConfig`, `setModuleConfig`, `isModuleEnabled`, `getAppearance`, `listExtensions` (+ the rest of `src/ops`, untyped) |
| `addFilter`, `removeFilter`, `applyFilters`, `addAction`, `removeAction`, `doAction` | the plugin registry (publish filters, docs actions); prefer `register(api)` in modules - its registrations are undone on disable |
| `registerAiTool`, `registerMdxComponent`, `listMdxComponents` | raw registries (same caveat) |
| `escapeHtml`, `escapeAttr`, `isSafeUrl`, `attrString`, `attrBool`, `parseLiteral` | HTML and MDX attribute helpers |
| `renderToHtml(element)` | React element to static HTML |
| `renderAdmonition`, `renderDocCards` | the built-in admonition / card markup |
| `Head`, `RawHtml`, `RedirectDocument`, `TocList`, `tocTree`, `htmlAttrs`, `t`, `normalizeHref`, `containsActive`, `isExternalHref` | theme helpers used by the built-in themes |
| `builtinTheme("default" \| "minimal")` | a built-in theme's CSS, client script, templates and appearanceCss |
| `listThemes` | registered themes |
| `docsAppearanceCss`, `accentColors`, `generateScale`, `contrastRatio`, `foregroundOn`, `findFont`, `googleFontsHref` | the appearance engine |

## Admin only (undefined in the CLI)

`useOps`, `useCan`, `useDocsData`, `useSiteConfig`, `useModuleConfig`, `useAppearance`, `runOp`, UI kit (`Button`, `IconButton`, `Input`, `Textarea`, `Select`, `Label`, `FormField`, `FieldRow`, `SectionCard`, `Note`, `Checkbox`, `Switch`, `Modal`, `Card`, `Badge`, `Spinner`, `EmptyState`, `PageHeader`, `Markdown`), `confirmDialog`, `toast`, `cn`, `i18n`, `addBundles`, `activeLocale`. Use them in settings pages and admin routes only, never in templates, components or hooks.

## Versioning

`apiVersion` in `manifest.json` and in the default export must be within the host's range (`ext check` prints it). New exports bump the minor version; a breaking change raises the minimum.
