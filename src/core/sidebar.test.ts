import { describe, expect, it } from "vitest";
import { normalizeSidebarItems, resolveSidebars, sidebarBreadcrumbs, sidebarNavigation, type SidebarDocInfo } from "./sidebar";

function d(path: string, fm: Record<string, unknown> = {}, extra: Partial<SidebarDocInfo> = {}): SidebarDocInfo {
  const id = path.replace(/\.mdx?$/, "").replace(/(^|\/)\d+-/g, "$1");
  return { docId: id, path, permalink: "/docs/" + id, title: id.split("/").pop()!, frontMatter: fm, ...extra };
}

const docs = [
  d("intro.md", { sidebar_position: 1 }),
  d("02-guides/b.md"),
  d("02-guides/a.md"),
  d("02-guides/01-z.md", {}, { numberPrefix: 1 }),
  d("02-guides/index.md", { sidebar_label: "Guides home" }),
  d("api/x.md", { sidebar_label: "X API", sidebar_position: 2 }),
  d("api/y.md", { sidebar_position: 1 }),
  d("hidden.md", { sidebar_position: 9 }, { unlisted: true }),
];

describe("resolveSidebars", () => {
  it("autogenerates with positions, number prefixes, index docs and _category_ metadata", () => {
    const r = resolveSidebars(null, {
      docs,
      categories: [{ dir: "api", label: "API", position: 3, collapsed: false, link: { type: "generated-index", description: "All APIs" } }],
      versionBase: "/docs",
    });
    expect(r.warnings).toEqual([]);
    const sb = r.sidebars.defaultSidebar;
    expect(sb.map((i) => (i as { label: string }).label)).toEqual(["intro", "Guides home", "API"]);
    const guides = sb[1] as Extract<typeof sb[number], { type: "category" }>;
    expect(guides.href).toBe("/docs/guides/index");
    expect(guides.items.map((i) => (i as { label: string }).label)).toEqual(["z", "a", "b"]);
    expect(guides.collapsed).toBe(true);
    const api = sb[2] as Extract<typeof sb[number], { type: "category" }>;
    expect(api.href).toBe("/docs/category/api");
    expect(api.collapsed).toBe(false);
    expect(api.items.map((i) => (i as { label: string }).label)).toEqual(["y", "X API"]);
    // Unlisted doc hidden from the rendered sidebar but still known internally.
    expect(JSON.stringify(sb)).not.toContain("hidden");
    expect(JSON.stringify(r.internal.defaultSidebar)).toContain("hidden");
  });

  it("supports shorthands, links, html, refs and explicit categories", () => {
    const r = resolveSidebars(
      {
        main: ["intro", { "API stuff": ["api/x", { type: "ref", id: "api/y" }] } as never, { type: "link", label: "Site", href: "https://x" }, { type: "html", value: "<hr/>" }],
        other: { Group: ["api/y"] } as never,
        empty: [{ type: "category", label: "Nothing", items: [] }, { type: "category", label: "Linked", items: [], link: { type: "doc", id: "intro" } }, "nope"],
      },
      { docs, categories: [], versionBase: "/docs", collapsed: false },
    );
    expect(r.sidebars.main.map((i) => i.type)).toEqual(["doc", "category", "link", "html"]);
    expect(r.sidebars.other[0]).toMatchObject({ type: "category", label: "Group", collapsed: false });
    expect(r.sidebars.empty).toEqual([{ type: "doc", docId: "intro", label: "Linked", href: "/docs/intro" }]);
    expect(r.warnings.some((w) => w.includes('"nope"'))).toBe(true);
    const nav = sidebarNavigation(r.internal.main);
    expect(nav.map((n) => (n.kind === "doc" ? n.docId : n.permalink))).toEqual(["intro", "api/x"]);
    expect(sidebarBreadcrumbs(r.internal.main, { docId: "api/x" })).toEqual([{ label: "API stuff" }, { label: "X API" }]);
  });

  it("non-collapsible categories are never collapsed", () => {
    const r = resolveSidebars({ s: [{ type: "category", label: "C", collapsible: false, collapsed: true, items: ["intro"] }] }, { docs, categories: [], versionBase: "/" });
    expect(r.sidebars.s[0]).toMatchObject({ collapsible: false, collapsed: false });
  });

  it("normalizes invalid input with warnings", () => {
    const w: string[] = [];
    expect(normalizeSidebarItems([42, { type: "weird" }, "ok"], w)).toEqual([{ type: "doc", id: "ok" }]);
    expect(w).toHaveLength(2);
  });
});
