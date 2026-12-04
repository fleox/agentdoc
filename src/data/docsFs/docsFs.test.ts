import { describe, expect, it } from "vitest";
import { createMemoryConnector, readMemoryText, type MemoryConnector } from "../../shared/storage/connectors/memory";
import { readFixtureFiles } from "../../core/testing/fixture";
import { filesToSnapshot, snapshotToFiles, locateFile, isAssetPath } from "./layout";
import { createDocsFsStoreFromConnector } from "./index";
import { DocConflictError, type StoredDoc } from "../types";

function connectorWith(files: Map<string, string | Uint8Array>, prefix = ""): MemoryConnector {
  const c = createMemoryConnector();
  for (const [p, content] of files) c.files.set(prefix + p, typeof content === "string" ? new TextEncoder().encode(content) : content);
  return c;
}

function snapshotOfConnector(c: MemoryConnector): Map<string, string> {
  return new Map([...c.files].map(([p, b]) => [p, new TextDecoder().decode(b)]));
}

describe("layout", () => {
  it("locates files", () => {
    expect(locateFile("docs/a/b.md")).toMatchObject({ kind: "doc", version: "current", locale: null, rel: "a/b.md" });
    expect(locateFile("versioned_docs/version-1.0/x.mdx")).toMatchObject({ kind: "doc", version: "1.0", rel: "x.mdx" });
    expect(locateFile("i18n/fr/docusaurus-plugin-content-docs/version-2/x.md")).toMatchObject({ kind: "doc", version: "2", locale: "fr" });
    expect(locateFile("i18n/fr/docusaurus-plugin-content-docs/current/a/_category_.yml")).toMatchObject({ kind: "category", dir: "a", file: "_category_.yml" });
    expect(locateFile("versioned_sidebars/version-1.0-sidebars.json")).toMatchObject({ kind: "sidebars", version: "1.0" });
    expect(locateFile("blog/2024-01-01-x.md")).toMatchObject({ kind: "blog" });
    expect(locateFile("src/pages/index.js").kind).toBe("ignored");
    expect(locateFile("docusaurus.config.ts").kind).toBe("ignored");
    expect(isAssetPath("static/img/a.png")).toBe(true);
    expect(isAssetPath("docs/img/a.png")).toBe(true);
    expect(isAssetPath("docs/_partial.md")).toBe(false);
  });

  it("round-trips a full project", () => {
    const files = new Map<string, string | Uint8Array>([
      ["agentdoc.config.json", JSON.stringify({ title: "T", i18n: { defaultLocale: "en", locales: ["en", "fr"] }, versions: { "1.0": { label: "v1" }, current: { label: "Dev" } }, locales: [{ code: "fr", label: "Français" }] }, null, 2) + "\n"],
      ["versions.json", '[\n  "1.0"\n]\n'],
      ["sidebars.json", '{\n  "s": ["intro"]\n}\n'],
      ["versioned_sidebars/version-1.0-sidebars.json", '{"s":["intro"]}'],
      ["docs/intro.md", "---\ntitle: Intro\n---\nHello"],
      ["docs/guide/_category_.yml", "label: Guide # c\nposition: 2\ncustom: x\n"],
      ["versioned_docs/version-1.0/intro.md", "Old"],
      ["i18n/fr/docusaurus-plugin-content-docs/current/intro.md", "Bonjour"],
      ["i18n/fr/code.json", '{"a":{"message":"b"}}'],
      ["blog/2024-01-01-hi.md", "---\ntitle: Hi\n---\nPost"],
      ["blog/authors.yml", "ada:\n  name: Ada\n"],
      ["src/pages/about.md", "# About"],
      ["static/img/a.png", new Uint8Array([1, 2, 3])],
      [".agentdoc/redirects.json", '[{"from":"/old","to":"/new","createdAt":1}]'],
      [".agentdoc/translations.json", '{"current:fr:intro.md":{"locale":"en","hash":"abc"}}'],
      [".agentdoc/config/modules.json", '{"x":true}'],
    ]);
    const { snapshot, index, warnings } = filesToSnapshot(files);
    expect(warnings).toEqual([]);
    expect(snapshot.docs.get("current:fr:intro.md")).toMatchObject({ body: "Bonjour", translatedFrom: { locale: "en", hash: "abc" } });
    expect(snapshot.categories.get("current:en:guide")).toMatchObject({ label: "Guide", position: 2, extra: { custom: "x" } });
    expect(snapshot.versions.get("1.0")).toMatchObject({ label: "v1", position: 0 });
    expect(snapshot.versions.get("current")).toMatchObject({ label: "Dev" });
    expect(snapshot.locales.get("fr")).toMatchObject({ label: "Français" });
    expect(snapshot.assets.size).toBe(1);
    expect(snapshot.config.get("code-fr")).toMatchObject({ messages: { a: { message: "b" } } });
    const out = snapshotToFiles(snapshot, index).files;
    for (const [p, content] of files) {
      if (typeof content === "string") expect(out.get(p), p).toBe(content);
    }
    expect(out.size).toBe([...files.values()].filter((c) => typeof c === "string").length);
  });

  it("writes JSON keeping key order and YAML keeping comments", () => {
    const files = new Map<string, string | Uint8Array>([["docs/a/_category_.json", '{\n    "position": 1,\n    "label": "A"\n}\n'], ["docs/b/_category_.yml", "label: B # keep\nposition: 1\n"]]);
    const { snapshot, index } = filesToSnapshot(files);
    snapshot.categories.set("current:en:a", { ...(snapshot.categories.get("current:en:a") as StoredDoc), label: "AA" });
    snapshot.categories.set("current:en:b", { ...(snapshot.categories.get("current:en:b") as StoredDoc), position: 2 });
    const out = snapshotToFiles(snapshot, index).files;
    expect(out.get("docs/a/_category_.json")).toBe('{\n    "position": 1,\n    "label": "AA"\n}\n');
    expect(out.get("docs/b/_category_.yml")).toBe("label: B # keep\nposition: 2\n");
  });
});

describe("docs-fs store over a connector", () => {
  it("loads the sample, writes nothing back, and an edit changes exactly one file in one batch", async () => {
    const fixture = readFixtureFiles();
    const connector = connectorWith(fixture, "site/");
    const original = snapshotOfConnector(connector);
    let batches = 0;
    let puts: string[] = [];
    connector.commitBatch = async (ops) => {
      batches++;
      for (const op of ops) {
        if (op.type === "put") {
          puts.push(op.path);
          await connector.put(op);
        } else if (op.type === "delete") await connector.delete(op.path);
      }
    };
    const store = createDocsFsStoreFromConnector({ connector, root: "site" });
    await store.ready();
    const docs = store.list("docs");
    expect(docs.length).toBe(54);
    expect(store.list("categories").length).toBe(11);
    expect(store.list("assets").map((a) => a.path).sort()).toEqual(["docs/01-getting-started/img/first-widget.png", "static/img/dashboard-preview.png", "static/img/favicon.svg", "static/img/logo.svg", "static/img/widget-anatomy.svg"]);
    // The YAML category file is read too.
    expect(store.get("categories", "current:en:02-guides")).toMatchObject({ label: "Guides", position: 3, collapsed: true });
    // No-op write: nothing sent.
    await store.write([{ op: "set", collection: "docs", doc: store.get("docs", "current:en:intro.md")! }]);
    expect(batches).toBe(0);
    expect(snapshotOfConnector(connector)).toEqual(original);
    // Edit one doc.
    const intro = store.get("docs", "current:en:intro.md")!;
    await store.write([{ op: "set", collection: "docs", doc: { ...intro, frontMatter: { ...(intro.frontMatter as object), sidebar_label: "Home" } } }], { message: "Rename" });
    expect(batches).toBe(1);
    expect(puts).toEqual(["site/docs/intro.md"]);
    const text = readMemoryText(connector, "site/docs/intro.md")!;
    expect(text.startsWith("---\nid: intro\ntitle: Welcome to Acme Widgets\nsidebar_label: Home\nsidebar_position: 1\nslug: /\nkeywords: [widgets, dashboards, acme]\n---\n")).toBe(true);
    const changed = [...snapshotOfConnector(connector)].filter(([p, t]) => original.get(p) !== t).map(([p]) => p);
    expect(changed).toEqual(["site/docs/intro.md"]);
    // Delete + create in one batch.
    puts = [];
    await store.write([
      { op: "delete", collection: "docs", id: "current:en:glossary.md" },
      { op: "set", collection: "docs", doc: { id: "current:en:new.md", version: "current", locale: "en", path: "new.md", format: "md", frontMatter: { title: "New" }, body: "Hi\n", createdAt: 1, updatedAt: 1 } },
    ]);
    expect(batches).toBe(2);
    expect(connector.files.has("site/docs/glossary.md")).toBe(false);
    expect(readMemoryText(connector, "site/docs/new.md")).toBe("---\ntitle: New\n---\nHi\n");
    store.close?.();
  });

  it("picks up remote changes on refresh and rebases / rejects concurrent writes", async () => {
    const connector = connectorWith(new Map([["docs/a.md", "A"], ["docs/b.md", "B"]]));
    const store = createDocsFsStoreFromConnector({ connector, pollMode: "paths" });
    await store.ready();
    // Remote edit of b (paths fingerprint only sees added / removed files).
    connector.files.set("docs/c.md", new TextEncoder().encode("C"));
    await store.refresh();
    expect(store.get("docs", "current:en:c.md")).toMatchObject({ body: "C" });
    // Remote adds d, we edit a → rebased.
    connector.files.set("docs/d.md", new TextEncoder().encode("D"));
    const a = store.get("docs", "current:en:a.md")!;
    await store.write([{ op: "set", collection: "docs", doc: { ...a, body: "A2" } }]);
    expect(readMemoryText(connector, "docs/a.md")).toBe("A2");
    expect(readMemoryText(connector, "docs/d.md")).toBe("D");
    await store.refresh();
    expect(store.get("docs", "current:en:d.md")).toBeTruthy();
    // Remote deletes b and adds e; we edit b → conflict, rolled back.
    connector.files.delete("docs/b.md");
    connector.files.set("docs/e.md", new TextEncoder().encode("E"));
    const b = store.get("docs", "current:en:b.md")!;
    await expect(store.write([{ op: "set", collection: "docs", doc: { ...b, body: "B2" } }])).rejects.toBeInstanceOf(DocConflictError);
    expect(connector.files.has("docs/b.md")).toBe(false);
  });

  it("stores asset bytes at their project path", async () => {
    const connector = connectorWith(new Map<string, string | Uint8Array>([["docs/a.md", "A"], ["static/x.bin", new Uint8Array([9])]]));
    const store = createDocsFsStoreFromConnector({ connector });
    await store.ready();
    const [asset] = store.list("assets");
    expect(await store.files!.get(asset.id)).toEqual(new Uint8Array([9]));
    await store.files!.put("new-id", new Uint8Array([1, 2]), { name: "static/img/new.png" });
    expect(connector.files.get("static/img/new.png")).toEqual(new Uint8Array([1, 2]));
    await store.write([{ op: "delete", collection: "assets", id: asset.id }]);
    expect(connector.files.has("static/x.bin")).toBe(false);
  });
});
