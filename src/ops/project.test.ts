import { describe, expect, it } from "vitest";
import { deleteCategory, listCategories, setCategory } from "./categories";
import { createDoc, getDoc, updateDoc } from "./docs";
import { addLocale, listLocales, removeLocale, saveTranslation, translationStatus, updateLocale } from "./locales";
import { getProject } from "./project";
import { getResolvedSidebars, getSidebars, setSidebars } from "./sidebars";
import { createVersion, deleteVersion, listVersions, updateVersion } from "./versions";
import { getSiteConfig, updateSiteConfig } from "./site";
import { addRedirect, listRedirects, removeRedirect } from "./redirects";
import { getStats } from "./stats";
import { seedProject } from "./seed";
import { setupTestDocs } from "./testing";

describe("versions", () => {
  it("snapshots current docs, categories and sidebars; URLs follow Docusaurus", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await expect(createVersion(t.as("editor"), "1.0")).rejects.toMatchObject({ code: "forbidden" });
    const { version, docs } = await createVersion(t.ctx, "1.0", { label: "v1" });
    expect(docs).toBe(5);
    expect(version).toMatchObject({ name: "1.0", label: "v1", path: "" });
    expect(listVersions(t.ctx).map((v) => [v.name, v.path])).toEqual([["current", "next"], ["1.0", ""]]);
    expect(getProject(t.ctx, { version: "1.0" }).docsById.get("getting-started/installation")!.permalink).toBe("/docs/getting-started/installation");
    expect(getProject(t.ctx).docsById.get("getting-started/installation")!.permalink).toBe("/docs/next/getting-started/installation");
    expect(listCategories(t.ctx, { version: "1.0" }).length).toBe(2);
    expect(getSidebars(t.ctx, "1.0").sidebars).toEqual(getSidebars(t.ctx).sidebars);
    await createVersion(t.ctx, "2.0");
    expect(listVersions(t.ctx).map((v) => v.name)).toEqual(["current", "2.0", "1.0"]);
    await expect(createVersion(t.ctx, "2.0")).rejects.toMatchObject({ code: "conflict" });
    await expect(createVersion(t.ctx, "current")).rejects.toMatchObject({ code: "validation" });
    await updateVersion(t.ctx, "current", { label: "Dev" });
    expect(listVersions(t.ctx)[0].label).toBe("Dev");
    expect(await deleteVersion(t.ctx, "1.0")).toEqual({ deletedDocs: 5 });
    expect(listVersions(t.ctx).map((v) => v.name)).toEqual(["current", "2.0"]);
  });
});

describe("locales & translations", () => {
  it("adds a locale, saves translations, detects staleness", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await addLocale(t.ctx, { code: "fr", label: "Français" });
    expect(getSiteConfig(t.ctx).i18n.locales).toEqual(["en", "fr"]);
    await expect(addLocale(t.ctx, { code: "not a code", label: "x" })).rejects.toMatchObject({ code: "validation" });
    expect(translationStatus(t.ctx, "fr").every((s) => s.status === "missing")).toBe(true);
    const tr = await saveTranslation(t.ctx, { source: "getting-started/installation", locale: "fr", title: "Installation (FR)", body: "Bonjour" });
    expect(tr).toMatchObject({ locale: "fr", permalink: "/fr/docs/getting-started/installation", title: "Installation (FR)" });
    expect(tr.page.translatedFrom?.locale).toBe("en");
    expect(translationStatus(t.ctx, "fr").find((s) => s.docId === "getting-started/installation")!.status).toBe("upToDate");
    await updateDoc(t.ctx, "getting-started/installation", { body: "Changed source" });
    expect(translationStatus(t.ctx, "fr").find((s) => s.docId === "getting-started/installation")!.status).toBe("stale");
    const fr = getProject(t.ctx, { locale: "fr" });
    expect(fr.docsById.get("getting-started/installation")!.translationStale).toBe(true);
    expect(fr.docsById.get("intro")!.fallback).toBe(true);
    expect(getDoc(t.ctx, "intro", { locale: "fr" }).resolved.fallback).toBe(true);
    await expect(updateDoc(t.ctx, "intro", { body: "x" }, { locale: "fr" })).rejects.toMatchObject({ code: "validation" });
    await updateLocale(t.ctx, "fr", { direction: "ltr" });
    expect(listLocales(t.ctx).find((l) => l.code === "fr")!.direction).toBe("ltr");
    expect(await removeLocale(t.ctx, "fr")).toEqual({ deletedDocs: 1 });
    await expect(removeLocale(t.ctx, "en")).rejects.toMatchObject({ code: "validation" });
  });
});

describe("categories, sidebars, site, redirects, stats", () => {
  it("categories", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await setCategory(t.ctx, { dir: "tutorial", label: "Learn", link: { type: "generated-index", slug: "/learn" } });
    expect(getProject(t.ctx).generatedIndexes.map((g) => g.permalink)).toContain("/docs/learn");
    await expect(setCategory(t.ctx, { dir: "tutorial", link: { type: "doc", id: "nope" } })).rejects.toMatchObject({ code: "validation" });
    await setCategory(t.ctx, { dir: "tutorial", position: null as never });
    expect(listCategories(t.ctx).find((c) => c.dir === "tutorial")!.position).toBeUndefined();
    await deleteCategory(t.ctx, "tutorial");
    await expect(deleteCategory(t.ctx, "tutorial")).rejects.toMatchObject({ code: "notFound" });
  });

  it("sidebars", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await expect(setSidebars(t.ctx, "current", { main: ["intro", "nope"] })).rejects.toMatchObject({ code: "validation" });
    await setSidebars(t.ctx, "current", { main: ["intro", { type: "category", label: "Start", items: ["getting-started/installation"] }] });
    expect(getResolvedSidebars(t.ctx).main.map((i) => i.type)).toEqual(["doc", "category"]);
  });

  it("site config", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const site = await updateSiteConfig(t.ctx, { title: "New", url: "https://x.dev/", baseUrl: "docs", docs: { editUrl: "https://e/" } });
    expect(site).toMatchObject({ title: "New", url: "https://x.dev", baseUrl: "/docs/", docs: { routeBasePath: "docs", editUrl: "https://e/" } });
    await expect(updateSiteConfig(t.ctx, { url: "nope" })).rejects.toMatchObject({ code: "validation" });
    await expect(updateSiteConfig(t.as("editor"), { title: "x" })).rejects.toMatchObject({ code: "forbidden" });
    await expect(updateSiteConfig(t.ctx, { i18n: { defaultLocale: "fr", locales: ["fr"] } })).rejects.toMatchObject({ code: "validation" });
    const reset = await updateSiteConfig(t.ctx, { tagline: null });
    expect(reset.tagline).toBe("");
    expect(getProject(t.ctx).docsById.get("intro")!.editUrl).toBe("https://e/docs/intro.md");
  });

  it("redirects and stats", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await addRedirect(t.ctx, { from: "/old/", to: "/docs/getting-started/installation" });
    expect(listRedirects(t.ctx).map((r) => r.from)).toEqual(["/old"]);
    expect(getProject(t.ctx).routes.find((r) => r.kind === "redirect")).toMatchObject({ path: "/old", ref: "/docs/getting-started/installation" });
    await expect(addRedirect(t.ctx, { from: "/docs/getting-started/installation", to: "/x" })).rejects.toMatchObject({ code: "conflict" });
    await expect(addRedirect(t.ctx, { from: "nope", to: "/x" })).rejects.toMatchObject({ code: "validation" });
    await removeRedirect(t.ctx, "/old");
    expect(listRedirects(t.ctx)).toEqual([]);
    expect(getStats(t.ctx)).toMatchObject({ docs: 5, versions: 1, locales: 1 });
    await expect(seedProject(t.ctx, { template: "starter" })).rejects.toMatchObject({ code: "conflict" });
  });

  it("starter template builds a clean model", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const m = getProject(t.ctx);
    expect(m.warnings).toEqual([]);
    expect(m.routes.map((r) => r.path)).toEqual(expect.arrayContaining(["/docs", "/docs/category/getting-started", "/docs/getting-started/installation", "/docs/tutorial/first-page", "/404"]));
    const created = await createDoc(t.ctx, { path: "x.md", body: "# From H1" });
    expect(created.title).toBe("From H1");
  });
});
