import { describe, expect, it } from "vitest";
import { defaultTheme, getTheme, hasTheme, listThemes, minimalTheme, plural, registerTheme, themeStrings, unregisterTheme, interpolate } from "./index";
import { HEAD_SCRIPT, MERMAID_INTEGRITY, MERMAID_URL } from "./default/client";
import { EN_STRINGS, FR_STRINGS } from "./strings";

describe("theme registry", () => {
  it("lists the built-ins and falls back to default", () => {
    expect(listThemes().map((t) => t.id)).toEqual(["default", "minimal"]);
    expect(getTheme("nope")).toBe(defaultTheme);
    expect(getTheme("minimal")).toBe(minimalTheme);
  });
  it("registers extension themes", () => {
    registerTheme({ ...minimalTheme, id: "custom", name: "Custom" });
    expect(hasTheme("custom")).toBe(true);
    unregisterTheme("custom");
    expect(hasTheme("custom")).toBe(false);
    expect(() => registerTheme({ ...minimalTheme, id: "Bad Id" })).toThrow();
  });
});

describe("client code", () => {
  it("client scripts and head script are valid JavaScript", () => {
    for (const theme of [defaultTheme, minimalTheme]) expect(() => new Function(theme.clientJs)).not.toThrow();
    expect(() => new Function(HEAD_SCRIPT)).not.toThrow();
  });
  it("loads mermaid from the pinned CDN URL only, with Subresource Integrity", () => {
    expect(defaultTheme.clientJs).toContain(`var MERMAID_SRC = "${MERMAID_URL}";`);
    expect(defaultTheme.clientJs).toContain(`var MERMAID_SRI = "${MERMAID_INTEGRITY}";`);
    // A classic <script integrity crossorigin>: import() can't carry SRI.
    expect(defaultTheme.clientJs).toContain("s.integrity = MERMAID_SRI;");
    expect(defaultTheme.clientJs).toContain('s.crossOrigin = "anonymous";');
    expect(defaultTheme.clientJs).not.toContain("import(");
    // Pinned exact version of the self-contained build (no chunk imports).
    expect(MERMAID_URL).toBe("https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js");
    expect(MERMAID_INTEGRITY).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
  });
  it("css styles both color modes and shiki dual themes", () => {
    expect(defaultTheme.cssText).toContain('html[data-theme="dark"]');
    expect(defaultTheme.cssText).toContain("var(--shiki-dark)");
  });
});

describe("strings", () => {
  it("french overrides english, code.json overrides both", () => {
    expect(themeStrings("fr")["theme.docs.paginator.next"]).toBe("Suivant");
    expect(themeStrings("fr-CA", { "theme.docs.paginator.next": { message: "Après" } })["theme.docs.paginator.next"]).toBe("Après");
    expect(themeStrings("de")["theme.docs.paginator.next"]).toBe("Next");
  });
  it("fr has every en key", () => {
    expect(Object.keys(EN_STRINGS).filter((k) => !(k in FR_STRINGS))).toEqual([]);
  });
  it("plural and interpolate", () => {
    expect(plural("One doc|{count} docs", 1)).toBe("One doc");
    expect(plural("One doc|{count} docs", 3)).toBe("3 docs");
    expect(interpolate("{a}-{b}", { a: 1 })).toBe("1-{b}");
  });
});
