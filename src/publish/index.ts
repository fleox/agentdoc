// Public surface of the publisher. Front doors go through src/ops/publish.ts
// (buildSite / publishSite / renderPreview); these exports are for
// extensions (MDX components, themes) and targets.

export { buildSiteFiles, searchIndex, sitemap, robots, llmsTxt, llmsFullTxt, rawMarkdownPath, docsInReadingOrder, type BuildSiteInput, type SiteBuildResult, type BuildAsset, type SearchIndexEntry } from "./build";
export { renderRoute, createRenderContext, buildChrome, themeAssetPaths, searchIndexPath, siteUrl, absoluteUrl, publicPath, assetSitePath, type RenderContext } from "./render";
export { renderMarkdown, renderMarkdownSync, type RenderMarkdownOptions, type MarkdownResult, type MarkdownIssue, type TocEntry, type DocCard } from "./markdown";
export { registerMdxComponent, unregisterMdxComponent, getMdxComponent, listMdxComponents, type MdxRenderApi, type MdxComponentDef, type MdxBlockRenderer } from "./components/registry";
export { renderAdmonition, renderDocCards } from "./components/builtins";
export { highlightCode, ensureLanguages, loadHighlighter } from "./highlight";
export { sanitizeHtml } from "./markdown/sanitize";
export { connectorPublishTarget, memoryPublishTarget, type ConnectorTargetOptions, type MemoryPublishTarget } from "./target";
export { inlineThemeAssets } from "./preview";
