import { describe, expect, it } from "vitest";
import { setKey, withExtras } from "./FrontMatterForm";

describe("front matter helpers", () => {
  it("keeps key order, removes empty values, appends new keys", () => {
    const fm = { id: "x", title: "A", sidebar_position: 2 };
    expect(Object.keys(setKey(fm, "title", "B"))).toEqual(["id", "title", "sidebar_position"]);
    expect(setKey(fm, "title", "")).toEqual({ id: "x", sidebar_position: 2 });
    expect(Object.keys(setKey(fm, "slug", "/s"))).toEqual(["id", "title", "sidebar_position", "slug"]);
  });
  it("replaces extra keys only", () => {
    const fm = { id: "x", title: "A", custom: 1, other: 2 };
    expect(withExtras(fm, { custom: 3, added: true }, ["title"])).toEqual({ title: "A", custom: 3, added: true });
  });
});
