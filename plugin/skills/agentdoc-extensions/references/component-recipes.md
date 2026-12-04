# Component recipes

A component extension adds MDX tags that authors can use in Markdown pages. They render at build time to static HTML: nothing from the page is ever evaluated, attributes are inert literals.

## Anatomy

```ts
import { attrString, attrBool, defineComponents, escapeHtml, escapeAttr, type MdxComponentNode, type MdxRenderApi } from "@agent-doc/runtime";

function render(node: MdxComponentNode, api: MdxRenderApi): string {
  const title = attrString(node.attrs, "title");          // "…" or {"…"} or {3}
  const open = attrBool(node.attrs, "open");              // bare attribute, {true} or "true"
  const body = api.renderChildren(node.children);         // children: Markdown, directives, other components
  return `<div class="acme-box"${open ? " data-open" : ""}>${title ? `<p>${escapeHtml(title)}</p>` : ""}${body}</div>`;
}

export default defineComponents({
  id: "acme-boxes",
  apiVersion: "1.0.0",
  components: {
    AcmeBox: { kind: "block", render },
    // A child handled by its parent only:
    AcmeItem: { kind: "block", childOf: ["AcmeBox"] },
  },
});
```

Usage in a doc:

```mdx
<AcmeBox title="Before you start" open>

You need an **API key**.

</AcmeBox>
```

## The render API

| Member | Use |
|---|---|
| `node.attrs[name].value` | parsed literal: string, number, boolean, null, array or object literal (`params={[{ name: "id" }]}`); `unsupported: true` when it was an expression AgentDoc refuses to evaluate |
| `node.children` | the MDX tree inside the tag (`type`: markdown, directive, component) |
| `api.renderChildren(nodes)` / `api.renderMarkdown(text)` / `api.renderInline(text)` | render Markdown exactly like the page |
| `api.renderCode(code, info)` | a highlighted code block (`info` = language + meta, like a fence) |
| `api.report({ rule: "unsupported-mdx", message, line })` | a problem shown by build warnings and `lint` |
| `api.uniqueId(prefix)` | deterministic id unique in the page |
| `api.strings` | the page's theme strings (translated) |

Return a string of HTML. Escape every value. Keep output deterministic (no dates, no random ids): unchanged pages are skipped by hash when publishing.

## Styles and scripts

`style.css` (manifest `"style": "style.css"`) and `client.js` (`"client": "client.js"`) are appended to the site theme's stylesheet and script. Use the `--ad-*` variables (see theme-recipes.md) so the project's appearance applies. `client.js` is a classic script (no `import` / `export`), wrapped in its own function scope.

## Example: api-endpoint

`external/components/api-endpoint` in the AgentDoc repository renders `<ApiEndpoint method="POST" path="/v1/sites/{siteId}/deploys" summary="…" auth="…">` with `<Param name in type required default>` children (or a `params={[…]}` literal) into a method badge, a highlighted path and a parameters table.

## Rules

- PascalCase names; never shadow built-ins (Tabs, TabItem, Details, details, summary, Admonition, DocCardList, CodeBlock, Mermaid, Highlight) - registration fails.
- Unknown components stay inert and are reported by `lint` (`unsupported-mdx`): installing the extension makes them render, uninstalling makes them inert again (the Markdown files never change).
