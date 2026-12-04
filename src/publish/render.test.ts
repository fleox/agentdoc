import { beforeAll, describe, expect, it } from "vitest";
import { getTheme } from "../themes";
import { buildSiteFiles, type SiteBuildResult } from "./build";
import { smallSource, SMALL_ASSETS } from "./testing";

let site: SiteBuildResult;
const page = (p: string) => {
  const v = site.files.get(p);
  if (typeof v !== "string") throw new Error(`missing ${p}`);
  return v;
};

beforeAll(async () => {
  site = await buildSiteFiles({ source: smallSource(), assets: SMALL_ASSETS });
});

describe("base document", () => {
  it("has doctype, lang/dir, meta, canonical, OpenGraph, hreflang and theme assets", () => {
    const html = page("docs/next/intro/index.html");
    expect(html.startsWith('<!doctype html><html lang="en" dir="ltr"')).toBe(true);
    expect(html).toContain("<title>Introduction | Acme Docs</title>");
    expect(html).toContain('<meta name="description" content="Start here."/>');
    expect(html).toContain('<link rel="canonical" href="https://docs.acme.test/docs/next/intro"/>');
    expect(html).toContain('<meta property="og:type" content="article"/>');
    expect(html).toContain('<link rel="alternate" hrefLang="fr" href="https://docs.acme.test/fr/docs/next/intro"/>');
    expect(html).toContain('<link rel="alternate" hrefLang="x-default" href="https://docs.acme.test/docs/next/intro"/>');
    expect(html).toContain('<link rel="icon" href="/img/favicon.ico"/>');
    expect(html).toContain('<link rel="stylesheet" href="/theme-assets/default.css"/>');
    expect(html).toContain('<script src="/theme-assets/default.js" defer=""></script>');
    expect(html).not.toContain("noindex");
  });
  it("renders navbar items: sidebar link, version and locale dropdowns, external link, search, color toggle", () => {
    const html = page("docs/next/guides/install/index.html");
    expect(html).toContain('class="navbar-link is-active" href="/docs/next/intro" aria-current="page">Docs</a>');
    expect(html).toMatch(/navbar-versions[\s\S]*href="\/docs\/next\/guides\/install"[^>]*>Next<[\s\S]*href="\/docs\/intro">1\.0</);
    expect(html).toMatch(/navbar-locales[\s\S]*href="\/fr\/docs\/next\/guides\/install">Français</);
    expect(html).toContain('href="https://github.com/acme" target="_blank" rel="noopener noreferrer">GitHub');
    expect(html).toContain('class="search-button" href="/search"');
    expect(html).toContain('class="color-mode-toggle"');
  });
  it("renders the announcement bar and sanitizes the footer copyright", () => {
    const html = page("docs/next/intro/index.html");
    expect(html).toContain('data-announcement-id="v2"><div class="announcement-bar-content"><b>v2</b> is out!</div>');
    expect(html).toContain('<div class="footer-copyright">Copyright © Acme </div>');
    expect(html).not.toContain("<script>alert");
  });
});

describe("doc template", () => {
  it("sidebar with active item, expanded active category, collapsed others; hideable", () => {
    const html = page("docs/next/guides/install/index.html");
    expect(html).toContain('<a class="menu-link is-active" href="/docs/next/guides/install" aria-current="page">Install</a>');
    expect(html).toMatch(/class="menu-item menu-category is-collapsible" data-category-key="1:Guides"/);
    expect(html).toMatch(/class="menu-item menu-category is-collapsed is-collapsible" data-category-key="2:API"/);
    expect(html).toContain("sidebar-collapse-button");
  });
  it("breadcrumbs, content title from the Markdown H1, TOC, tags, edit link, pagination", () => {
    const html = page("docs/next/guides/install/index.html");
    expect(html).toMatch(/breadcrumbs-link" href="\/docs\/next\/category\/guides">Guides<\/a>[\s\S]*aria-current="page">Install</);
    expect(html).not.toContain("<header><h1>");
    expect(html).toContain('<h1 id="install">Install</h1>');
    expect(html).toContain('<nav class="toc" aria-label="On this page"><ul class="toc-list"><li><a href="#requirements" class="toc-link">Requirements</a>');
    expect(html).toContain('<a class="tag" href="/docs/next/tags/setup">setup</a>');
    expect(html).toContain('href="https://github.com/acme/docs/edit/main/docs/guides/install.mdx"');
    expect(html).toMatch(/pagination-nav-link--prev" href="\/docs\/next\/category\/guides"/);
    expect(html).toMatch(/pagination-nav-link--next" href="\/docs\/next\/guides\/configure"/);
  });
  it("renders tabs, code titles, doc-relative images and flags mermaid pages", () => {
    const html = page("docs/next/guides/install/index.html");
    expect(html).toContain('data-group-id="os"');
    expect(html).toContain('<div class="code-block-title">install.sh</div>');
    expect(html).toContain('<img src="/docs/guides/img/diagram.png" alt="Diagram" loading="lazy">');
    expect(html).toContain('<body class="page-doc" data-mermaid="true">');
  });
  it("frontmatter title is shown when the body has no H1; last update; version banner and badge", () => {
    const html = page("docs/next/intro/index.html");
    expect(html).toContain("<header><h1>Introduction</h1></header>");
    expect(html).toContain("Last updated on January 15, 2026");
    expect(html).toContain("This is unreleased documentation for Acme Docs Next version.");
    expect(html).toContain('<a href="/docs/intro">latest version</a>');
    expect(html).toContain("Version: Next");
    expect(page("docs/intro/index.html")).not.toContain("version-banner");
  });
  it("doc links are rewritten to permalinks; broken ones kept", () => {
    const html = page("docs/next/intro/index.html");
    expect(html).toContain('<a href="/docs/next/guides/install#requirements">install guide</a>');
    expect(html).toContain('<a href="./nope.md">missing page</a>');
  });
  it("unlisted docs get noindex and a banner", () => {
    const html = page("docs/next/hidden/index.html");
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
    expect(html).toContain("unlisted-banner");
  });
  it("DocCardList lists the sibling docs; unknown JSX is inert", () => {
    expect(page("docs/next/guides/configure/index.html")).toContain('<a class="doc-card-link" href="/docs/next/guides/install">');
    expect(page("docs/next/api/overview/index.html")).toContain("&lt;Unknown prop={x} /&gt;");
  });
});

describe("other templates", () => {
  it("generated index: title, description and cards", () => {
    const html = page("docs/next/category/guides/index.html");
    expect(html).toContain("<h1>Guides</h1>");
    expect(html).toContain("All the guides.");
    expect(html).toContain('<a class="doc-card-link" href="/docs/next/guides/configure">');
  });
  it("docs tags pages", () => {
    expect(page("docs/next/tags/index.html")).toContain('<a class="tag" href="/docs/next/tags/start">start <span class="tag-count">2</span></a>');
    const tag = page("docs/next/tags/start/index.html");
    expect(tag).toContain("2 docs tagged with &quot;start&quot;");
    expect(tag).toContain('href="/docs/next/tags">View all tags</a>');
  });
  it("blog list: paginated excerpts with read more, recent posts", () => {
    const p1 = page("blog/index.html");
    expect(p1).toContain('<a href="/blog/2026/03/04/third">Third</a>');
    expect(p1).not.toContain("/blog/2026/01/02/hello\">Hello</a></h2>");
    expect(p1).toMatch(/pagination-nav-link--next" href="\/blog\/page\/2"/);
    const p2 = page("blog/page/2/index.html");
    expect(p2).toContain("<p>First post.</p>");
    expect(p2).not.toContain("More text.");
    expect(p2).toContain("Read more");
    expect(p1).toContain('<div class="blog-sidebar-title">Recent posts</div>');
  });
  it("blog post: full body, authors, tags, newer / older", () => {
    const html = page("blog/2026/01/02/hello/index.html");
    expect(html).toContain("More text.");
    expect(html).toContain('<div class="blog-author-name">Ada</div>');
    expect(html).toContain('<time dateTime="2026-01-02">January 2, 2026</time>');
    expect(html).toContain('<meta property="article:published_time" content="2026-01-02"/>');
    expect(html).toMatch(/pagination-nav-link--prev" href="\/blog\/2026\/02\/03\/second"/);
  });
  it("blog tag page", () => {
    expect(page("blog/tags/news/index.html")).toContain("2 posts tagged with &quot;news&quot;");
  });
  it("standalone page, search page and 404", () => {
    expect(page("about/index.html")).toContain("<h1>About</h1>");
    const search = page("search/index.html");
    expect(search).toContain('class="search-page-input"');
    expect(search).toContain('data-form-type="other"');
    const nf = page("404.html");
    expect(nf).toContain("Page Not Found");
    expect(nf).toContain('<meta name="robots" content="noindex, nofollow"/>');
    expect(nf).not.toContain('rel="canonical"');
  });
  it("french pages use the built-in french strings and lang", () => {
    const html = page("fr/docs/next/intro/index.html");
    expect(html).toContain('<html lang="fr"');
    expect(html).toContain("Aller au contenu principal");
    expect(page("fr/404.html")).toContain("Page introuvable");
  });
  it("minimal theme renders a single column", async () => {
    const r = await buildSiteFiles({ source: smallSource(), theme: getTheme("minimal"), only: ["/docs/next/guides/install"] });
    const html = String(r.files.get("docs/next/guides/install/index.html"));
    expect(html).toContain('class="theme-minimal page-doc"');
    expect(html).not.toContain("doc-sidebar");
    expect(html).toContain('href="/theme-assets/minimal.css"');
    expect(r.files.has("theme-assets/minimal.js")).toBe(true);
  });
});
