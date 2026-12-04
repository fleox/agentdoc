import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { clearLocalStore, createLocalStore } from "./local";

describe("local (IndexedDB) store", () => {
  it("persists set / patch / delete across instances", async () => {
    const dbName = "agentdoc-test-local";
    await clearLocalStore(dbName);
    const a = createLocalStore({ dbName });
    await a.ready();
    await a.write([
      { op: "set", collection: "docs", doc: { id: "r1", fields: { name: "Ada" } } },
      { op: "set", collection: "config", doc: { id: "general", name: "Docs" } },
    ]);
    await a.write([{ op: "patch", collection: "docs", id: "r1", fields: { "fields.email": "ada@x.io" } }]);
    await a.write([{ op: "delete", collection: "config", id: "general" }]);

    const b = createLocalStore({ dbName });
    await b.ready();
    expect(b.get("docs", "r1")).toEqual({ id: "r1", fields: { name: "Ada", email: "ada@x.io" } });
    expect(b.list("config")).toEqual([]);
    expect(await b.identity()).toMatchObject({ role: "admin" });
  });
});
