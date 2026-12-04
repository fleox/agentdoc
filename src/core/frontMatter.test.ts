import { describe, expect, it } from "vitest";
import { joinFrontMatter, patchFrontMatter, serializeFrontMatter, splitFrontMatter, updateMarkdownSource, validateDocFrontMatter } from "./frontMatter";
import { readFixtureFiles } from "./testing/fixture";

describe("splitFrontMatter", () => {
  it("parses, keeps the body verbatim and round-trips", () => {
    const src = "---\nid: intro\ntitle: 'Hello: world'\n# a comment\ntags: [a, b]\n---\n\n# Hello\n";
    const s = splitFrontMatter(src);
    expect(s.frontMatter).toEqual({ id: "intro", title: "Hello: world", tags: ["a", "b"] });
    expect(s.body).toBe("\n# Hello\n");
    expect(s.bodyLine).toBe(7);
    expect(joinFrontMatter(s.frontMatter, s.body, { original: s.raw })).toBe(src);
  });

  it("tolerates BOM, CRLF, empty blocks and no front matter", () => {
    expect(splitFrontMatter("﻿---\r\ntitle: A\r\n---\r\nBody\r\n")).toMatchObject({ frontMatter: { title: "A" }, body: "Body\n" });
    expect(splitFrontMatter("---\n---\nBody")).toMatchObject({ frontMatter: {}, body: "Body", raw: "" });
    expect(splitFrontMatter("# Just text")).toMatchObject({ frontMatter: {}, body: "# Just text", raw: null });
    expect(splitFrontMatter("")).toMatchObject({ frontMatter: {}, body: "" });
  });

  it("reports invalid YAML with the file line", () => {
    const s = splitFrontMatter("---\ntitle: ok\nbad: [unclosed\n---\nBody");
    expect(s.error?.line).toBeGreaterThanOrEqual(3);
    expect(s.body).toBe("Body");
    expect(splitFrontMatter("---\n- a\n- b\n---\n").error?.message).toMatch(/mapping/);
    expect(splitFrontMatter("---\ntitle: x\nno close").error?.message).toMatch(/not closed/);
  });

  it("keeps dates as strings", () => {
    expect(splitFrontMatter("---\ndate: 2024-01-02\n---\n").frontMatter.date).toBe("2024-01-02");
  });
});

describe("serializeFrontMatter", () => {
  it("re-serializes only changed keys and keeps comments / quoting / order", () => {
    const original = "id: intro # the id\ntitle: 'Quoted'\nsidebar_position: 1\ncustom: {a: 1}\n";
    const out = serializeFrontMatter({ id: "intro", title: "Quoted", sidebar_position: 2, custom: { a: 1 }, description: "New" }, { original });
    expect(out).toBe("id: intro # the id\ntitle: 'Quoted'\nsidebar_position: 2\ncustom: {a: 1}\ndescription: New\n");
    expect(serializeFrontMatter({ id: "intro" }, { original })).toBe("id: intro # the id\n");
    expect(serializeFrontMatter({ id: "intro", title: "Quoted", sidebar_position: 1, custom: { a: 1 } }, { original })).toBe(original);
  });

  it("writes valid YAML for awkward values", () => {
    const fm = { title: "a: b # c", n: "01", yes: "yes", multi: "line1\nline2", list: ["x", "y: z"] };
    const yaml = serializeFrontMatter(fm);
    expect(splitFrontMatter(`---\n${yaml}---\n`).frontMatter).toEqual(fm);
    expect(serializeFrontMatter({})).toBe("");
    expect(joinFrontMatter({}, "Body")).toBe("Body");
  });

  it("updateMarkdownSource returns the same text when nothing changed", () => {
    const src = "---\r\ntitle: A\r\n---\r\nBody";
    expect(updateMarkdownSource(src, { title: "A" }, "Body")).toBe(src);
    expect(updateMarkdownSource(src, { title: "B" }, "Body")).toBe("---\ntitle: B\n---\nBody");
  });

  it("round-trips every pilot doc byte for byte", () => {
    let n = 0;
    for (const [path, content] of readFixtureFiles()) {
      if (!/\.mdx?$/.test(path) || typeof content !== "string") continue;
      const s = splitFrontMatter(content);
      expect(s.error, path).toBeUndefined();
      expect(joinFrontMatter(s.frontMatter, s.body, { original: s.raw }), path).toBe(content);
      n++;
    }
    expect(n).toBeGreaterThan(100);
  });
});

describe("validateDocFrontMatter", () => {
  it("reports wrong types only on known keys", () => {
    const issues = validateDocFrontMatter({ title: 3, sidebar_position: "1", tags: [{ nope: 1 }], toc_min_heading_level: 4, toc_max_heading_level: 3, custom: { anything: true }, id: "a/b", pagination_next: null });
    expect(issues.map((i) => i.key).sort()).toEqual(["id", "sidebar_position", "tags", "title", "toc_min_heading_level"]);
    expect(validateDocFrontMatter({ last_update: { date: "nope" } })[0].key).toBe("last_update");
    expect(validateDocFrontMatter({ draft: true, slug: "/x" })).toEqual([]);
  });

  it("patchFrontMatter removes null keys", () => {
    expect(patchFrontMatter({ a: 1, b: 2 }, { b: null, c: 3 })).toEqual({ a: 1, c: 3 });
  });
});
