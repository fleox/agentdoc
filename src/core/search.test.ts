import { describe, expect, it } from "vitest";
import { buildProjectModel } from "./project";
import { buildSearchDocuments, createSearchIndex, loadSearchIndex, makeExcerpt, runSearch } from "./search";
import { flexwegSource } from "./testing/fixture";

describe("search", () => {
  const model = buildProjectModel(flexwegSource(), { version: "current", locale: "en" });
  const docs = buildSearchDocuments(model);
  const index = createSearchIndex(docs);
  const byId = new Map(docs.map((d) => [d.id, d]));

  it("indexes every listed doc and finds by title / text", () => {
    expect(docs.length).toBe(model.docs.length);
    const hits = runSearch(index, byId, "stripe payments", 5);
    expect(hits[0].permalink).toBe("/advanced-usage/stripe-payments");
    expect(hits[0].excerpt.length).toBeGreaterThan(0);
    expect(runSearch(index, byId, "", 5)).toEqual([]);
  });

  it("sections and JSON round trip", () => {
    const withSections = buildSearchDocuments(model, undefined, { sections: true });
    expect(withSections.some((d) => d.permalink.includes("#"))).toBe(true);
    const reloaded = loadSearchIndex(JSON.stringify(index));
    expect(reloaded.search("firebase").length).toBeGreaterThan(0);
  });

  it("excerpts", () => {
    expect(makeExcerpt("a b c", "b")).toBe("a b c");
    expect(makeExcerpt("x ".repeat(200) + "needle " + "y ".repeat(200), "needle", 40)).toMatch(/^….*needle.*…$/);
  });
});
