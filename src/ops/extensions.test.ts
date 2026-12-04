import { callTool } from "../ai/tools";
import { setExtensionSync } from "../extensions/assets";
import { effectiveTheme } from "../extensions/publish";
import { fakePackage } from "../extensions/testing";
import { getTheme } from "../themes";
import { applyAppearancePreset, getAppearance, resetAppearance, setAppearance, setAppearanceImage } from "./appearance";
import { getExtensionPackage, installExtension, listExtensions, selectTheme, setExtensionEnabled, uninstallExtension } from "./extensions";
import { getModuleConfig, listModules, setModuleConfig } from "./modules";
import { buildSite } from "./publish";
import { setupTestDocs } from "./testing";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

beforeEach(() => setExtensionSync(null));

describe("extension ops", () => {
  it("installs, upgrades, enables, disables, exports and uninstalls (admins only)", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await expect(installExtension(t.as("editor"), fakePackage("my-module"))).rejects.toMatchObject({ code: "forbidden" });
    const r = await installExtension(t.admin, fakePackage("my-module"));
    expect(r).toMatchObject({ id: "my-module", mode: "install", enabled: true, warnings: [] });
    const up = await installExtension(t.admin, fakePackage("my-module", { version: "1.1.0" }));
    expect(up).toMatchObject({ mode: "upgrade", previousVersion: "1.0.0" });
    await expect(installExtension(t.admin, fakePackage("my-module", { kind: "theme", version: "2.0.0" }))).rejects.toMatchObject({ code: "conflict" });
    await expect(installExtension(t.admin, fakePackage("bad-module", { apiVersion: "9.0.0" }))).rejects.toMatchObject({ code: "invalid" });
    expect((await setExtensionEnabled(t.admin, "my-module", false)).enabled).toBe(false);
    expect(listExtensions(t.as("viewer"))).toHaveLength(1);
    expect(getExtensionPackage(t.admin, "my-module").manifest.version).toBe("1.1.0");
    expect(listModules(t.admin)).toMatchObject([{ id: "my-module", enabled: false, hasConfig: false }]);
    await uninstallExtension(t.admin, "my-module");
    expect(listExtensions(t.admin)).toEqual([]);
    await expect(setExtensionEnabled(t.admin, "my-module", true)).rejects.toMatchObject({ code: "notFound" });
  });

  it("selects themes (built-in or enabled theme extensions)", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    expect(await selectTheme(t.admin, "minimal")).toEqual({ theme: "minimal", previous: "default" });
    await installExtension(t.admin, fakePackage("my-theme", { kind: "theme" }), { enabled: false });
    await expect(selectTheme(t.admin, "my-theme")).rejects.toMatchObject({ code: "invalid" });
    await setExtensionEnabled(t.admin, "my-theme", true);
    await selectTheme(t.admin, "my-theme");
    expect(listExtensions(t.admin)[0]).toMatchObject({ id: "my-theme", selected: true });
    // Not loaded in this process → the build falls back with a warning.
    const site = await buildSite(t.admin, { only: ["/docs/intro"] });
    expect(site.warnings.some((w) => /Theme "my-theme" is not available/.test(w))).toBe(true);
  });

  it("module config: JSON, no secrets, modules.write", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await setModuleConfig(t.admin, "feedback", { question: "Q?" });
    expect(getModuleConfig(t.as("viewer"), "feedback")).toEqual({ question: "Q?" });
    await expect(setModuleConfig(t.as("editor"), "feedback", {})).rejects.toMatchObject({ code: "forbidden" });
    await expect(setModuleConfig(t.admin, "feedback", { apiToken: "abc" })).rejects.toThrow(/secret/);
    await setModuleConfig(t.admin, "feedback", null);
    expect(getModuleConfig(t.admin, "feedback")).toBeUndefined();
  });
});

describe("appearance ops", () => {
  it("sets, presets, images and reset; one doc config/appearance", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    expect(getAppearance(t.admin).explicit).toEqual({});
    await expect(setAppearance(t.as("editor"), { accent: "#000000" })).rejects.toMatchObject({ code: "forbidden" });
    await expect(setAppearance(t.admin, { accent: "red" })).rejects.toMatchObject({ code: "validation" });
    const a = await setAppearance(t.admin, { accent: "#0F766E", radius: "lg" });
    expect(a.explicit).toEqual({ accent: "#0f766e", radius: "lg", preset: "custom" });
    await setAppearanceImage(t.admin, "logo", PNG);
    const p = await applyAppearancePreset(t.admin, "editorial");
    expect(p.explicit).toMatchObject({ preset: "editorial", headingFont: "fraunces", logo: PNG });
    expect(p.explicit.radius).toBe("sm");
    const r = await resetAppearance(t.admin);
    expect(r.explicit).toEqual({ logo: PNG });
    await resetAppearance(t.admin, { branding: true });
    expect(t.store.get("config", "appearance")).toBeUndefined();
  });

  it("publishes the appearance: CSS variables, Google font link, logo / favicon files", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const before = await buildSite(t.admin);
    expect(effectiveTheme(getTheme("default"), {})).toBe(getTheme("default"));
    await setAppearance(t.admin, { accent: "#7c3aed", font: "inter", logo: PNG, favicon: PNG });
    const after = await buildSite(t.admin);
    const css = String(after.files.get("theme-assets/default.css"));
    expect(css.startsWith(String(before.files.get("theme-assets/default.css")))).toBe(true);
    expect(css).toContain("--ad-primary: #7c3aed");
    const home = [...after.files.entries()].find(([p]) => p === "docs/intro/index.html")?.[1] ?? [...after.files.entries()].find(([p]) => p.endsWith("index.html"))![1];
    expect(String(home)).toContain("fonts.googleapis.com/css2?family=Inter");
    const brand = [...after.files.keys()].filter((p) => p.startsWith("theme-assets/brand/"));
    expect(brand).toHaveLength(2);
    expect(String(home)).toContain(brand.find((b) => b.includes("logo"))!);
    expect(after.files.get(brand[0])).toBeInstanceOf(Uint8Array);
  });

  it("AI tools: get / set / preset / list / enable", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    const got = (await callTool(t.admin, "get_appearance", {})) as { presets: unknown[]; theme: string };
    expect(got.theme).toBe("default");
    expect(got.presets.length).toBeGreaterThan(3);
    await callTool(t.admin, "set_appearance", { patch: { accent: "#123456" } });
    expect(getAppearance(t.admin).explicit.accent).toBe("#123456");
    await expect(callTool(t.admin, "set_appearance", { patch: { logo: PNG } })).rejects.toThrow();
    await callTool(t.admin, "apply_appearance_preset", { preset: "ocean" });
    expect(getAppearance(t.admin).explicit.preset).toBe("ocean");
    await installExtension(t.admin, fakePackage("my-theme", { kind: "theme" }));
    expect(await callTool(t.admin, "list_extensions", { kind: "theme" })).toMatchObject([{ id: "my-theme", enabled: true, selected: false }]);
    expect(await callTool(t.admin, "set_extension_enabled", { id: "my-theme", enabled: true, select: true })).toMatchObject({ selected: true });
    expect(await callTool(t.admin, "set_extension_enabled", { id: "default", enabled: true, select: true })).toMatchObject({ theme: "default" });
  });
});
