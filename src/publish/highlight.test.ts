import { describe, expect, it } from "vitest";
import { ensureLanguages, highlightCode, normalizeLanguage } from "./highlight";

describe("highlight", () => {
  it("highlights with dual-theme CSS variables and marks lines", async () => {
    await ensureLanguages(["ts", "bash"]);
    const { html, highlighted } = highlightCode("const a = 1;\nlet b = 2;", "ts", { highlightLines: new Set([2]) });
    expect(highlighted).toBe(true);
    expect(html).toContain("--shiki-dark");
    expect(html).toContain("--shiki-light");
    expect(html).toMatch(/class="line highlighted"/);
    expect(html).not.toMatch(/<pre[^>]*style=/);
  });
  it("falls back to escaped text for unknown languages", async () => {
    await ensureLanguages(["nope-lang"]);
    const { html, highlighted } = highlightCode("<b>x</b>", "nope-lang");
    expect(highlighted).toBe(false);
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain('class="line"');
  });
  it("normalizes aliases", () => {
    expect(normalizeLanguage("shell")).toBe("bash");
    expect(normalizeLanguage("text")).toBe("");
  });
});
