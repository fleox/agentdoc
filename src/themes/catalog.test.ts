import { describe, expect, it } from "vitest";
import { getTheme, listThemes, registerTheme, unregisterTheme } from ".";
import { listThemeSummaries, themeAppearance } from "./catalog";

// ops/appearance reads the light mirror (themeAppearance) instead of the
// theme manifests: both must always agree.
describe("the theme catalog mirrors the theme registry", () => {
  it("lists the same themes as listThemes()", () => {
    expect(listThemeSummaries()).toEqual(listThemes());
  });

  it("agrees with getTheme for every registered theme and unknown ids", () => {
    for (const id of [...listThemes().map((t) => t.id), "nope", undefined, null]) {
      const theme = getTheme(id);
      expect(themeAppearance(id)).toEqual({ id: theme.id, ...(theme.appearanceDefaults ? { appearanceDefaults: theme.appearanceDefaults } : {}) });
    }
  });

  it("follows extension themes in and out", () => {
    registerTheme({ ...getTheme("default"), id: "paper-test", name: "Paper", appearanceDefaults: { accent: "#ff0000" } });
    try {
      expect(themeAppearance("paper-test")).toEqual({ id: "paper-test", appearanceDefaults: { accent: "#ff0000" } });
      expect(listThemeSummaries()).toEqual(listThemes());
    } finally {
      unregisterTheme("paper-test");
    }
    expect(themeAppearance("paper-test")).toEqual({ id: "default" });
    expect(listThemeSummaries()).toEqual(listThemes());
  });
});
