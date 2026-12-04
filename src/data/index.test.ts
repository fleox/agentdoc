import { afterEach, describe, expect, it } from "vitest";
import { createDataStore, getDataStore, listBackends, registerBackend, resetDataStore, setDataStore, createMemoryStore } from "./index";
import { registerStorageConnector } from "../shared/storage/registry";
import { createMemoryConnector } from "../shared/storage/connectors/memory";
import { setRuntimeConfigOverride, type RuntimeConfig } from "../lib/runtimeConfig";

afterEach(() => {
  setRuntimeConfigOverride(undefined);
  resetDataStore();
});

describe("data store registry", () => {
  it("registers built-ins and lazy stubs", () => {
    expect(listBackends().sort()).toEqual(["docs-fs", "journal", "local", "memory"]);
  });

  it("builds a journal store over a registered connector with explicit secrets", async () => {
    const conn = createMemoryConnector({ id: "test-mem" });
    registerStorageConnector(conn);
    const config: RuntimeConfig = { backend: "journal", journal: { connectorId: "test-mem", settings: {}, root: "docs", encrypted: false } };
    const store = await createDataStore(config, {});
    expect(store.kind).toBe("journal");
    await store.ready();
    await store.write([{ op: "set", collection: "users", doc: { id: "u1" } }]);
    expect([...conn.files.keys()].some((k) => k.startsWith("docs/journal/"))).toBe(true);
  });

  it("docs-fs is registered lazily", async () => {
    // Loaded on demand; the memory connector is not in the storage registry.
    await expect(createDataStore({ backend: "docs-fs", connector: "memory", settings: {} })).rejects.toThrow(/Unknown storage/);
  });

  it("journal: missing connector secrets on this browser → no identity (access screen)", async () => {
    const config: RuntimeConfig = { backend: "journal", journal: { connectorId: "s3", settings: { bucket: "b", region: "auto", endpoint: "https://x.r2.cloudflarestorage.com" }, root: "docs", encrypted: true } };
    expect(await (await createDataStore(config, {})).identity()).toBeNull();
    const withKeys = await createDataStore(config, { secrets: { accessKeyId: "a", secretAccessKey: "s" } });
    expect((await withKeys.identity())?.role).toBe("admin");
  });

  it("getDataStore follows the runtime config; setDataStore overrides", async () => {
    await expect(getDataStore()).rejects.toThrow(/not configured/);
    registerBackend("memory", () => createMemoryStore());
    const config = { backend: "memory" } as unknown as RuntimeConfig;
    setRuntimeConfigOverride(config);
    const a = await getDataStore();
    expect(await getDataStore()).toBe(a);
    const b = createMemoryStore();
    setDataStore(b, config);
    expect(await getDataStore()).toBe(b);
  });
});
