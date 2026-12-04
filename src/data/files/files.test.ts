import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createMemoryConnector } from "../../shared/storage/connectors/memory";
import { createJournalStore } from "../journal/journalStore";
import { createLocalStore } from "../local";
import { createMemoryStore } from "../memory";
import { fileStoreOf } from "./index";

const SECRET = new TextEncoder().encode("INTERNAL RUNBOOK — Ada Lovelace — 1815-12-10 — very private");

describe("file stores", () => {
  it("journal: encrypts blobs with the dataset key; nothing in plaintext on the connector", async () => {
    const conn = createMemoryConnector();
    const store = createJournalStore({ connector: conn, root: "docs", passphrase: "correct horse", iterations: 1000 });
    await store.ready();
    const files = fileStoreOf(store);
    await files.put("f1", SECRET, { name: "runbook.txt", mime: "text/plain" });
    const raw = conn.files.get("docs/files/f1.bin")!;
    expect(raw).toBeDefined();
    expect(new TextDecoder().decode(raw.slice(0, 8))).toBe("ADOCENC1");
    for (const bytes of conn.files.values()) expect(Buffer.from(bytes).includes(Buffer.from("Lovelace"))).toBe(false);
    expect(new TextDecoder().decode((await files.get("f1"))!)).toContain("Ada Lovelace");
    expect(await files.list!()).toEqual(["f1"]);
    // Another client with the passphrase reads it; a wrong one can't.
    const other = createJournalStore({ connector: conn, root: "docs", passphrase: "correct horse" });
    await other.ready();
    expect((await fileStoreOf(other).get("f1"))!.length).toBe(SECRET.length);
    const wrong = createJournalStore({ connector: conn, root: "docs", passphrase: "nope" });
    await expect(fileStoreOf(wrong).get("f1")).rejects.toThrow();
    await files.delete("f1");
    await files.delete("f1");
    expect(await files.get("f1")).toBeNull();
    expect(() => files.put("../x", SECRET)).rejects.toThrow(/Invalid file id/);
  });

  it("journal: plain bytes for an unencrypted dataset", async () => {
    const conn = createMemoryConnector();
    const store = createJournalStore({ connector: conn, root: "", encrypted: false });
    await store.ready();
    await fileStoreOf(store).put("f2", SECRET);
    expect(Buffer.from(conn.files.get("files/f2.bin")!).equals(Buffer.from(SECRET))).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(conn.files.get("keyinfo.json")!))).toMatchObject({ encrypted: false });
  });

  it("memory and local (IndexedDB) stores", async () => {
    for (const store of [createMemoryStore(), createLocalStore({ dbName: "t-docs", filesDbName: "t-files" })]) {
      await store.ready();
      const files = fileStoreOf(store);
      await files.putMany!([
        { id: "a", bytes: SECRET },
        { id: "a_t", bytes: new Uint8Array([1, 2, 3]) },
      ]);
      expect((await files.get("a"))!.length).toBe(SECRET.length);
      expect(await files.list!()).toEqual(["a", "a_t"]);
      await files.delete("a");
      expect(await files.get("a")).toBeNull();
    }
  });
});
