import { describe, expect, it } from "vitest";
import { createBlogPost, getBlogPost, updateBlogPost } from "./blog";
import { createPage, getPage, updatePage } from "./pages";
import { getDoc, moveDoc, reorderDocs } from "./docs";
import { getProject } from "./project";
import { importDocusaurus } from "./importExport";
import { updateSiteConfig } from "./site";
import { listUsers } from "./users";
import { setupTestDocs } from "./testing";

describe("additions", () => {
  it("moveDoc dryRun writes nothing", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const before = t.store.list("docs");
    const res = await moveDoc(t.ctx, "getting-started/deployment", "ops/deploy.md", { dryRun: true });
    expect(res.to.permalink).toBe("/docs/ops/deploy");
    expect(res.rewritten.length).toBe(1);
    expect(t.store.list("docs")).toEqual(before);
    expect(getDoc(t.ctx, "getting-started/deployment").path).toBe("getting-started/deployment.md");
  });

  it("reorderDocs mixes doc and folder paths (docs-relative)", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await reorderDocs(t.ctx, "", ["getting-started/", "tutorial", "intro.md"]);
    expect(getProject(t.ctx).sidebars.docs.map((i) => (i as { label: string }).label)).toEqual(["Getting started", "Tutorial", "Introduction"]);
  });

  it("replaceFrontMatter on blog posts and pages; route refs; users", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await updateSiteConfig(t.ctx, { blog: { enabled: true } });
    await createBlogPost(t.ctx, { slug: "a", title: "A", body: "x", tags: ["t"] });
    await updateBlogPost(t.ctx, "a", { frontMatter: { title: "B" }, replaceFrontMatter: true });
    expect(getBlogPost(t.ctx, "a").frontMatter).toEqual({ title: "B" });
    await createPage(t.ctx, { path: "p.md", title: "P", body: "", frontMatter: { description: "d" } });
    await updatePage(t.ctx, "p", { frontMatter: { title: "Q" }, replaceFrontMatter: true });
    expect(getPage(t.ctx, "p").frontMatter).toEqual({ title: "Q" });
    const routes = getProject(t.ctx).routes;
    expect(routes.find((r) => r.kind === "blogPost")!.ref).toBe("en:2024-06-15-a.md");
    expect(routes.find((r) => r.kind === "page")!.ref).toBe("en:p.md");
    expect(listUsers(t.ctx).map((u) => u.role).sort()).toEqual(["admin", "editor", "viewer"]);
    await expect(Promise.resolve().then(() => listUsers(t.as({ id: "x", email: "x", name: "x", role: "viewer", disabled: true })))).rejects.toMatchObject({ code: "forbidden" });
  });

  it("imports an evaluated (JSON) config with absolute paths", async () => {
    const t = await setupTestDocs();
    const files = new Map<string, string | Uint8Array>([["content/a.md", "# A"], ["content/b.md", "# B"], ["sidebars.js", "module.exports = { s: ['b', 'a'] };"]]);
    const config = {
      title: "Ev",
      url: "https://ev.dev",
      baseUrl: "/",
      presets: [["classic", { docs: { path: "/home/me/site/content", sidebarPath: "/home/me/site/sidebars.js", routeBasePath: "/" }, blog: false, theme: { customCss: "/home/me/site/src/css/custom.css" } }]],
      themes: ["/home/me/site/node_modules/@easyops-cn/docusaurus-search-local/dist/server/index.js"],
      themeConfig: { navbar: { title: "Ev", items: [] }, prism: { additionalLanguages: ["bash"] } },
    };
    const report = await importDocusaurus(t.ctx, files, { evaluated: { config } });
    expect(report.docs).toBe(2);
    const m = getProject(t.ctx);
    expect(m.sidebars.s.map((i) => (i as { href: string }).href)).toEqual(["/b", "/a"]);
  });
});

describe("navbar dropdowns", () => {
  it("the first version and the second locale add their dropdown once", async () => {
    const { createVersion } = await import("./versions");
    const { addLocale } = await import("./locales");
    const { getSiteConfig } = await import("./site");
    const t = await setupTestDocs({ fixture: "starter" });
    const types = () => getSiteConfig(t.ctx).navbar.items.map((i) => i.type ?? "default");
    const before = types();
    await createVersion(t.ctx, "1.0");
    expect(types()).toEqual([...before, "docsVersionDropdown"]);
    await createVersion(t.ctx, "2.0");
    await addLocale(t.ctx, { code: "fr", label: "Français" });
    await addLocale(t.ctx, { code: "de", label: "Deutsch" });
    expect(types()).toEqual([...before, "docsVersionDropdown", "localeDropdown"]);
    expect(getSiteConfig(t.ctx).i18n.locales).toEqual(["en", "fr", "de"]);
    expect(getSiteConfig(t.ctx).navbar.items.at(-1)).toEqual({ type: "localeDropdown", position: "right" });
  });

  it("can be opted out of", async () => {
    const { createVersion } = await import("./versions");
    const { addLocale } = await import("./locales");
    const { getSiteConfig } = await import("./site");
    const t = await setupTestDocs({ fixture: "starter" });
    const before = getSiteConfig(t.ctx).navbar.items;
    await createVersion(t.ctx, "1.0", { navbarDropdown: false });
    await addLocale(t.ctx, { code: "fr", label: "Français", navbarDropdown: false });
    expect(getSiteConfig(t.ctx).navbar.items).toEqual(before);
  });
});

describe("lint after a version cut", () => {
  it("an absolute link from the next docs to a released version's URL is not broken", async () => {
    const { createVersion } = await import("./versions");
    const { createDoc } = await import("./docs");
    const { lintProject } = await import("./lint");
    const t = await setupTestDocs({ fixture: "starter" });
    await createDoc(t.ctx, { path: "guides/links.md", title: "Links", body: "See [install](/docs/getting-started/installation) and [nope](/docs/nope).\n" });
    await createVersion(t.ctx, "1.0");
    const broken = lintProject(t.ctx, { rules: ["broken-link"] }).issues.map((i) => i.message);
    expect(broken).toEqual(["Broken link: /docs/nope."]);
  });
});
