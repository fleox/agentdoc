import { describe, expect, it } from "vitest";
import { OpsError } from "./context";
import { createDoc, deleteDoc, getDoc, listDocs, moveDoc, reorderDocs, resolveDocRef, searchDocs, updateDoc } from "./docs";
import { getProject } from "./project";
import { listRedirects } from "./redirects";
import { setupTestDocs } from "./testing";
import { sitemapPaths } from "../core/testing/fixture";
import type { DataStore } from "../data/types";

function countWrites(store: DataStore): { n: number; messages: string[] } {
  const counter = { n: 0, messages: [] as string[] };
  const write = store.write.bind(store);
  store.write = async (m, o) => {
    counter.n++;
    counter.messages.push(o?.message ?? "");
    return write(m, o);
  };
  return counter;
}

describe("docs ops on the pilot", () => {
  it("imports the pilot and reproduces the Docusaurus routes", async () => {
    const t = await setupTestDocs({ fixture: "flexweg" });
    expect(t.importReport).toMatchObject({ docs: 130, categories: 26, assets: 1, blog: 0 });
    expect(t.importReport!.unmodeledConfig).toEqual(expect.arrayContaining(["organizationName", "projectName", "markdown", "themes", "presets.classic.theme"]));
    const model = getProject(t.ctx);
    const actual = model.routes.filter((r) => r.kind !== "notFound").map((r) => r.path).sort();
    expect(actual).toEqual(sitemapPaths().filter((p) => p !== "/search").sort());
    expect(model.warnings).toEqual([]);
  });

  it("resolves references in every form", async () => {
    const t = await setupTestDocs({ fixture: "flexweg" });
    const byId = resolveDocRef(t.ctx, "flexweg-cms/cms-intro");
    expect(byId.path).toBe("flexweg-cms/intro.md");
    expect(resolveDocRef(t.ctx, "docs/flexweg-cms/intro.md").id).toBe(byId.id);
    expect(resolveDocRef(t.ctx, "flexweg-cms/intro.md").id).toBe(byId.id);
    expect(resolveDocRef(t.ctx, "/flexweg-cms").id).toBe(byId.id);
    expect(resolveDocRef(t.ctx, "https://documentation.flexweg.com/flexweg-cms/").id).toBe(byId.id);
    expect(resolveDocRef(t.ctx, byId.id).id).toBe(byId.id);
    expect(() => resolveDocRef(t.ctx, "nope")).toThrow(OpsError);
    const d = getDoc(t.ctx, "core-concepts/architecture");
    expect(d.inboundLinks.length).toBeGreaterThan(0);
    expect(listDocs(t.ctx, { dir: "api-reference" }).length).toBe(11);
    expect(searchDocs(t.ctx, "stripe")[0].permalink).toBe("/advanced-usage/stripe-payments");
  });
});

describe("docs CRUD", () => {
  it("creates, updates, deletes with one write each, plugin actions and permissions", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const events: string[] = [];
    t.plugins.addAction("doc.created", (_c, p) => void events.push(`created ${p.doc.path}`));
    t.plugins.addAction("doc.updated", (_c, p) => void events.push(`updated ${p.doc.path}`));
    t.plugins.addAction("doc.deleted", (_c, p) => void events.push(`deleted ${p.doc.path}`));
    const writes = countWrites(t.store);
    const editor = t.as("editor");
    await expect(createDoc(t.as("viewer"), { path: "x.md" })).rejects.toMatchObject({ code: "forbidden" });
    const created = await createDoc(editor, { path: "guides/new-page", title: "New page", body: "Hello" });
    expect(created).toMatchObject({ path: "guides/new-page.md", docId: "guides/new-page", permalink: "/docs/guides/new-page", title: "New page" });
    await expect(createDoc(editor, { path: "guides/new-page.md" })).rejects.toMatchObject({ code: "conflict" });
    await expect(createDoc(editor, { path: "../escape.md" })).rejects.toMatchObject({ code: "validation" });
    await expect(createDoc(editor, { path: "y.md", frontMatter: { sidebar_position: "1" as never } })).rejects.toMatchObject({ code: "validation" });
    await expect(createDoc(editor, { path: "other.md", frontMatter: { slug: "/guides/new-page" } })).rejects.toMatchObject({ code: "conflict" });
    const updated = await updateDoc(editor, "guides/new-page", { frontMatter: { title: "Renamed", description: "D" }, body: "Hello 2" });
    expect(updated.title).toBe("Renamed");
    expect(updated.page.updatedBy).toBe("u-editor");
    const same = await updateDoc(editor, "guides/new-page", { body: "Hello 2" });
    expect(same.title).toBe("Renamed");
    const removed = await updateDoc(editor, "guides/new-page", { frontMatter: { description: null } });
    expect(removed.page.frontMatter.description).toBeUndefined();
    await deleteDoc(editor, "guides/new-page", { redirectTo: "intro" });
    expect(listRedirects(t.ctx)).toEqual([expect.objectContaining({ from: "/docs/guides/new-page", to: "/docs" })]);
    expect(writes.n).toBe(4);
    expect(writes.messages[0]).toBe("Create doc guides/new-page.md");
    expect(events).toEqual(["created guides/new-page.md", "updated guides/new-page.md", "updated guides/new-page.md", "deleted guides/new-page.md"]);
  });

  it("moves a doc: links rewritten everywhere, redirect added, one write", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await createDoc(t.ctx, { path: "guides/a.md", title: "A", body: "See [deploy](../getting-started/deployment.md#x) and [abs](/docs/getting-started/deployment)." });
    const moved: string[] = [];
    t.plugins.addAction("doc.moved", (_c, p) => void moved.push(`${p.from} -> ${p.to}`));
    const writes = countWrites(t.store);
    const res = await moveDoc(t.ctx, "getting-started/deployment", "ops/deploy.md");
    expect(writes.n).toBe(1);
    expect(res.from.permalink).toBe("/docs/getting-started/deployment");
    expect(res.to.permalink).toBe("/docs/ops/deploy");
    expect(res.redirect).toMatchObject({ from: "/docs/getting-started/deployment", to: "/docs/ops/deploy" });
    expect(getDoc(t.ctx, "guides/a").page.body).toBe("See [deploy](../ops/deploy.md#x) and [abs](/docs/ops/deploy).");
    expect(getDoc(t.ctx, "tutorial/first-page").page.body).toContain("[Deployment](../ops/deploy.md)");
    expect(res.rewritten.map((r) => r.storeId).sort()).toEqual(["current:en:guides/a.md", "current:en:tutorial/first-page.mdx"]);
    expect(moved).toEqual(["current:en:getting-started/deployment.md -> current:en:ops/deploy.md"]);
    await expect(moveDoc(t.ctx, "ops/deploy", "intro.md")).rejects.toMatchObject({ code: "conflict" });
  });

  it("moved doc re-bases its own relative links", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await moveDoc(t.ctx, "tutorial/first-page", "deep/inside/first-page.mdx");
    expect(getDoc(t.ctx, "deep/inside/first-page").page.body).toContain("[Deployment](../../getting-started/deployment.md)");
  });

  it("reorders docs and folders", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const res = await reorderDocs(t.ctx, "getting-started", ["deployment.md", "installation.md", "configuration.md"]);
    expect(res.updated).toBe(3);
    const items = getProject(t.ctx).sidebars.docs;
    const gs = items.find((i) => i.type === "category" && i.label === "Getting started") as { items: { label: string }[] };
    expect(gs.items.map((i) => i.label)).toEqual(["Deployment", "Installation", "Configuration"]);
    await reorderDocs(t.ctx, "", ["tutorial", "intro.md", "getting-started"]);
    expect(getProject(t.ctx).sidebars.docs.map((i) => (i as { label: string }).label)).toEqual(["Tutorial", "Introduction", "Getting started"]);
    await expect(reorderDocs(t.ctx, "", ["nope"])).rejects.toMatchObject({ code: "notFound" });
  });
});
