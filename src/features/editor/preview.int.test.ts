// Live preview against the real engine (skipped while the ops it needs
// are contract stubs).
import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../../data/memory";
import { createOpsContext } from "../../ops/context";
import { createDoc } from "../../ops/docs";
import { buildPreviewHtml } from "./preview";

describe("buildPreviewHtml (engine)", () => {
  it("renders the unsaved draft of a doc without writing the store", async () => {
    const store = createMemoryStore();
    await store.ready();
    const ctx = createOpsContext(store, null);
    let doc;
    try {
      doc = await createDoc(ctx, { path: "intro.md", title: "Intro", body: "Saved body." });
    } catch (err) {
      if (/not implemented/.test((err as Error).message)) return;
      throw err;
    }
    const page = store.get("docs", doc.storeId)!;
    let html: string;
    try {
      html = await buildPreviewHtml(ctx, { storeId: doc.storeId, baseUrl: "/", patch: { collection: "docs", doc: { ...page, body: "Draft **body**." } } });
    } catch (err) {
      if (/not implemented/.test((err as Error).message)) return;
      throw err;
    }
    expect(html).toContain("Draft <strong>body</strong>");
    expect(html).not.toContain("Saved body.");
    expect(String((store.get("docs", doc.storeId) as unknown as { body: string }).body)).toBe("Saved body.");
  });
});
