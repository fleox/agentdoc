import { describe, expect, it } from "vitest";
import { fitWidths, formatLintIssues, shellArg, table } from "./util";

describe("human output helpers", () => {
  it("table: caps long text columns with an ellipsis, never the first (id) column", () => {
    const id = "a/very/long/reference/that/people/copy/and/paste/into/the/next/command";
    const out = table([{ ref: id, title: "T".repeat(80), n: 3 }], ["ref", "title", "n"], { right: ["n"] });
    const [, , row] = out.split("\n");
    expect(row.startsWith(id + "  ")).toBe(true);
    expect(row).toContain("T".repeat(59) + "…");
    expect(row).not.toContain("T".repeat(60));
    expect(row.endsWith(" 3")).toBe(true);
    expect(table([], ["a"])).toBe("(none)");
  });

  it("fitWidths shrinks the widest columns first and keeps id columns", () => {
    expect(fitWidths([10, 30, 5], 30, [0])).toEqual([10, 11, 5]);
    expect(fitWidths([10, 30], undefined)).toEqual([10, 30]);
  });

  it("formatLintIssues groups by file, errors first, aligned", () => {
    const lines = formatLintIssues([
      { severity: "warning", rule: "duplicate-title", file: "docs/a.md", message: "Same title as b." },
      { severity: "error", rule: "broken-link", file: "docs/a.md", line: 12, message: "Broken link ./x.md.", fix: { description: "Point it at an existing doc." } },
      { severity: "info", rule: "orphan", message: "Not in a sidebar." },
    ]);
    expect(lines).toEqual([
      "docs/a.md",
      "  12  error    broken-link      Broken link ./x.md.",
      "                                fix: Point it at an existing doc.",
      "      warning  duplicate-title  Same title as b.",
      "",
      "(project)",
      "  info     orphan  Not in a sidebar.",
      "",
    ]);
  });

  it("shellArg quotes only when needed", () => {
    expect(shellArg("./docs/site")).toBe("./docs/site");
    expect(shellArg("my docs")).toBe("'my docs'");
    expect(shellArg("it's")).toBe("'it'\\''s'");
  });
});
