// New projects: "empty" (site config only) or "starter" (a small but
// complete getting-started docs set with a category, a tutorial using
// admonitions / tabs / code blocks, navbar and footer).

import { categoryStoreId, docStoreId } from "../core/routes";
import type { CategoryMeta, DocPage, SidebarsDoc, SiteConfig } from "../core/types";
import { CURRENT_VERSION } from "../core/types";
import type { DocMutation, StoredDoc } from "../data/types";
import { assertCan, emit, OpsError, type OpsContext } from "./context";
import { DEFAULT_SITE_CONFIG } from "./defaults";
import { plain } from "./helpers";
import { validateSiteConfig } from "./site";

interface SeedDoc {
  path: string;
  frontMatter: Record<string, unknown>;
  body: string;
}

const STARTER_DOCS: SeedDoc[] = [
  {
    path: "intro.md",
    frontMatter: { sidebar_position: 1, slug: "/", title: "Introduction", description: "What this documentation covers and how to find your way around." },
    body: `# Introduction

Welcome! This site is built with **AgentDoc**: plain Markdown files, a Docusaurus-compatible layout,
and an AI agent that can write and maintain the pages with you.

## What's inside

- **[Getting started](getting-started/installation.md)** — install, configure and deploy.
- **[Tutorial](tutorial/first-page.mdx)** — write your first page step by step.

:::tip Edit me
Every page is a Markdown file in \`docs/\`. Change this one, publish, done.
:::
`,
  },
  {
    path: "getting-started/installation.md",
    frontMatter: { sidebar_position: 1, title: "Installation", description: "Install the tools you need." },
    body: `# Installation

You need **Node.js 20** or newer.

\`\`\`bash
npm install -g @fleox-agent-doc/agentdoc
agentdoc init my-docs
\`\`\`

Check the installation:

\`\`\`bash
agentdoc version
\`\`\`

Next: [configure your site](configuration.md).
`,
  },
  {
    path: "getting-started/configuration.md",
    frontMatter: { sidebar_position: 2, title: "Configuration", description: "Title, URL, navbar and footer of your site." },
    body: `# Configuration

Site settings live in \`agentdoc.config.json\`:

\`\`\`json title="agentdoc.config.json"
{
  "title": "My Docs",
  "url": "https://docs.example.com",
  "baseUrl": "/"
}
\`\`\`

| Setting | What it does |
| --- | --- |
| \`title\` | Shown in the navbar and the browser tab. |
| \`url\` | Production origin, used for the sitemap and social cards. |
| \`baseUrl\` | Path the site is served under. |

:::note
You can also change everything from the admin, or ask your agent: *"rename the site to Acme Docs"*.
:::
`,
  },
  {
    path: "getting-started/deployment.md",
    frontMatter: { sidebar_position: 3, title: "Deployment", description: "Publish the static site to your host." },
    body: `# Deployment

AgentDoc builds a 100 % static site: HTML, CSS, a tiny script and a search index.

\`\`\`bash
agentdoc publish --yes
\`\`\`

Only changed files are uploaded. Any static host works: GitHub Pages, GitLab Pages,
Cloudflare Pages, an S3 bucket…

:::warning
Publishing replaces the files of the previous publish. Keep your project files in git.
:::
`,
  },
  {
    path: "tutorial/first-page.mdx",
    frontMatter: { sidebar_position: 1, title: "Write your first page", description: "Admonitions, tabs and code blocks in practice." },
    body: `import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Write your first page

Create \`docs/hello.md\`:

\`\`\`md title="docs/hello.md"
---
title: Hello
---

# Hello

My first page.
\`\`\`

## Highlight what matters

\`\`\`js {2}
function greet(name) {
  return \`Hello, \${name}!\`;
}
\`\`\`

## Show alternatives with tabs

<Tabs>
  <TabItem value="npm" label="npm" default>

\`\`\`bash
npm run build
\`\`\`

  </TabItem>
  <TabItem value="cli" label="AgentDoc CLI">

\`\`\`bash
agentdoc build --out site
\`\`\`

  </TabItem>
</Tabs>

## Call out important notes

:::info
Admonitions come in five flavours: \`note\`, \`tip\`, \`info\`, \`warning\` and \`danger\`.
:::

:::danger Take care
Never commit secrets in your docs.
:::

## Link to other pages

Relative links to Markdown files just work: see [Deployment](../getting-started/deployment.md).
`,
  },
];

const STARTER_CATEGORIES: Omit<CategoryMeta, "id" | "version" | "locale">[] = [
  { dir: "getting-started", label: "Getting started", position: 2, link: { type: "generated-index", description: "Install, configure and deploy your documentation." } },
  { dir: "tutorial", label: "Tutorial", position: 3, collapsed: false },
];

function starterSite(base: SiteConfig, title: string): SiteConfig {
  return {
    ...base,
    title,
    tagline: "Documentation written with an AI agent",
    navbar: {
      title,
      items: [
        { type: "docSidebar", sidebarId: "docs", label: "Docs", position: "left" },
        { type: "search", position: "right" },
      ],
    },
    footer: {
      style: "dark",
      links: [
        { title: "Docs", items: [{ label: "Introduction", to: "/docs/" }, { label: "Tutorial", to: "/docs/tutorial/first-page" }] },
        { title: "More", items: [{ label: "AgentDoc", href: "https://github.com/fleox/agentdoc" }] },
      ],
      copyright: `Copyright © ${title}. Built with AgentDoc.`,
    },
  };
}

export async function seedProject(ctx: OpsContext, opts: { template: "empty" | "starter"; title?: string; url?: string; locale?: string }): Promise<{ docs: number }> {
  assertCan(ctx, "settings.write");
  if (opts.template !== "empty" && opts.template !== "starter") throw new OpsError("validation", `Unknown template "${String(opts.template)}" (empty or starter).`);
  if (ctx.store.list("docs").length || ctx.store.get("config", "site")) throw new OpsError("conflict", "The project already has content.");
  const locale = opts.locale ?? "en";
  const title = opts.title?.trim() || "My Docs";
  let site: SiteConfig = { ...plain(DEFAULT_SITE_CONFIG), title, url: opts.url ?? DEFAULT_SITE_CONFIG.url, i18n: { defaultLocale: locale, locales: [locale] }, navbar: { title, items: [] } };
  if (opts.template === "starter") site = starterSite(site, title);
  site = validateSiteConfig(site);
  const now = ctx.now();
  const mutations: DocMutation[] = [{ op: "set", collection: "config", doc: { ...site, updatedAt: now } as unknown as StoredDoc }];
  let docs = 0;
  if (opts.template === "starter") {
    for (const d of STARTER_DOCS) {
      const page: DocPage = { id: docStoreId(CURRENT_VERSION, locale, d.path), version: CURRENT_VERSION, locale, path: d.path, format: d.path.endsWith(".mdx") ? "mdx" : "md", frontMatter: d.frontMatter, body: d.body, createdAt: now, updatedAt: now };
      mutations.push({ op: "set", collection: "docs", doc: page as unknown as StoredDoc });
      docs++;
    }
    for (const c of STARTER_CATEGORIES) mutations.push({ op: "set", collection: "categories", doc: { ...c, id: categoryStoreId(CURRENT_VERSION, locale, c.dir), version: CURRENT_VERSION, locale } as unknown as StoredDoc });
    const sidebars: SidebarsDoc = { id: CURRENT_VERSION, version: CURRENT_VERSION, sidebars: { docs: [{ type: "autogenerated", dirName: "." }] } };
    mutations.push({ op: "set", collection: "sidebars", doc: sidebars as unknown as StoredDoc });
  }
  await ctx.store.write(mutations, { message: opts.template === "starter" ? `Create project "${title}" from the starter template` : `Create project "${title}"` });
  await emit(ctx, "config.updated", { id: "site" });
  return { docs };
}
