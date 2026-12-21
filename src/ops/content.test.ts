import { describe, expect, it } from "vitest";
import { assetUsage, deleteAsset, getAssetBytes, listAssets, uploadAsset } from "./assets";
import { createBlogPost, deleteAuthor, deleteBlogPost, getBlogPost, listAuthors, listBlogPosts, setAuthor, updateBlogPost } from "./blog";
import { createDoc } from "./docs";
import { createPage, deletePage, getPage, listPages, updatePage } from "./pages";
import { getProject } from "./project";
import { updateSiteConfig } from "./site";
import { lintProject, LINT_RULES } from "./lint";
import { addLocale, saveTranslation } from "./locales";
import { updateDoc } from "./docs";
import { setupTestDocs } from "./testing";

describe("blog & authors", () => {
  it("CRUD", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await updateSiteConfig(t.ctx, { blog: { enabled: true } });
    await setAuthor(t.ctx, { id: "ada", name: "Ada", title: "Writer" });
    await expect(createBlogPost(t.ctx, { slug: "hello", title: "Hello", body: "Hi", authors: ["bob"] })).rejects.toMatchObject({ code: "validation" });
    const post = await createBlogPost(t.ctx, { slug: "hello", title: "Hello", body: "Hi\n<!-- truncate -->\nMore", authors: ["ada"], tags: ["news"] });
    expect(post.path).toBe("2024-06-15-hello.md");
    await expect(createBlogPost(t.ctx, { slug: "hello", title: "Hello", body: "" })).rejects.toMatchObject({ code: "conflict" });
    expect(getBlogPost(t.ctx, "hello").id).toBe(post.id);
    expect(getBlogPost(t.ctx, "2024/06/15/hello").id).toBe(post.id);
    await updateBlogPost(t.ctx, "hello", { frontMatter: { description: "D" } });
    expect(listBlogPosts(t.ctx)[0].frontMatter.description).toBe("D");
    const m = getProject(t.ctx);
    expect(m.routes.filter((r) => r.kind === "blogPost").map((r) => r.path)).toEqual(["/blog/2024/06/15/hello"]);
    expect(m.blog![0].authors[0]).toMatchObject({ name: "Ada", title: "Writer" });
    await expect(deleteAuthor(t.ctx, "ada")).rejects.toMatchObject({ code: "conflict" });
    await deleteBlogPost(t.ctx, "hello");
    await deleteAuthor(t.ctx, "ada");
    expect(listAuthors(t.ctx)).toEqual([]);
  });
});

describe("pages", () => {
  it("CRUD", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const p = await createPage(t.ctx, { path: "about", title: "About", body: "Us" });
    expect(p.path).toBe("about.md");
    expect(getPage(t.ctx, "/about").id).toBe(p.id);
    await updatePage(t.ctx, "about", { body: "We" });
    expect(listPages(t.ctx)[0].body).toBe("We");
    expect(getProject(t.ctx).routes.find((r) => r.kind === "page")!.path).toBe("/about");
    await deletePage(t.ctx, "about");
    expect(listPages(t.ctx)).toEqual([]);
  });
});

describe("assets", () => {
  it("upload, usage, delete", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await expect(uploadAsset(t.ctx, { path: "../x.png", bytes: new Uint8Array([1]) })).rejects.toMatchObject({ code: "validation" });
    await expect(uploadAsset(t.ctx, { path: "src/x.png", bytes: new Uint8Array([1]) })).rejects.toMatchObject({ code: "validation" });
    const a = await uploadAsset(t.ctx, { path: "static/img/logo.png", bytes: new Uint8Array([1, 2, 3]) });
    expect(a).toMatchObject({ mime: "image/png", size: 3 });
    const b = await uploadAsset(t.ctx, { path: "docs/tutorial/img/shot.png", bytes: new Uint8Array([4]) });
    expect(await getAssetBytes(t.ctx, "static/img/logo.png")).toEqual(new Uint8Array([1, 2, 3]));
    expect(await getAssetBytes(t.ctx, b.id)).toEqual(new Uint8Array([4]));
    await createDoc(t.ctx, { path: "tutorial/pics.md", body: "![logo](/img/logo.png) ![shot](./img/shot.png)" });
    expect(assetUsage(t.ctx, "static/img/logo.png").map((u) => u.storeId)).toEqual(["current:en:tutorial/pics.md"]);
    expect(assetUsage(t.ctx, b.id).length).toBe(1);
    await expect(deleteAsset(t.ctx, a.id)).rejects.toMatchObject({ code: "conflict" });
    await deleteAsset(t.ctx, a.id, { force: true });
    expect(listAssets(t.ctx).map((x) => x.path)).toEqual(["docs/tutorial/img/shot.png"]);
    expect(lintProject(t.ctx, { rules: ["missing-image"] }).issues).toEqual([expect.objectContaining({ rule: "missing-image", file: "docs/tutorial/pics.md", line: 1 })]);
  });
});

describe("lint", () => {
  it("starter is clean", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const r = lintProject(t.ctx);
    expect(r.issues.filter((i) => i.severity !== "info")).toEqual([]);
    expect(r.stats.docs).toBe(5);
  });

  it("reports every rule with file and line", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await updateSiteConfig(t.ctx, { styleGuide: { forbiddenTerms: [{ term: "simply", replacement: "just" }], maxTitleLength: 20, requireDescription: true, staleAfterDays: 30 } });
    await createDoc(t.ctx, {
      path: "bad.mdx",
      title: "Installation",
      frontMatter: { description: "x" },
      body: "import X from './x';\n\nSimply [broken](nope.md) and [anchor](intro.md#nope) and [route](/docs/missing).\n\n<Custom />\n\n![img](./missing.png)\n\n[fixable](deploymen.md)",
    });
    await createDoc(t.ctx, { path: "very-long-title.md", title: "A title that is far too long for the guide", frontMatter: { description: "y" } });
    t.clock.now += 40 * 86_400_000;
    await t.store.write([{ op: "set", collection: "sidebars", doc: { id: "current", version: "current", sidebars: { docs: ["intro"] } } }]);
    await addLocale(t.ctx, { code: "fr", label: "FR" });
    await saveTranslation(t.ctx, { source: "intro", locale: "fr", body: "Bonjour" });
    await updateDoc(t.ctx, "intro", { body: "changed" });
    const r = lintProject(t.ctx, { all: true });
    const rules = new Set(r.issues.map((i) => i.rule));
    for (const rule of ["broken-link", "broken-anchor", "missing-image", "orphan-page", "duplicate-title", "unsupported-mdx", "stale-translation", "missing-translation", "stale-page", "style"]) expect(rules, rule).toContain(rule);
    const broken = r.issues.find((i) => i.rule === "broken-link" && i.message.includes("nope.md"))!;
    expect(broken).toMatchObject({ file: "docs/bad.mdx", line: 7 });
    expect(r.issues.find((i) => i.message.includes("Simply") || i.message.includes("simply"))!.fix?.patch).toEqual({ find: "Simply", replace: "just" });
    expect(LINT_RULES.map((x) => x.id)).toEqual(expect.arrayContaining([...rules]));
    expect(lintProject(t.ctx, { rules: ["style"], minSeverity: "error" }).issues).toEqual([]);
  });

  it("front matter and duplicate routes", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await t.store.write([
      { op: "set", collection: "docs", doc: { id: "current:en:fm.md", version: "current", locale: "en", path: "fm.md", format: "md", frontMatter: { sidebar_position: "x" }, body: "", createdAt: 0, updatedAt: 0, frontMatterError: { message: "bad yaml", line: 3 } } },
      { op: "set", collection: "docs", doc: { id: "current:en:dup.md", version: "current", locale: "en", path: "dup.md", format: "md", frontMatter: { slug: "/" }, body: "", createdAt: 0, updatedAt: 0 } },
    ]);
    const r = lintProject(t.ctx, { rules: ["front-matter", "duplicate-route"] });
    expect(r.issues.map((i) => [i.rule, i.file, i.line])).toEqual(expect.arrayContaining([["front-matter", "docs/fm.md", 3], ["front-matter", "docs/fm.md", 2], ["duplicate-route", "docs/dup.md", undefined]]));
  });

  it("raw HTML ids are anchors; multi-line literal JSX attributes are supported", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await createDoc(t.ctx, {
      path: "vpn.mdx",
      title: "VPN",
      frontMatter: { description: "v" },
      body: [
        "[vpn ressources](#vpn_ressources) [old](#old-name) [box](#box) [missing](#nope) [code](#in-code)",
        "",
        '<a id="vpn_ressources"></a>',
        '<a name="old-name"></a>',
        '<div id="box">x</div>',
        '`<a id="in-code"></a>`',
        "",
        '<Tabs defaultValue="light" values={[',
        "  {label: 'NSN-Light', value: 'light'},",
        "  {label: 'NSN-Premium', value: 'premium'},",
        "]}>",
        "",
        '<TabItem value="light">',
        "",
        "content",
        "",
        "</TabItem>",
        '<TabItem value="premium">',
        "",
        "more",
        "",
        "</TabItem>",
        "</Tabs>",
      ].join("\n"),
    });
    await createDoc(t.ctx, { path: "links-to-vpn.md", title: "Links", frontMatter: { description: "l" }, body: "[cross](vpn.mdx#vpn_ressources) [cross box](./vpn.mdx#box) [cross missing](vpn.mdx#gone)" });
    const r = lintProject(t.ctx, { rules: ["broken-anchor", "unsupported-mdx"] });
    expect(r.issues.map((i) => `${i.rule} ${i.file} ${i.message}`).sort()).toEqual([
      "broken-anchor docs/links-to-vpn.md Anchor #gone not found in docs/vpn.mdx.",
      "broken-anchor docs/vpn.mdx Anchor #in-code not found in docs/vpn.mdx.",
      "broken-anchor docs/vpn.mdx Anchor #nope not found in docs/vpn.mdx.",
    ]);
  });

  it("sample lint has no broken links Docusaurus would not report", async () => {
    const t = await setupTestDocs({ fixture: "sample" });
    const r = lintProject(t.ctx, { rules: ["broken-link", "duplicate-route", "front-matter", "orphan-page"] });
    expect(r.issues.filter((i) => i.rule !== "broken-link")).toEqual([]);
    // Docusaurus builds the sample with onBrokenLinks / onBrokenMarkdownLinks: "throw".
    expect(r.issues.filter((i) => i.rule === "broken-link").map((i) => i.message)).toEqual([]);
    // Everything else lint finds is what AgentDoc's safe MDX does not evaluate.
    const all = lintProject(t.ctx);
    expect(all.issues.map((i) => `${i.rule} ${i.file}:${i.line}`).sort()).toEqual([
      "unsupported-mdx docs/06-authoring/jsx-components.mdx:22",
      "unsupported-mdx docs/06-authoring/jsx-components.mdx:6",
      "unsupported-mdx docs/06-authoring/raw-html.md:19",
    ]);
  });
});
