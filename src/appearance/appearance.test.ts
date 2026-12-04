import { CODE_THEMES } from "./codeThemes";
import { CODE_THEME_LOADERS, loadCodeTheme } from "./codeThemeLoaders";
import { contrastRatio, generateScale } from "./color";
import { accentColors, adminAccentVars, docsAppearanceCss } from "./css";
import { googleFontsHref } from "./fonts";
import { PRESETS } from "./presets";
import { DEFAULT_APPEARANCE, explicitAppearance, resolveAppearance, validateAppearancePatch, validateImageDataUrl } from "./schema";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("appearance engine", () => {
  it("generates a scale whose 500 is the accent and picks readable steps", () => {
    expect(generateScale("#0f766e")[500]).toBe("#0f766e");
    const c = accentColors("#facc15"); // a light yellow: unreadable on white as is
    expect(contrastRatio(c.light.primary, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.dark.primary, "#18191c")).toBeGreaterThanOrEqual(4.5);
    expect(Object.keys(adminAccentVars("#2563eb"))).toHaveLength(11);
  });

  it("emits CSS for explicit values only", () => {
    expect(docsAppearanceCss({})).toBe("");
    const css = docsAppearanceCss({ accent: "#0f766e", neutral: "slate", radius: "lg", font: "inter", headingFont: "fraunces", codeTheme: "vitesse" });
    expect(css).toContain("--ad-primary: #0f766e");
    expect(css).toContain('html[data-theme="dark"]');
    expect(css).toContain("--ad-radius: 12px");
    expect(css).toContain('--ad-font: "Inter"');
    expect(css).toContain("--ad-font-heading");
    expect(css).toContain("--ad-code-bg: #ffffff");
    expect(docsAppearanceCss({ radius: "none" })).not.toContain("--ad-primary");
  });

  it("validates patches and resolves values", () => {
    expect(validateAppearancePatch({ accent: "nope", neutral: "pink", font: "comic", foo: 1 }).errors).toHaveLength(4);
    expect(validateAppearancePatch({ accent: "#ABC" }).value.accent).toBe("#aabbcc");
    expect(validateAppearancePatch({ customCss: "</style><script>" }).errors[0]).toMatch(/plain CSS/);
    expect(validateImageDataUrl(PNG)).toBeNull();
    expect(validateImageDataUrl("data:image/svg+xml;base64," + btoa('<svg onload="x()"></svg>'))).toMatch(/scripts/);
    expect(explicitAppearance({ accent: "#123456", neutral: "pink", id: "appearance" } as Record<string, unknown>)).toEqual({ accent: "#123456" });
    expect(resolveAppearance({ radius: "xl" }, { radius: "sm", accent: "#000000", logo: PNG })).toEqual({ ...DEFAULT_APPEARANCE, accent: "#000000", radius: "xl" });
  });

  it("links Google fonts only when chosen", () => {
    expect(googleFontsHref(["system", undefined])).toBeNull();
    expect(googleFontsHref(["inter", "fraunces", "inter"])).toBe("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Fraunces:wght@400;500;600;700&display=swap");
  });

  it("presets are valid and every code theme pair loads", async () => {
    for (const p of PRESETS) expect(validateAppearancePatch(p.values).errors, p.id).toEqual([]);
    for (const pair of CODE_THEMES) {
      expect(CODE_THEME_LOADERS[pair.light], pair.light).toBeTruthy();
      expect(CODE_THEME_LOADERS[pair.dark], pair.dark).toBeTruthy();
    }
    expect((await loadCodeTheme("vitesse-dark")).name).toBe("vitesse-dark");
  });
});
