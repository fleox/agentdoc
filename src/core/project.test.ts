import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildProjectModel, type ProjectSource } from "./project";
import type { ResolvedSidebarItem } from "./types";
import { FIXTURE_ROOT, flexwegSource, sitemapPaths } from "./testing/fixture";

interface DocusaurusItem {
  type: string;
  label: string;
  href?: string;
  docId?: string;
  collapsed?: boolean;
  collapsible?: boolean;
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

function simplifyDocusaurus(items: DocusaurusItem[]): unknown[] {
  return items.map((it) =>
    it.type === "category"
      ? { type: "category", label: it.label, href: it.href, collapsed: it.collapsed, collapsible: it.collapsible, items: simplifyDocusaurus(it.items ?? []) }
      : { type: "link", label: it.label, href: it.href, docId: it.docId },
  );
}

describe("buildProjectModel — pilot golden tests", () => {
  const model = buildProjectModel(flexwegSource(), { version: "current", locale: "en" });

  it("produces exactly the sitemap routes", () => {
    const expected = sitemapPaths().filter((p) => p !== "/search").sort();
    const actual = model.routes.filter((r) => r.kind !== "notFound" && !r.noIndex).map((r) => r.path).sort();
    expect(actual).toEqual(expected);
    expect(model.warnings).toEqual([]);
  });

  it("resolves the sidebar exactly like Docusaurus", () => {
    const expected = JSON.parse(readFileSync(resolve(FIXTURE_ROOT, "../flexweg-docs.sidebar.json"), "utf8")) as Record<string, DocusaurusItem[]>;
    expect(simplify(model.sidebars.docsSidebar)).toEqual(simplifyDocusaurus(expected.docsSidebar));
  });

  it("titles, ids, descriptions and sidebar membership match the Docusaurus metadata", () => {
    const meta = JSON.parse(readFileSync(resolve(FIXTURE_ROOT, "../flexweg-docs.docs.json"), "utf8")) as Record<string, { id: string; title: string; description: string; sidebar?: string }>;
    expect(model.docs.map((d) => d.docId).sort()).toEqual(Object.keys(meta).sort());
    let descriptionMatches = 0;
    for (const [id, m] of Object.entries(meta)) {
      const doc = model.docsById.get(id)!;
      expect(doc.title, id).toBe(m.title);
      expect(doc.sidebarId, id).toBe(m.sidebar);
      if (doc.description === m.description) descriptionMatches++;
    }
    expect(descriptionMatches).toBe(Object.keys(meta).length);
  });

  it("pagination and breadcrumbs match the built pages", () => {
    const at = (p: string) => model.docs.find((d) => d.permalink === p)!;
    expect(at("/core-concepts/architecture").prev).toEqual({ title: "Core concepts", permalink: "/core-concepts" });
    expect(at("/core-concepts/architecture").next).toEqual({ title: "Publish your first page", permalink: "/core-concepts/first-page" });
    expect(at("/").prev).toBeUndefined();
    expect(at("/").next).toEqual({ title: "Core concepts", permalink: "/core-concepts" });
    expect(at("/flexweg-cms").prev).toEqual({ title: "Firebase setup", permalink: "/firebase-setup" });
    expect(at("/flexweg-cms").next).toEqual({ title: "Get started", permalink: "/flexweg-cms/get-started" });
    expect(at("/firebase-setup").prev).toEqual({ title: "Notion with Firebase", permalink: "/use-cases/notion-with-firebase" });
    expect(at("/firebase-setup").next).toEqual({ title: "Welcome", permalink: "/flexweg-cms" });
    expect(at("/flexweg-cms/extend/plugins/built-in/core-seo").prev?.permalink).toBe("/flexweg-cms/extend/plugins/enabling-and-configuring");
    expect(at("/flexweg-cms/extend/plugins/uninstalling").next).toEqual({ title: "Develop", permalink: "/flexweg-cms/develop" });
    expect(at("/flexweg-cms/extend/plugins/must-use/overview").breadcrumbs).toEqual([
      { label: "Flexweg CMS", href: "/flexweg-cms" },
      { label: "Themes & plugins", href: "/flexweg-cms/extend" },
      { label: "Plugins", href: "/flexweg-cms/extend/plugins" },
      { label: "Must-use plugins", href: "/flexweg-cms/extend/plugins/must-use" },
      { label: "Overview" },
    ]);
    expect(at("/flexweg-cms").breadcrumbs).toEqual([{ label: "Flexweg CMS", href: "/flexweg-cms" }]);
    const gi = model.generatedIndexes.find((g) => g.permalink === "/core-concepts")!;
    expect(gi.prev).toEqual({ title: "Introduction", permalink: "/" });
    expect(gi.next).toEqual({ title: "Site architecture", permalink: "/core-concepts/architecture" });
    expect(gi.breadcrumbs).toEqual([{ label: "Core concepts", href: "/core-concepts" }]);
    const ref = model.generatedIndexes.find((g) => g.permalink === "/flexweg-cms/develop/reference")!;
    expect(ref.prev).toEqual({ title: "Runtime API reference", permalink: "/flexweg-cms/develop/api-reference/runtime-api-quick" });
    expect(ref.next).toEqual({ title: "Firestore data model", permalink: "/flexweg-cms/develop/reference/firestore-data-model" });
    expect(model.generatedIndexes.find((g) => g.permalink === "/use-cases")!.title).toBe("Use cases & tutorials");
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
  const base = flexwegSource();
  return { ...base, docs: [], categories: [], sidebars: [], ...over };
}

function doc(path: string, fm: Record<string, unknown> = {}, body = "", extra: Record<string, unknown> = {}) {
  return { id: `current:en:${path}`, version: "current", locale: "en", path, format: "md" as const, frontMatter: fm, body, createdAt: 0, updatedAt: 0, ...extra };
}

describe("buildProjectModel — rules", () => {
  it("handles versions, locales, routeBasePath and translation fallback", () => {
    const src = miniSource({
      site: { ...flexwegSource().site, baseUrl: "/base/", docs: { routeBasePath: "docs" }, i18n: { defaultLocale: "en", locales: ["en", "fr"] } },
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
        site: { ...flexwegSource().site, blog: { enabled: true, routeBasePath: "blog", postsPerPage: 1 } },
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
