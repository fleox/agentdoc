import { describe, expect, it } from "vitest";
import type { DocSummary } from "../../ops/contract";
import { buildTree, filterTree } from "./tree";

const doc = (path: string, pos?: number, draft = false): DocSummary => ({
  storeId: `current:en:${path}`,
  docId: path.replace(/\.mdx?$/, ""),
  version: "current",
  locale: "en",
  path,
  filePath: `docs/${path}`,
  permalink: `/docs/${path}`,
  title: path,
  sidebarLabel: path,
  sidebarPosition: pos,
  draft,
  unlisted: false,
  updatedAt: 0,
  words: 0,
});

describe("docs tree", () => {
  it("nests folders, uses category labels and orders by position then name", () => {
    const tree = buildTree([doc("intro.md", 1), doc("guides/b.md"), doc("guides/a.md"), doc("guides/z.md", 1), doc("api/x.md")], [
      { id: "c:en:guides", version: "current", locale: "en", dir: "guides", label: "Guides", position: 2 },
    ]);
    expect(tree.map((n) => (n.kind === "dir" ? n.label : n.doc.path))).toEqual(["intro.md", "Guides", "api"]);
    const guides = tree[1];
    expect(guides.kind === "dir" && guides.children.map((c) => (c.kind === "doc" ? c.doc.path : ""))).toEqual(["guides/z.md", "guides/a.md", "guides/b.md"]);
  });
  it("filters docs and prunes empty folders", () => {
    const tree = buildTree([doc("a.md", 1, true), doc("g/b.md")], []);
    expect(filterTree(tree, (d) => d.draft).map((n) => n.key)).toEqual(["doc:current:en:a.md"]);
  });
});
