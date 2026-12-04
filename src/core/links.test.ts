import { describe, expect, it } from "vitest";
import { buildProjectModel, type ProjectSource } from "./project";
import { inboundLinks, resolveDocLink, rewriteDocLinksToPermalinks, rewriteLinksForMove } from "./links";
import { FLEXWEG_SITE } from "./testing/fixture";

const page = (path: string, body = "", fm: Record<string, unknown> = {}) => ({ id: `current:en:${path}`, version: "current", locale: "en", path, format: "md" as const, frontMatter: fm, body, createdAt: 0, updatedAt: 0 });

const source: ProjectSource = {
  site: { ...FLEXWEG_SITE, baseUrl: "/b/", docs: { routeBasePath: "docs" } },
  docs: [
    page("intro.md", "# Intro\n\n## Section A\n\nSee [guide](guides/install.md#step-1), [missing](nope.md), [abs](/docs/guides/install) and [rel](guides/install).\n\n![logo](/img/logo.png) ![local](./img/x.png)"),
    page("guides/install.md", "## Step 1\n\nBack to [intro](../intro.md#section-a) or [bad anchor](../intro.md#zzz) or [root](intro.md)."),
  ],
  categories: [],
  sidebars: [],
  versions: [],
  locales: [],
  blog: [],
  authors: [],
  pages: [],
  redirects: [],
};

describe("resolveDocLink", () => {
  const model = buildProjectModel(source, { version: "current", locale: "en" });
  const intro = model.docsById.get("intro")!;
  const install = model.docsById.get("guides/install")!;

  it("resolves .md links relative to the file then the docs root", () => {
    expect(resolveDocLink(model, intro, "guides/install.md#step-1")).toMatchObject({ href: "/b/docs/guides/install#step-1", broken: false, kind: "doc", anchor: "step-1" });
    expect(resolveDocLink(model, install, "../intro.md")).toMatchObject({ href: "/b/docs/intro", broken: false });
    expect(resolveDocLink(model, install, "intro.md")).toMatchObject({ href: "/b/docs/intro", broken: false });
    expect(resolveDocLink(model, intro, "nope.md")).toMatchObject({ broken: true });
    expect(resolveDocLink(model, install, "../intro.md#zzz").anchorMissing).toBe(true);
  });

  it("checks routes, anchors and assets", () => {
    expect(resolveDocLink(model, intro, "/docs/guides/install").broken).toBe(false);
    expect(resolveDocLink(model, intro, "/b/docs/guides/install/").broken).toBe(false);
    expect(resolveDocLink(model, intro, "guides/install").broken).toBe(false);
    expect(resolveDocLink(model, intro, "/docs/nothing").broken).toBe(true);
    expect(resolveDocLink(model, intro, "#section-a")).toMatchObject({ kind: "anchor", broken: false });
    expect(resolveDocLink(model, intro, "#nope").anchorMissing).toBe(true);
    expect(resolveDocLink(model, intro, "https://x.y")).toMatchObject({ kind: "external", broken: false });
    const assetExists = (p: string) => p === "static/img/logo.png";
    expect(resolveDocLink(model, intro, "/img/logo.png", { assetExists })).toMatchObject({ kind: "asset", assetPath: "static/img/logo.png", broken: false });
    expect(resolveDocLink(model, intro, "./img/x.png", { assetExists })).toMatchObject({ assetPath: "docs/img/x.png", broken: true });
  });

  it("rewrites .md links to permalinks and lists inbound links", () => {
    const out = rewriteDocLinksToPermalinks(model, intro, model.bodies!.get(intro.storeId)!);
    expect(out.body).toContain("[guide](/b/docs/guides/install#step-1)");
    expect(out.broken).toEqual(["nope.md"]);
    expect(inboundLinks(model, intro)).toEqual([{ doc: install, count: 3 }]);
  });
});

describe("rewriteLinksForMove", () => {
  const existing = new Set(["intro.md", "guides/install.md", "guides/other.md"]);
  it("follows the moved doc from other docs", () => {
    const r = rewriteLinksForMove("[a](./install.md#x) [b](other.md) [c](/docs/guides/install)", { docPath: "guides/other.md", movedFrom: "guides/install.md", movedTo: "setup/install.md", existing, oldPermalink: "/docs/guides/install", newPermalink: "/docs/setup/install" });
    expect(r.body).toBe("[a](../setup/install.md#x) [b](other.md) [c](/docs/setup/install)");
    expect(r.count).toBe(2);
  });

  it("re-bases the relative links of the moved doc itself", () => {
    const r = rewriteLinksForMove("[i](../intro.md) [o](other.md) [root](intro.md) ![p](./img/p.png)", { docPath: "guides/install.md", newDocPath: "a/b/install.md", movedFrom: "guides/install.md", movedTo: "a/b/install.md", existing });
    expect(r.body).toBe("[i](../../intro.md) [o](../../guides/other.md) [root](intro.md) ![p](../../guides/img/p.png)");
  });
});
