// Test fixtures for the publisher: a small, hand-written project that
// exercises versions, locales, categories, generated indexes, tags,
// blog, pages, redirects and assets. Test-only (never imported by
// production code).

import type { ProjectSource } from "../core/project";
import type { BlogPost, CategoryMeta, DocPage, SiteConfig, StandalonePage } from "../core/types";
import { createMemoryStore } from "../data/memory";
import type { CollectionName, DataStore, StoredDoc } from "../data/types";

export const SMALL_SITE: SiteConfig = {
  id: "site",
  title: "Acme Docs",
  tagline: "Docs for the Acme API",
  url: "https://docs.acme.test",
  baseUrl: "/",
  favicon: "img/favicon.ico",
  i18n: { defaultLocale: "en", locales: ["en", "fr"] },
  docs: { routeBasePath: "docs", editUrl: "https://github.com/acme/docs/edit/main/", showLastUpdateTime: true },
  blog: { enabled: true, routeBasePath: "blog", title: "Acme blog", postsPerPage: 2 },
  navbar: {
    title: "Acme",
    logo: { src: "img/logo.svg", alt: "Acme logo" },
    items: [
      { type: "docSidebar", sidebarId: "defaultSidebar", label: "Docs", position: "left" },
      { to: "/blog", label: "Blog", position: "left" },
      { type: "docsVersionDropdown", position: "right" },
      { type: "localeDropdown", position: "right" },
      { href: "https://github.com/acme", label: "GitHub", position: "right" },
    ],
  },
  footer: {
    style: "dark",
    links: [{ title: "Docs", items: [{ label: "Intro", to: "/docs/intro" }, { label: "Site", href: "https://acme.test" }] }],
    copyright: "Copyright © Acme <script>alert(1)</script>",
  },
  colorMode: { defaultMode: "light", respectPrefersColorScheme: true },
  announcementBar: { id: "v2", content: "<b>v2</b> is out!", isCloseable: true },
  tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
  sidebar: { hideable: true },
  llms: { enabled: true, fullText: true, rawMarkdown: true },
};

function doc(version: string, locale: string, path: string, frontMatter: DocPage["frontMatter"], body: string): DocPage {
  return { id: `${version}:${locale}:${path}`, version, locale, path, format: path.endsWith(".mdx") ? "mdx" : "md", frontMatter, body, createdAt: 0, updatedAt: 0 };
}

function category(version: string, locale: string, dir: string, meta: Partial<CategoryMeta>): CategoryMeta {
  return { id: `${version}:${locale}:${dir}`, version, locale, dir, ...meta };
}

const INTRO = `Welcome to **Acme**.

## Getting started

See the [install guide](./guides/install.mdx#requirements) and the [API](./api/overview.md).

:::tip
Use the [missing page](./nope.md) carefully.
:::

![Logo](/img/logo.svg)
`;

const INSTALL = `import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Install

## Requirements

Node 20.

<Tabs groupId="os">
<TabItem value="mac" label="macOS">

\`\`\`bash
brew install acme
\`\`\`

</TabItem>
<TabItem value="linux" label="Linux">

\`\`\`bash title="install.sh" {1}
apt install acme
\`\`\`

</TabItem>
</Tabs>

![Diagram](./img/diagram.png)

\`\`\`mermaid
graph TD; A-->B;
\`\`\`
`;

export function smallSource(): ProjectSource {
  const docs: DocPage[] = [
    doc("current", "en", "intro.md", { title: "Introduction", sidebar_position: 1, tags: ["start"], description: "Start here.", last_update: { date: "2026-01-15" } }, INTRO),
    doc("current", "en", "guides/install.mdx", { sidebar_position: 1, tags: ["start", "setup"] }, INSTALL),
    doc("current", "en", "guides/configure.md", { title: "Configure", sidebar_position: 2 }, "## Options\n\nSet `ACME_KEY`.\n\n<DocCardList />\n"),
    doc("current", "en", "api/overview.md", { title: "API overview" }, "## Endpoints\n\n<Unknown prop={x} />\n"),
    doc("current", "en", "secret.md", { title: "Secret", draft: true }, "Draft."),
    doc("current", "en", "hidden.md", { title: "Hidden", unlisted: true }, "Unlisted."),
    doc("current", "fr", "intro.md", { title: "Introduction (fr)", sidebar_position: 1 }, "Bienvenue.\n\n## Démarrer\n"),
    doc("1.0", "en", "intro.md", { title: "Introduction 1.0", sidebar_position: 1 }, "Old docs."),
  ];
  const categories: CategoryMeta[] = [
    category("current", "en", "guides", { label: "Guides", position: 2, link: { type: "generated-index", description: "All the guides." } }),
    category("current", "en", "api", { label: "API", position: 3, collapsed: true }),
  ];
  const blog: BlogPost[] = [
    { id: "en:2026-01-02-hello.md", locale: "en", path: "2026-01-02-hello.md", format: "md", frontMatter: { title: "Hello", tags: ["news"], authors: [{ name: "Ada", title: "CTO" }] }, body: "First post.\n\n<!-- truncate -->\n\nMore text.", createdAt: 0, updatedAt: 0 },
    { id: "en:2026-02-03-second.md", locale: "en", path: "2026-02-03-second.md", format: "md", frontMatter: { title: "Second", tags: ["news", "release"] }, body: "Second post.", createdAt: 0, updatedAt: 0 },
    { id: "en:2026-03-04-third.md", locale: "en", path: "2026-03-04-third.md", format: "md", frontMatter: { title: "Third" }, body: "Third post.", createdAt: 0, updatedAt: 0 },
    { id: "en:2026-04-05-draft.md", locale: "en", path: "2026-04-05-draft.md", format: "md", frontMatter: { title: "Draft post", draft: true }, body: "Draft.", createdAt: 0, updatedAt: 0 },
  ];
  const pages: StandalonePage[] = [{ id: "en:about.md", locale: "en", path: "about.md", format: "md", frontMatter: { title: "About" }, body: "## Team\n\nWe build docs.", createdAt: 0, updatedAt: 0 }];
  return {
    site: SMALL_SITE,
    docs,
    categories,
    sidebars: [],
    versions: [{ id: "1.0", name: "1.0", label: "1.0" }],
    locales: [
      { id: "en", code: "en", label: "English" },
      { id: "fr", code: "fr", label: "Français" },
    ],
    blog,
    authors: [],
    pages,
    redirects: [{ id: "/old-intro", from: "/old-intro", to: "/docs/intro", createdAt: 0 }],
  };
}

export const SMALL_ASSETS: { id: string; path: string; bytes: Uint8Array }[] = [
  { id: "static_img_favicon_ico", path: "static/img/favicon.ico", bytes: new Uint8Array([0, 0, 1, 0]) },
  { id: "static_img_logo_svg", path: "static/img/logo.svg", bytes: new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>") },
  { id: "docs_guides_img_diagram_png", path: "docs/guides/img/diagram.png", bytes: new Uint8Array([137, 80, 78, 71]) },
];

/** A memory DataStore holding `smallSource()` (+ assets with bytes). */
export async function smallStore(): Promise<DataStore> {
  const src = smallSource();
  const initial: Partial<Record<CollectionName, StoredDoc[]>> = {
    docs: src.docs as unknown as StoredDoc[],
    categories: src.categories as unknown as StoredDoc[],
    versions: src.versions as unknown as StoredDoc[],
    locales: src.locales as unknown as StoredDoc[],
    blog: src.blog as unknown as StoredDoc[],
    pages: src.pages as unknown as StoredDoc[],
    redirects: src.redirects as unknown as StoredDoc[],
    config: [src.site as unknown as StoredDoc],
    assets: SMALL_ASSETS.map((a) => ({ id: a.id, path: a.path, mime: "application/octet-stream", size: a.bytes.length, sha256: "", createdAt: 0, updatedAt: 0 })),
  };
  const store = createMemoryStore({ initial, blobs: new Map(SMALL_ASSETS.map((a) => [a.id, a.bytes])) });
  await store.ready();
  return store;
}

/** Internal links (`href="/…"`) of an HTML page, without hash / query. */
export function internalLinks(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/\shref="(\/[^"#?]*)[^"]*"/g)) if (!m[1].startsWith("//")) out.push(m[1]);
  return out;
}

/** Whether a site path (baseUrl "/") is served by one of the built files. */
export function servedBy(files: Map<string, unknown>, path: string): boolean {
  const p = decodeURI(path).replace(/^\/+/, "").replace(/\/+$/, "");
  if (!p) return files.has("index.html");
  return files.has(p) || files.has(`${p}/index.html`) || files.has(`${p}.html`);
}
