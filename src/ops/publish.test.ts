import { describe, expect, it } from "vitest";
import { createOpsContext, OpsError } from "./context";
import { buildSite, publishSite } from "./publish";
import { smallStore } from "../publish/testing";
import { connectorPublishTarget, memoryPublishTarget } from "../publish/target";
import { createMemoryConnector } from "../shared/storage/connectors/memory";
import type { BatchOp, StorageConnector } from "../shared/storage/types";
import type { DocUser, PublishState } from "../core/types";
import { plugins } from "../core/pluginRegistry";

async function setup(user: DocUser | null = null) {
  const store = await smallStore();
  let now = 1_000;
  const ctx = createOpsContext(store, user, { now: () => now++ });
  return { store, ctx };
}

const state = (ctx: Awaited<ReturnType<typeof setup>>["ctx"]) => ctx.store.get("config", "publish-state") as unknown as PublishState;

describe("buildSite", () => {
  it("builds from the store, assets included", async () => {
    const { ctx } = await setup();
    const build = await buildSite(ctx);
    expect(build.files.has("docs/next/intro/index.html")).toBe(true);
    expect(build.files.get("img/logo.svg")).toBeInstanceOf(Uint8Array);
    expect(build.routes.some((r) => r.kind === "doc")).toBe(true);
  });
  it("`only` builds a preview without loading assets", async () => {
    const { ctx } = await setup();
    const build = await buildSite(ctx, { only: ["/docs/next/intro"] });
    expect(build.files.has("img/logo.svg")).toBe(false);
    expect(build.files.has("docs/next/intro/index.html")).toBe(true);
  });
});

describe("publishSite", () => {
  it("uploads everything first, then nothing when unchanged (hash skip)", async () => {
    const { ctx } = await setup();
    const target = memoryPublishTarget();
    const first = await publishSite(ctx, target);
    expect(first.uploaded).toBeGreaterThan(50);
    expect(first.skipped).toBe(0);
    expect(target.uploadCalls).toBe(Math.ceil(first.uploaded / 50));
    expect(Object.keys(state(ctx).files).length).toBe(first.uploaded);
    expect(state(ctx).lastPublishedAt).toBeGreaterThan(0);

    const second = await publishSite(ctx, target);
    expect(second.uploaded).toBe(0);
    expect(second.plan.upload).toEqual([]);
    expect(second.skipped).toBe(first.uploaded);
  });

  it("re-uploads only changed files and deletes stale ones", async () => {
    const { ctx, store } = await setup();
    const target = memoryPublishTarget();
    await publishSite(ctx, target);
    const page = store.get("pages", "en:about.md")!;
    await store.write([{ op: "delete", collection: "pages", id: page.id }]);
    const doc = store.get("docs", "current:en:guides/configure.md")!;
    await store.write([{ op: "set", collection: "docs", doc: { ...doc, body: "## Options\n\nChanged." } }]);
    const report = await publishSite(ctx, target);
    expect(report.plan.delete).toContain("about/index.html");
    expect(report.deleted).toBeGreaterThan(0);
    expect(target.files.has("about/index.html")).toBe(false);
    expect(report.plan.upload).toContain("docs/next/guides/configure/index.html");
    expect(report.plan.upload).not.toContain("img/logo.svg");
    expect(state(ctx).files["about/index.html"]).toBeUndefined();
  });

  it("dryRun returns the plan and touches nothing", async () => {
    const { ctx } = await setup();
    const target = memoryPublishTarget();
    const report = await publishSite(ctx, target, { dryRun: true });
    expect(report.dryRun).toBe(true);
    expect(report.plan.upload.length).toBeGreaterThan(0);
    expect(report.uploaded).toBe(0);
    expect(target.files.size).toBe(0);
    expect(state(ctx)).toBeUndefined();
  });

  it("force re-uploads everything", async () => {
    const { ctx } = await setup();
    const target = memoryPublishTarget();
    const first = await publishSite(ctx, target);
    const forced = await publishSite(ctx, target, { force: true });
    expect(forced.uploaded).toBe(first.uploaded);
  });

  it("keeps failed deletes pending and retries them", async () => {
    const { ctx, store } = await setup();
    const target = memoryPublishTarget();
    await publishSite(ctx, target);
    await store.write([{ op: "delete", collection: "pages", id: "en:about.md" }]);
    target.failDelete = (p) => p === "about/index.html";
    const r1 = await publishSite(ctx, target);
    expect(r1.failedDeletes).toContain("about/index.html");
    expect(state(ctx).pendingDeletes).toContain("about/index.html");
    target.failDelete = undefined;
    const r2 = await publishSite(ctx, target);
    expect(r2.plan.delete).toContain("about/index.html");
    expect(target.files.has("about/index.html")).toBe(false);
    expect(state(ctx).pendingDeletes).toBeUndefined();
  });

  it("partial builds never delete and keep other hashes", async () => {
    const { ctx } = await setup();
    const target = memoryPublishTarget();
    const full = await publishSite(ctx, target);
    const partial = await publishSite(ctx, target, { locales: ["en"], versions: ["current"] });
    expect(partial.plan.delete).toEqual([]);
    expect(Object.keys(state(ctx).files).length).toBe(full.uploaded);
  });

  it("an interrupted upload records what made it", async () => {
    const { ctx } = await setup();
    const target = memoryPublishTarget();
    let n = 0;
    target.failUpload = () => ++n > 60;
    await expect(publishSite(ctx, target)).rejects.toBeInstanceOf(OpsError);
    const recorded = Object.keys(state(ctx).files).length;
    expect(recorded).toBe(50);
    target.failUpload = undefined;
    const retry = await publishSite(ctx, target);
    expect(retry.skipped).toBe(50);
  });

  it("emits site.published and requires the publish permission", async () => {
    const seen: unknown[] = [];
    const off = plugins.addAction("site.published", (_ctx, payload) => {
      seen.push(payload);
    });
    const { ctx } = await setup();
    await publishSite(ctx, memoryPublishTarget());
    off();
    expect(seen).toHaveLength(1);
    const viewer = await setup({ id: "v", email: "v@x", name: "V", role: "viewer" });
    await expect(publishSite(viewer.ctx, memoryPublishTarget())).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("connectorPublishTarget", () => {
  it("writes and deletes on a files connector", async () => {
    const { ctx } = await setup();
    const connector = createMemoryConnector();
    const target = connectorPublishTarget(connector, { siteUrl: "https://docs.acme.test" });
    const report = await publishSite(ctx, target, { only: ["/docs/next/intro"] });
    expect(report.siteUrl).toBe("https://docs.acme.test");
    expect(connector.files.has("docs/next/intro/index.html")).toBe(true);
    await target.deleteMany(["docs/next/intro/index.html"]);
    expect(connector.files.has("docs/next/intro/index.html")).toBe(false);
  });

  it("stages everything into ONE commitBatch on git connectors", async () => {
    const { ctx, store } = await setup();
    const batches: BatchOp[][] = [];
    const git: StorageConnector = {
      ...createMemoryConnector({ id: "github" }),
      model: "commit",
      async commitBatch(ops) {
        batches.push(ops);
      },
    };
    const target = connectorPublishTarget(git, { prefix: "site" });
    await publishSite(ctx, target);
    expect(batches).toHaveLength(1);
    expect(batches[0].some((op) => op.type === "put" && op.path === "site/docs/next/intro/index.html")).toBe(true);
    const bin = batches[0].find((op) => op.type === "put" && op.path === "site/img/logo.svg");
    expect(bin && bin.type === "put" && bin.encoding).toBe("base64");
    await store.write([{ op: "delete", collection: "pages", id: "en:about.md" }]);
    await publishSite(ctx, target);
    expect(batches).toHaveLength(2);
    expect(batches[1].some((op) => op.type === "delete" && op.path === "site/about/index.html")).toBe(true);
  });
});

describe("renderPreview", () => {
  it("renders unsaved edits of a doc with inlined theme assets", async () => {
    const { ctx } = await setup();
    const { renderPreview } = await import("./publish");
    const r = await renderPreview(ctx, { doc: { storeId: "current:en:guides/configure.md", body: "## Fresh heading\n\nUnsaved **text**." } });
    expect(r.path).toBe("/docs/next/guides/configure");
    expect(r.html).toContain("Unsaved <strong>text</strong>");
    expect(r.html).toContain("<style>");
    expect(r.html).not.toContain('href="/theme-assets/default.css"');
    const draft = await renderPreview(ctx, { doc: { storeId: "current:en:secret.md" } });
    expect(draft.html).toContain("Draft.");
  });
});
