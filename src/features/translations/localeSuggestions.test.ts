import { describe, expect, it } from "vitest";
import { COMMON_LOCALES, suggestedLocales } from "./localeSuggestions";

describe("add-language quick picks", () => {
  it("never offers a locale the site already has (default locale included)", () => {
    const codes = suggestedLocales(["en"]).map(([c]) => c);
    expect(codes).not.toContain("en");
    expect(codes).toContain("fr");
    const rest = suggestedLocales(["en", "FR", "pt-br"]).map(([c]) => c);
    for (const c of ["en", "fr", "pt-BR"]) expect(rest).not.toContain(c);
    expect(rest).toContain("de");
  });
  it("offers English on a site whose default locale is another one", () => {
    expect(suggestedLocales(["fr"]).map(([c]) => c)).toContain("en");
    expect(suggestedLocales([])).toHaveLength(COMMON_LOCALES.length);
  });
});
