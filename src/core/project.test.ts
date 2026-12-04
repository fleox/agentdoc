import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildProjectModel, type ProjectSource } from "./project";
import type { ResolvedSidebarItem } from "./types";
import { FIXTURE_ROOT, sampleSource, sitemapPaths } from "./testing/fixture";

interface DocusaurusItem {
  type: string;
  label: string;
  href?: string;
  docId?: string;
  collapsed?: boolean;
  collapsible?: boolean;
  unlisted?: boolean;
  items?: DocusaurusItem[];
}

function simplify(items: ResolvedSidebarItem[]): unknown[] {
  return items.map((it) =>
    it.type === "category"
      ? { type: "category", label: it.label, href: it.href, collapsed: it.collapsed, collapsible: it.collapsible, items: simplify(it.items) }
      : it.type === "doc"
        ? { type: "link", label: it.label, href: it.href, docId: it.docId }
        : it,
  );
}

// Unlisted links stay in the Docusaurus sidebar data (`unlisted: true`) and
// the theme hides them (isVisibleSidebarItem) on every page but their own:
// AgentDoc resolves the sidebar as displayed.
function simplifyDocusaurus(items: DocusaurusItem[]): unknown[] {
  return items.filter((it) => !(it.type === "link" && it.unlisted)).map((it) =>
    it.type === "category"
      ? { type: "category", label: it.label, href: it.href, collapsed: it.collapsed, collapsible: it.collapsible, items: simplifyDocusaurus(it.items ?? []) }
      : { type: "link", label: it.label, href: it.href, docId: it.docId },
  );
}

describe("buildProjectModel — golden tests on the Docusaurus sample", () => {
  const model = buildProjectModel(sampleSource(), { version: "current", locale: "en" });

  it("produces exactly the sitemap routes", () => {
    const expected = sitemapPaths().filter((p) => p !== "/search").sort();
    const actual = model.routes.filter((r) => r.kind !== "notFound" && !r.noIndex).map((r) => r.path).sort();
    expect(actual).toEqual(expected);
    expect(model.warnings).toEqual([]);
  });

  it("resolves the sidebar exactly like Docusaurus", () => {
    const expected = JSON.parse(readFileSync(resolve(FIXTURE_ROOT, "../docusaurus-sample.sidebar.json"), "utf8")) as Record<string, DocusaurusItem[]>;
    expect(simplify(model.sidebars.docsSidebar)).toEqual(simplifyDocusaurus(expected.docsSidebar));
  });

  it("titles, ids, descriptions and sidebar membership match the Docusaurus metadata", () => {
    const meta = JSON.parse(readFileSync(resolve(FIXTURE_ROOT, "../docusaurus-sample.docs.json"), "utf8")) as Record<string, { id: string; title: string; description: string; sidebar?: string }>;
    // Drafts stay in the model (the admin edits them) but a production build has none.
    expect(model.docs.filter((d) => d.draft).map((d) => d.docId)).toEqual(["community/roadmap"]);
    expect(model.docs.filter((d) => !d.draft).map((d) => d.docId).sort()).toEqual(Object.keys(meta).sort());
    let descriptionMatches = 0;
    for (const [id, m] of Object.entries(meta)) {
      const doc = model.docsById.get(id)!;
      expect(doc.title, id).toBe(m.title);
      expect(doc.sidebarId, id).toBe(m.sidebar);
      if (doc.description === m.description) descriptionMatches++;
    }
    expect(descriptionMatches).toBe(Object.keys(meta).length);
  });

  it("permalinks, pagination, tags, headings and TOC match the built pages", () => {
    type Nav = { title: string; permalink: string };
    const pages = JSON.parse(readFileSync(resolve(FIXTURE_ROOT, "../docusaurus-sample.pages.json"), "utf8")) as {
      docs: Record<string, { permalink: string; sidebarPosition?: number; unlisted: boolean; tags: { label: string; permalink: string }[]; previous?: Nav; next?: Nav; headings: [number, string][]; toc: string[] }>;
      generatedIndexes: Record<string, { title: string; description?: string; previous?: Nav; next?: Nav }>;
      tags: Record<string, { label: string; docIds: string[] }>;
    };
    expect(Object.keys(pages.docs).length).toBe(53);
    for (const [id, p] of Object.entries(pages.docs)) {
      const doc = model.docsById.get(id)!;
      expect(doc.permalink, id).toBe(p.permalink);
      expect(doc.sidebarPosition, id).toBe(p.sidebarPosition);
      expect(doc.unlisted, id).toBe(p.unlisted);
      expect(doc.tags, id).toEqual(p.tags);
      expect(doc.prev, `${id} previous`).toEqual(p.previous);
      expect(doc.next, `${id} next`).toEqual(p.next);
      // Every rendered heading (h2–h6) has the same anchor id…
      const headingIds = p.headings.map(([, hid]) => hid);
      expect((doc.anchors ?? []).filter((a) => headingIds.includes(a)), `${id} anchors`).toEqual(headingIds);
      // …and the TOC lists the same entries (none when hidden).
      if (doc.frontMatter?.hide_table_of_contents !== true) expect(doc.toc.map((t) => t.id), `${id} toc`).toEqual(p.toc);
      for (const t of doc.toc) expect(t.level, `${id} ${t.id}`).toBe(p.headings.find(([, hid]) => hid === t.id)?.[0]);
    }
    expect(model.generatedIndexes.map((g) => g.permalink).sort()).toEqual(Object.keys(pages.generatedIndexes).sort());
    for (const [permalink, g] of Object.entries(pages.generatedIndexes)) {
      const gi = model.generatedIndexes.find((x) => x.permalink === permalink)!;
      expect({ title: gi.title, description: gi.description, previous: gi.prev, next: gi.next }, permalink).toEqual({ title: g.title, description: g.description, previous: g.previous, next: g.next });
    }
    const tags = Object.fromEntries((model.tags ?? []).map((t) => [t.permalink, { label: t.label, docIds: [...t.docIds].sort() }]));
    expect(tags).toEqual(Object.fromEntries(Object.entries(pages.tags).map(([k, t]) => [k, { label: t.label, docIds: [...t.docIds].sort() }])));
  });

  it("breadcrumbs follow the sidebar", () => {
    const at = (p: string) => model.docs.find((d) => d.permalink === p)!;
    expect(at("/guides/widgets/styling/themes").breadcrumbs).toEqual([
      { label: "Guides", href: "/guides/" },
      { label: "Working with widgets", href: "/guides/widgets/" },
      { label: "Styling", href: "/guides/widgets/styling/" },
      { label: "Themes" },
    ]);
    expect(at("/guides/widgets/").breadcrumbs).toEqual([{ label: "Guides", href: "/guides/" }, { label: "Working with widgets", href: "/guides/widgets/" }]);
    expect(at("/guides/deployment/cloud/aws").breadcrumbs).toEqual([
      { label: "Guides", href: "/guides/" },
      { label: "Deployment", href: "/category/deployment" },
      { label: "cloud" },
      { label: "Amazon Web Services" },
    ]);
    expect(at("/reference/api/hooks/use-widget").breadcrumbs).toEqual([
      { label: "Reference", href: "/reference/overview" },
      { label: "JavaScript API", href: "/reference/api" },
      { label: "Hooks", href: "/reference/api/hooks" },
      { label: "useWidget" },
    ]);
    expect(at("/").breadcrumbs).toEqual([{ label: "Introduction" }]);
    const gi = model.generatedIndexes.find((g) => g.permalink === "/reference/api/hooks")!;
    expect(gi.breadcrumbs).toEqual([
      { label: "Reference", href: "/reference/overview" },
      { label: "JavaScript API", href: "/reference/api" },
      { label: "Hooks", href: "/reference/api/hooks" },
    ]);
    expect(model.generatedIndexes.find((g) => g.permalink === "/getting-started")!.title).toBe("Get started with Acme Widgets");
  });

  it("extracts the TOC with github-slugger ids and the configured levels", () => {
    const doc = model.docsById.get("intro")!;
    expect(doc.toc.length).toBeGreaterThan(0);
    for (const t of doc.toc) {
      expect(t.level).toBeGreaterThanOrEqual(2);
      expect(t.level).toBeLessThanOrEqual(4);
      expect(t.id).toMatch(/^[\p{L}\p{N}_-]+$/u);
    }
  });
});

function miniSource(over: Partial<ProjectSource> = {}): ProjectSource {
  const base = sampleSource();
  return { ...base, docs: [], categories: [], sidebars: [], ...over };
}

function doc(path: string, fm: Record<string, unknown> = {}, body = "", extra: Record<string, unknown> = {}) {
  return { id: `current:en:${path}`, version: "current", locale: "en", path, format: "md" as const, frontMatter: fm, body, createdAt: 0, updatedAt: 0, ...extra };
}

describe("buildProjectModel — rules", () => {
  it("handles versions, locales, routeBasePath and translation fallback", () => {
    const src = miniSource({
      site: { ...sampleSource().site, baseUrl: "/base/", docs: { routeBasePath: "docs" }, i18n: { defaultLocale: "en", locales: ["en", "fr"] } },
      docs: [
        doc("intro.md", { title: "Intro" }, "Hello"),
        doc("guide/01-start.md", {}, "# Start here\n\n## Step one"),
        { ...doc("intro.md", { title: "Intro" }, "Hello"), id: "1.0:en:intro.md", version: "1.0" },
        { ...doc("intro.md", { title: "Intro FR" }, "Bonjour"), id: "current:fr:intro.md", locale: "fr", translatedFrom: { locale: "en", hash: "stale" } },
      ],
      versions: [{ id: "1.0", name: "1.0" }],
    });
    const cur = buildProjectModel(src, { version: "current", locale: "en" });
    expect(cur.docsById.get("guide/start")!.permalink).toBe("/base/docs/next/guide/start");
    expect(cur.docsById.get("guide/start")!.title).toBe("Start here");
    expect(cur.hasSiteRoutes).toBe(false);
    const v1 = buildProjectModel(src, { version: "1.0", locale: "en" });
    expect(v1.docsById.get("intro")!.permalink).toBe("/base/docs/intro");
    expect(v1.routes.some((r) => r.kind === "notFound" && r.path === "/base/404")).toBe(true);
    const fr = buildProjectModel(src, { version: "current", locale: "fr" });
    expect(fr.docsById.get("intro")!.permalink).toBe("/base/fr/docs/next/intro");
    expect(fr.docsById.get("intro")!.title).toBe("Intro FR");
    expect(fr.docsById.get("intro")!.translationStale).toBe(true);
    expect(fr.docsById.get("guide/start")!.fallback).toBe(true);
    expect(fr.versions.map((v) => [v.name, v.path, v.label])).toEqual([["current", "next", "Next"], ["1.0", "", "1.0"]]);
  });

  it("drafts have no route, unlisted are noIndex and hidden from the sidebar, explicit pagination wins", () => {
    const m = buildProjectModel(
      miniSource({
        docs: [
          doc("a.md", { sidebar_position: 1, pagination_next: "d", pagination_prev: "c" }),
          doc("b.md", { sidebar_position: 2, draft: true }),
          doc("c.md", { sidebar_position: 3, unlisted: true, pagination_label: "See C" }),
          doc("d.md", { sidebar_position: 4, pagination_label: "See D", tags: ["Getting started", { label: "API", permalink: "/api-tag" }] }),
        ],
      }),
      { version: "current", locale: "en" },
    );
    expect(m.routes.find((r) => r.path === "/b")).toBeUndefined();
    expect(m.routes.find((r) => r.path === "/c")!.noIndex).toBe(true);
    expect((m.sidebars.defaultSidebar ?? []).map((i) => (i as { href: string }).href)).toEqual(["/a", "/d"]);
    expect(m.docsById.get("a")!.next).toEqual({ title: "See D", permalink: "/d" });
    // An unlisted target is never linked.
    expect(m.docsById.get("a")!.prev).toBeUndefined();
    expect(m.docsById.get("d")!.prev).toEqual({ title: "a", permalink: "/a" });
    expect(m.docsById.get("d")!.tags).toEqual([{ label: "Getting started", permalink: "/tags/getting-started" }, { label: "API", permalink: "/tags/api-tag" }]);
    expect(m.routes.filter((r) => r.kind === "tag").map((r) => r.path).sort()).toEqual(["/tags/api-tag", "/tags/getting-started"]);
  });

  it("builds blog, pages and redirect routes", () => {
    const m = buildProjectModel(
      miniSource({
        site: { ...sampleSource().site, blog: { enabled: true, routeBasePath: "blog", postsPerPage: 1 } },
        blog: [
          { id: "en:2024-01-02-hello.md", locale: "en", path: "2024-01-02-hello.md", format: "md", frontMatter: { title: "Hello", tags: ["news"], authors: ["ada"] }, body: "Hi\n<!-- truncate -->\nMore", createdAt: 0, updatedAt: 0 },
          { id: "en:second/index.md", locale: "en", path: "second/index.md", format: "md", frontMatter: { date: "2024-03-01", slug: "/custom" }, body: "# Second", createdAt: 0, updatedAt: 0 },
        ],
        authors: [{ id: "ada", name: "Ada" }],
        pages: [{ id: "en:about.md", locale: "en", path: "about.md", format: "md", frontMatter: {}, body: "# About us", createdAt: 0, updatedAt: 0 }],
        redirects: [{ id: "/old", from: "/old", to: "/a", createdAt: 0 }],
        docs: [doc("a.md")],
      }),
      { version: "current", locale: "en" },
    );
    const paths = m.routes.map((r) => `${r.kind} ${r.path}`);
    expect(paths).toEqual(expect.arrayContaining(["blogList /blog", "blogList /blog/page/2", "blogPost /2024/01/02/hello".replace("/2024", "/blog/2024"), "blogPost /blog/custom", "blogTag /blog/tags", "blogTag /blog/tags/news", "page /about", "redirect /old", "notFound /404"]));
    expect(m.blog![0].title).toBe("Second");
    expect(m.blog![1].authors).toEqual([{ id: "ada", name: "Ada" }]);
    expect(m.blog![1].truncated).toBe(true);
    expect(m.pages![0].title).toBe("About us");
  });
});
