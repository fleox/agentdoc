import { describe, expect, it } from "vitest";
import { createPluginRegistry } from "../core/pluginRegistry";
import type { DocPage, DocUser } from "../core/types";
import { createMemoryStore } from "../data/memory";
import { assertCan, can, createOpsContext, emit, OpsError, PERMISSIONS } from "./context";

const user = (role: DocUser["role"], disabled = false): DocUser => ({ id: role, email: `${role}@x.io`, name: role, role, disabled });

describe("permissions", () => {
  it("admin > editor > viewer", () => {
    expect(can(user("admin"), "settings.write")).toBe(true);
    expect(can(user("editor"), "settings.write")).toBe(false);
    expect(can(user("editor"), "docs.write")).toBe(true);
    expect(can(user("editor"), "publish")).toBe(true);
    expect(can(user("editor"), "assets.write")).toBe(true);
    expect(can(user("editor"), "versions.write")).toBe(false);
    expect(can(user("viewer"), "docs.read")).toBe(true);
    expect(can(user("viewer"), "docs.write")).toBe(false);
    expect(can(user("viewer"), "publish")).toBe(false);
    for (const a of PERMISSIONS.viewer) expect(PERMISSIONS.editor.has(a)).toBe(true);
    for (const a of PERMISSIONS.editor) expect(PERMISSIONS.admin.has(a)).toBe(true);
  });

  it("system context can do everything, disabled users nothing", () => {
    expect(can(null, "modules.write")).toBe(true);
    expect(can(user("admin", true), "docs.read")).toBe(false);
  });

  it("assertCan throws a forbidden OpsError", () => {
    expect(() => assertCan({ user: user("viewer") }, "docs.write")).toThrow(OpsError);
    try {
      assertCan({ user: user("viewer") }, "docs.write");
    } catch (e) {
      expect((e as OpsError).code).toBe("forbidden");
    }
  });

  it("emit goes to the context's registry", async () => {
    const plugins = createPluginRegistry();
    const seen: string[] = [];
    plugins.addAction("doc.created", (_ctx, p) => void seen.push(p.doc.path));
    const ctx = createOpsContext(createMemoryStore(), null, { plugins, now: () => 1 });
    const doc: DocPage = { id: "current:en:a.md", version: "current", locale: "en", path: "a.md", format: "md", frontMatter: {}, body: "", createdAt: 0, updatedAt: 0 };
    await emit(ctx, "doc.created", { doc });
    expect(seen).toEqual(["a.md"]);
  });
});
