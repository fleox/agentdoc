# Markdown and the safe MDX subset

AgentDoc renders GitHub-flavoured Markdown plus a small set of Docusaurus features. It never executes JSX or `import` lines: anything outside this list is rendered inertly and reported by `lint` (`unsupported-mdx`).

## Markdown (`.md` and `.mdx`)

- Headings `##` to `######`; custom anchor: `## Configure the site {#configure}`.
- Lists, tables, task lists, strikethrough, footnotes, autolinks.
- Links: relative doc paths `[Install](./install.md)`, with anchors `./cli.md#publish`; site paths `/blog`; external URLs.
- Images: `![Architecture diagram](./img/architecture.png)` or `![Logo](/img/logo.svg)` for `static/img/logo.svg`.
- Blog excerpt: a line `<!-- truncate -->`.

## Code blocks

````markdown
```ts title="src/config.ts" {2} showLineNumbers
const site = {
  title: "Acme Docs",
};
```
````

- Meta: `title="..."`, line ranges `{1,3-5}`, `showLineNumbers`.
- In-code markers: `// highlight-next-line`, `// highlight-start` / `// highlight-end`.
- Diagrams: a fence with the language `mermaid`.

## Admonitions

```markdown
:::warning Back up first
Moving a version deletes its files.
:::
```

Kinds: `note`, `tip`, `info`, `warning` (alias `caution`), `danger`. The title is optional.

## Components (`.mdx` pages)

```mdx
<Tabs groupId="pkg">
  <TabItem value="npm" label="npm" default>

  ```bash
  npm install
  ```

  </TabItem>
  <TabItem value="pnpm" label="pnpm">

  ```bash
  pnpm install
  ```

  </TabItem>
</Tabs>
```

- `Tabs` / `TabItem` (`groupId`, `values`, `default`) - no `import` line needed.
- `<details><summary>More</summary> ... </details>` (or `Details`).
- `<Admonition type="tip" title="...">` - same as the directive.
- `<DocCardList />` - cards of the current category's pages (good on category index pages).
- `CodeBlock`, `Highlight`.

Leave a blank line between a component tag and Markdown inside it.
