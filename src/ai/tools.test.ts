import type { OpsContext } from "../ops/context";
import type { DocDetails, PublishTarget } from "../ops/contract";

// The catalog's shape (what MCP / the assistant / `tools list` expose) and
// the input checking of callTool. Handlers are tested against fake ops
// (vi.mock) so these tests don't depend on the engine's implementation.

const calls: Record<string, unknown[]> = {};
const record = (name: string) => (...args: unknown[]) => {
  calls[name] = args;
};

function fakeDetails(): DocDetails {
  return {
    storeId: "current:en:guides/install.md",
    docId: "guides/install",
    version: "current",
    locale: "en",
    path: "guides/install.md",
    filePath: "docs/guides/install.md",
    permalink: "/docs/guides/install",
    title: "Install",
    sidebarLabel: "Install",
    draft: false,
    unlisted: false,
    updatedAt: 0,
    words: 3,
    page: { id: "current:en:guides/install.md", version: "current", locale: "en", path: "guides/install.md", format: "md", frontMatter: { title: "Install" }, body: "## Steps\n\nRun it.", createdAt: 0, updatedAt: 0 },
    resolved: {
      storeId: "current:en:guides/install.md",
      docId: "guides/install",
      version: "current",
      locale: "en",
      path: "guides/install.md",
      filePath: "docs/guides/install.md",
      permalink: "/docs/guides/install",
      title: "Install",
      sidebarLabel: "Install",
      breadcrumbs: [{ label: "Guides" }, { label: "Install" }],
      toc: [{ id: "steps", text: "Steps", level: 2 }],
      tags: [],
      draft: false,
      unlisted: false,
      sidebarId: "docs",
    },
    inboundLinks: [{ storeId: "current:en:intro.md", title: "Intro", count: 1 }],
  };
}

vi.mock("../ops/docs", () => ({
  getDoc: (...a: unknown[]) => (record("getDoc")(...a), fakeDetails()),
  listDocs: () => [],
  createDoc: async (...a: unknown[]) => (record("createDoc")(...a), fakeDetails()),
  updateDoc: async (...a: unknown[]) => (record("updateDoc")(...a), fakeDetails()),
  deleteDoc: async () => ({ storeId: "x" }),
  moveDoc: async (...a: unknown[]) => (record("moveDoc")(...a), { from: {}, to: {}, rewritten: [] }),
  reorderDocs: async () => ({ updated: 0 }),
  searchDocs: () => [],
}));
vi.mock("../ops/lint", () => ({
  lintProject: () => ({ issues: [{ rule: "broken-link", severity: "error", message: "x" }], stats: { docs: 1, errors: 1, warnings: 0, infos: 0 } }),
}));
vi.mock("../ops/site", () => ({
  getSiteConfig: () => ({ baseUrl: "/", i18n: { defaultLocale: "en", locales: ["en"] } }),
  updateSiteConfig: async (_ctx: unknown, patch: unknown) => patch,
}));
vi.mock("../ops/publish", () => ({
  buildSite: async (...a: unknown[]) => (
    record("buildSite")(...a),
    { files: new Map<string, string>([["docs/guides/install/index.html", "<h1>Install</h1>"]]), routes: [{ path: "/docs/guides/install", kind: "doc", locale: "en" }], warnings: [] }
  ),
  publishSite: async (_ctx: unknown, _target: unknown, opts: { dryRun?: boolean }) => (
    record("publishSite")(_ctx, _target, opts),
    { plan: { upload: ["index.html"], skip: 3, delete: [] }, uploaded: opts.dryRun ? 0 : 1, skipped: 3, deleted: 0, failedDeletes: [], dryRun: !!opts.dryRun, warnings: [] }
  ),
}));

const { AI_TOOLS, callTool, checkToolInput, findTool, listAiTools, registerAiTool, routeFileCandidates, setPublishTargetResolver } = await import("./tools");

const ctx = { store: {}, user: null, now: () => 0 } as unknown as OpsContext;

const EXPECTED = [
  "get_site_config", "update_site_config", "get_stats", "list_docs", "get_doc", "search_docs", "create_doc", "update_doc", "move_doc", "delete_doc", "reorder_docs",
  "list_categories", "set_category", "get_sidebars", "set_sidebars", "list_versions", "create_version", "list_locales", "translation_status", "save_translation",
  "list_blog_posts", "create_blog_post", "update_blog_post", "list_pages", "create_page", "update_page", "list_assets", "list_redirects", "add_redirect",
  "lint_docs", "build_preview", "publish_site",
  "get_appearance", "set_appearance", "apply_appearance_preset", "list_extensions", "set_extension_enabled",
];

describe("AI tool catalog", () => {
  it("declares every tool once, with a schema the model can follow", () => {
    expect(AI_TOOLS.map((t) => t.name).sort()).toEqual([...EXPECTED].sort());
    for (const t of AI_TOOLS) {
      expect(t.name).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(t.description.length).toBeGreaterThan(40);
      expect(t.inputSchema.type).toBe("object");
      for (const key of t.inputSchema.required ?? []) expect(Object.keys(t.inputSchema.properties ?? {})).toContain(key);
    }
    const writes = AI_TOOLS.filter((t) => t.mutating).map((t) => t.name);
    expect(writes).toEqual(expect.arrayContaining(["create_doc", "update_doc", "move_doc", "delete_doc", "publish_site", "save_translation", "set_sidebars"]));
    expect(writes).not.toContain("get_doc");
    expect(writes).not.toContain("build_preview");
  });

  it("checks and coerces inputs", async () => {
    expect(checkToolInput({ type: "object", properties: { n: { type: "integer" }, b: { type: "boolean" } } }, { n: "5", b: "true" }, "x")).toEqual({ n: 5, b: true });
    expect(() => checkToolInput({ type: "object", properties: { s: { type: "string", enum: ["a"] } } }, { s: "b" }, "x")).toThrow(/must be one of/);
    await expect(callTool(ctx, "get_doc", {})).rejects.toMatchObject({ code: "validation", message: expect.stringContaining('"ref"') });
    await expect(callTool(ctx, "get_doc", [])).rejects.toMatchObject({ code: "validation" });
    await expect(callTool(ctx, "nope", {})).rejects.toMatchObject({ code: "notFound" });
    await expect(callTool(ctx, "lint_docs", { all: 3 })).rejects.toMatchObject({ code: "validation" });
  });

  it("returns front matter, body, headings and inbound links from get_doc", async () => {
    const doc = (await callTool(ctx, "get_doc", { ref: "guides/install", locale: "en" })) as Record<string, unknown>;
    expect(calls.getDoc?.slice(1)).toEqual(["guides/install", { locale: "en" }]);
    expect(doc).toMatchObject({ ref: "guides/install", permalink: "/docs/guides/install", frontMatter: { title: "Install" }, body: expect.stringContaining("## Steps"), headings: [{ level: 2, text: "Steps", id: "steps" }], inboundLinks: [{ count: 1 }] });
    const created = (await callTool(ctx, "create_doc", { path: "guides/install.md", title: "Install", body: "x" })) as Record<string, unknown>;
    expect(calls.createDoc?.[1]).toEqual({ path: "guides/install.md", title: "Install", body: "x" });
    expect(created.body).toBeUndefined();
    await callTool(ctx, "move_doc", { ref: "a", newPath: "b.md", rewriteLinks: "false" });
    expect(calls.moveDoc?.slice(1)).toEqual(["a", "b.md", { rewriteLinks: false }]);
  });

  it("renders one route for build_preview", async () => {
    const r = (await callTool(ctx, "build_preview", { ref: "guides/install" })) as { html: string; file: string };
    expect(calls.buildSite?.[1]).toEqual({ only: ["/docs/guides/install"] });
    expect(r).toMatchObject({ file: "docs/guides/install/index.html", html: "<h1>Install</h1>" });
    expect(routeFileCandidates("/docs/a/", "/docs/")).toEqual(["docs/a/index.html", "docs/a.html", "a/index.html", "a.html"]);
    expect(routeFileCandidates("/", "/")).toEqual(["index.html"]);
  });

  it("publishes only with confirm, after lint, through the installed target", async () => {
    await expect(callTool(ctx, "publish_site", {})).rejects.toMatchObject({ code: "invalid" });
    const target: PublishTarget = { id: "memory", siteUrl: "https://docs.example.com", uploadMany: async () => undefined, deleteMany: async () => ({ failed: [] }) };
    setPublishTargetResolver(() => target);
    try {
      const plan = (await callTool(ctx, "publish_site", {})) as Record<string, unknown>;
      expect(plan).toMatchObject({ needsConfirmation: true, dryRun: true, plan: { upload: 1, unchanged: 3 }, lintErrors: 1 });
      await expect(callTool(ctx, "publish_site", { confirm: true })).rejects.toMatchObject({ code: "validation" });
      const done = (await callTool(ctx, "publish_site", { confirm: true, allowLintErrors: true })) as Record<string, unknown>;
      expect(done).toMatchObject({ dryRun: false, uploaded: 1, siteUrl: "https://docs.example.com" });
      expect(done.needsConfirmation).toBeUndefined();
    } finally {
      setPublishTargetResolver(null);
    }
  });

  it("registers extension tools", async () => {
    const off = registerAiTool({ name: "ext_hello", description: "Says hello to the caller, for tests.", inputSchema: { type: "object", properties: {} }, mutating: false, handler: () => "hi" });
    expect(findTool("ext_hello")).toBeTruthy();
    expect(listAiTools().at(-1)?.name).toBe("ext_hello");
    expect(await callTool(ctx, "ext_hello", {})).toBe("hi");
    expect(() => registerAiTool({ name: "get_doc", description: "dup", inputSchema: { type: "object" }, mutating: false, handler: () => null })).toThrow(/already exists/);
    off();
    expect(findTool("ext_hello")).toBeUndefined();
  });
});
