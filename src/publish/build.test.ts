import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { sampleAssets, sampleSource } from "../core/testing/fixture";
import { buildSiteFiles, rawMarkdownPath } from "./build";
import { internalLinks, servedBy, smallSource, SMALL_ASSETS } from "./testing";

const text = (v: string | Uint8Array | undefined) => (typeof v === "string" ? v : v ? new TextDecoder().decode(v) : "");

describe("build plan (small fixture)", () => {
  it("emits every route file and the site-wide files", async () => {
    const r = await buildSiteFiles({ source: smallSource(), assets: SMALL_ASSETS });
    const files = r.files;
    for (const p of [
      "404.html",
      "fr/404.html",
      "index.html", // redirect to the docs (no home page)
      "docs/intro/index.html", // last version (1.0) served without segment
      "docs/next/intro/index.html",
      "docs/next/guides/install/index.html",
      "docs/next/category/guides/index.html",
      "docs/next/tags/index.html",
      "docs/next/tags/start/index.html",
      "fr/docs/next/intro/index.html",
      "blog/index.html",
      "blog/page/2/index.html",
      "blog/2026/01/02/hello/index.html",
      "blog/tags/news/index.html",
      "blog/rss.xml",
      "blog/atom.xml",
      "about/index.html",
      "search/index.html",
      "old-intro/index.html",
      "theme-assets/default.css",
      "theme-assets/default.js",
      "search-index-en.json",
      "search-index-fr.json",
      "sitemap.xml",
      "robots.txt",
      "llms.txt",
      "llms-full.txt",
      "docs/next/intro.md",
      "img/logo.svg",
      "docs/guides/img/diagram.png",
    ]) {
      expect(files.has(p), p).toBe(true);
    }
    // Drafts are excluded everywhere.
    expect([...files.keys()].some((p) => p.includes("secret") || p.includes("draft"))).toBe(false);
    expect(text(files.get("sitemap.xml"))).not.toContain("Draft");
    // Assets keep their bytes.
    expect(files.get("docs/guides/img/diagram.png")).toEqual(SMALL_ASSETS.find((a) => a.path.endsWith("diagram.png"))!.bytes);
  });

  it("sitemap excludes unlisted pages, redirects and 404; robots points at it", async () => {
    const r = await buildSiteFiles({ source: smallSource() });
    const sm = text(r.files.get("sitemap.xml"));
    expect(sm).toContain("<loc>https://docs.acme.test/docs/next/intro</loc>");
    expect(sm).toContain("<loc>https://docs.acme.test/fr/docs/next/intro</loc>");
    expect(sm).not.toContain("/hidden");
    expect(sm).not.toContain("/old-intro");
    expect(sm).not.toContain("404");
    expect(text(r.files.get("robots.txt"))).toContain("Sitemap: https://docs.acme.test/sitemap.xml");
  });

  it("sitemap percent-encodes spaces and non-ASCII paths", async () => {
    const source = smallSource();
    source.docs.push({ ...source.docs[0], id: "current:en:My Folder/café.md", path: "My Folder/café.md", frontMatter: { title: "Café" }, body: "Text." });
    const r = await buildSiteFiles({ source });
    const sm = text(r.files.get("sitemap.xml"));
    expect(sm).toContain("<loc>https://docs.acme.test/docs/next/My%20Folder/caf%C3%A9</loc>");
    expect(r.files.has("docs/next/My Folder/café/index.html")).toBe(true);
  });

  it("a blog post's relative .md link to another post resolves to its permalink", async () => {
    const source = smallSource();
    source.blog[1] = { ...source.blog[1], body: "See [the first post](2026-01-02-hello.md#intro) and [this one](./2026-03-04-third.md)." };
    const r = await buildSiteFiles({ source });
    const html = text(r.files.get("blog/2026/02/03/second/index.html"));
    expect(html).toContain('href="/blog/2026/01/02/hello#intro"');
    expect(html).toContain('href="/blog/2026/03/04/third"');
    expect(r.warnings.some((w) => w.includes("2026-01-02-hello.md"))).toBe(false);
  });

  it("search index, llms.txt, llms-full.txt and raw markdown", async () => {
    const r = await buildSiteFiles({ source: smallSource() });
    const idx = JSON.parse(text(r.files.get("search-index-en.json")));
    const intro = idx.docs.find((d: { u: string }) => d.u === "/docs/intro");
    expect(intro.t).toBe("Introduction 1.0");
    const llms = text(r.files.get("llms.txt"));
    expect(llms).toMatch(/^# Acme Docs\n\n> Docs for the Acme API/);
    expect(llms).toContain("(https://docs.acme.test/docs/intro.md)");
    expect(text(r.files.get("llms-full.txt"))).toContain("Old docs.");
    const raw = text(r.files.get("docs/next/guides/install.md"));
    expect(raw).toContain("# Install");
    expect(raw).not.toContain("import Tabs");
    expect(rawMarkdownPath(smallSource().site, "/")).toBe("index.md");
  });

  it("redirect pages refresh to their target", async () => {
    const r = await buildSiteFiles({ source: smallSource() });
    const html = text(r.files.get("old-intro/index.html"));
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=/docs/intro"/>');
    expect(html).toContain('<link rel="canonical" href="https://docs.acme.test/docs/intro"/>');
    expect(html).toContain('<meta name="robots" content="noindex"/>');
  });

  it("blog feeds list published posts only", async () => {
    const r = await buildSiteFiles({ source: smallSource() });
    const rss = text(r.files.get("blog/rss.xml"));
    expect(rss).toContain("<title>Hello</title>");
    expect(rss).toContain("https://docs.acme.test/blog/2026/01/02/hello");
    expect(rss).not.toContain("Draft post");
    expect(text(r.files.get("blog/atom.xml"))).toContain("<updated>2026-03-04T00:00:00.000Z</updated>");
  });

  it("trailingSlash false also writes <route>.html; true makes links end with /", async () => {
    const src = smallSource();
    src.site = { ...src.site, trailingSlash: false };
    const r = await buildSiteFiles({ source: src });
    expect(r.files.has("docs/next/intro/index.html")).toBe(true);
    expect(r.files.has("docs/next/intro.html")).toBe(true);
    const src2 = smallSource();
    src2.site = { ...src2.site, trailingSlash: true };
    const r2 = await buildSiteFiles({ source: src2 });
    expect(text(r2.files.get("docs/next/intro/index.html"))).toContain('href="/docs/next/guides/install/"');
    expect(r2.files.has("docs/next/intro.html")).toBe(false);
  });

  it("is deterministic", async () => {
    const a = await buildSiteFiles({ source: smallSource(), assets: SMALL_ASSETS });
    const b = await buildSiteFiles({ source: smallSource(), assets: SMALL_ASSETS });
    expect([...a.files.keys()]).toEqual([...b.files.keys()]);
    for (const [k, v] of a.files) expect(b.files.get(k), k).toEqual(v);
  });

  it("`only` renders just those routes (+ theme assets)", async () => {
    const r = await buildSiteFiles({ source: smallSource(), only: ["/docs/next/intro"] });
    expect([...r.files.keys()].sort()).toEqual(["docs/next/intro/index.html", "theme-assets/default.css", "theme-assets/default.js"]);
  });

  it("filters versions and locales", async () => {
    const r = await buildSiteFiles({ source: smallSource(), versions: ["current"], locales: ["en"] });
    expect(r.files.has("docs/next/intro/index.html")).toBe(true);
    expect(r.files.has("fr/docs/next/intro/index.html")).toBe(false);
    expect(r.files.has("docs/intro/index.html")).toBe(false);
  });

  it("reports broken links and unsupported MDX as warnings", async () => {
    const r = await buildSiteFiles({ source: smallSource(), assets: SMALL_ASSETS });
    expect(r.warnings.some((w) => w.includes("docs/intro.md") && w.includes("./nope.md"))).toBe(true);
    expect(r.warnings.some((w) => w.includes("unsupported-mdx") && w.includes("Unknown"))).toBe(true);
  });

  it("produces no broken internal links", async () => {
    const r = await buildSiteFiles({ source: smallSource(), assets: SMALL_ASSETS });
    const broken: string[] = [];
    for (const [p, c] of r.files) if (p.endsWith(".html")) for (const l of internalLinks(text(c))) if (!servedBy(r.files, l)) broken.push(`${p} -> ${l}`);
    expect(broken).toEqual([]);
  });
});

describe("full build of the Docusaurus sample (fixtures/docusaurus-sample)", () => {
  it("serves every URL of the Docusaurus sitemap, with no broken internal links", async () => {
    const r = await buildSiteFiles({ source: sampleSource(), assets: sampleAssets() });
    const sitemap = readFileSync(resolve(__dirname, "../../fixtures/docusaurus-sample.sitemap.xml"), "utf8");
    const urls = [...sitemap.matchAll(/<loc>https:\/\/docs\.acme-widgets\.example([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
    expect(urls.length).toBe(72);
    const missing = urls.filter((u) => !servedBy(r.files, u));
    expect(missing).toEqual([]);
    // Same sitemap: every Docusaurus URL (category index docs keep their trailing slash), nothing more but /search.
    const ours = text(r.files.get("sitemap.xml"));
    const ourUrls = [...ours.matchAll(/<loc>https:\/\/docs\.acme-widgets\.example([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
    expect(ourUrls.filter((u) => u !== "/search").sort()).toEqual(urls.filter((u) => u !== "/search").sort());
    expect(ourUrls).toContain("/guides/widgets/styling/");
    // Unlisted: built, not in the sitemap. Draft: not built.
    expect(servedBy(r.files, "/community/release-notes-v2")).toBe(true);
    expect(ourUrls).not.toContain("/community/release-notes-v2");
    expect(servedBy(r.files, "/community/roadmap")).toBe(false);
    // Docusaurus hides an unlisted doc from the sidebar, except on its own page.
    expect(text(r.files.get("community/release-notes-v2/index.html"))).toContain('href="/community/release-notes-v2"');
    expect(text(r.files.get("support/index.html"))).not.toContain('href="/community/release-notes-v2"');
    const broken = new Set<string>();
    for (const [p, c] of r.files) if (p.endsWith(".html")) for (const l of internalLinks(text(c))) if (!servedBy(r.files, l)) broken.add(`${p} -> ${l}`);
    expect([...broken]).toEqual([]);
    // Safe MDX: the page defining its own component loses the `export`
    // (<Highlight> itself is a built-in inline component), and a JSX style
    // object is dropped from its <span> — both reported.
    expect(r.warnings.sort()).toEqual([
      "docs/06-authoring/jsx-components.mdx:2: [mdx-import] MDX export removed: export const Highlight = ({children, color}) => (",
      "docs/06-authoring/raw-html.md: [unsupported-mdx] JSX expression attribute dropped: <span style={…}>",
    ]);
    expect(text(r.files.get("authoring/raw-html/index.html"))).toContain("<span>Accent-coloured text.</span>");
  }, 60_000);

  it("renders GFM footnotes like Docusaurus", async () => {
    const r = await buildSiteFiles({ source: sampleSource(), assets: sampleAssets() });
    const html = text(r.files.get("authoring/tables-and-lists/index.html"));
    expect(html).toContain('<sup><a href="#user-content-fn-1" id="user-content-fnref-1" data-footnote-ref="true" aria-describedby="footnote-label">1</a></sup>');
    expect(html).toContain('<section data-footnotes="true" class="footnotes"><h2 class="anchor sr-only" id="footnote-label">Footnotes');
    expect(html).toContain('<li id="user-content-fn-1">\n<p>Rendered at the bottom of the page. <a href="#user-content-fnref-1" data-footnote-backref="" aria-label="Back to reference 1" class="data-footnote-backref">↩</a></p>');
    expect(html).not.toContain("[^1]");
  }, 60_000);
});
