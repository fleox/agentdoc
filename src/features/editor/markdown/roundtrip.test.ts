// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { editorExtensions } from "../extensions";
import { checkRoundTrip, roundTrip, semanticallyEqual } from "./roundtrip";

const ext = () => editorExtensions({ headless: true });

describe("visual editor round-trip", () => {
  it("keeps admonitions, code meta, raw MDX blocks and tables", () => {
    const body = [
      "import Tabs from '@theme/Tabs';",
      "",
      "## Install {#install}",
      "",
      "Run **this** and see [the guide](./guide.md).",
      "",
      ":::tip Pro tip",
      "",
      "Use `npm ci`.",
      "",
      ":::",
      "",
      '```bash title="terminal" {2}',
      "npm install",
      "npm run build",
      "```",
      "",
      "<Tabs>",
      '  <TabItem value="a" label="A">A</TabItem>',
      "</Tabs>",
      "",
      "| a | b |",
      "|---|---|",
      "| 1 | 2 |",
      "",
      "- one",
      "- two",
      "",
      "<!-- truncate -->",
      "",
      "```mermaid",
      "graph TD; A-->B;",
      "```",
    ].join("\n");
    const out = roundTrip(body, ext());
    expect(out).toContain(":::tip Pro tip");
    expect(out).toContain('```bash title="terminal" {2}');
    expect(out).toContain("import Tabs from '@theme/Tabs';");
    expect(out).toContain('<Tabs>\n  <TabItem value="a" label="A">A</TabItem>\n</Tabs>');
    expect(out).toContain("| a | b |\n|---|---|\n| 1 | 2 |");
    expect(out).toContain("<!-- truncate -->");
    expect(out).toContain("```mermaid");
    expect(checkRoundTrip(body, ext()).ok).toBe(true);
    // Stable: a second pass changes nothing.
    expect(roundTrip(out, ext())).toBe(out);
  });

  it("flags documents the editor would alter (inline HTML)", () => {
    const body = "Press <kbd>Ctrl</kbd> + <kbd>S</kbd> to save.";
    expect(checkRoundTrip(body, ext()).ok).toBe(false);
  });

  it("semantic comparison ignores Markdown style differences", () => {
    expect(semanticallyEqual("* a\n* b", "- a\n- b")).toBe(true);
    expect(semanticallyEqual(":::note\nx\n:::", ":::note\n\nx\n\n:::")).toBe(true);
    expect(semanticallyEqual("a", "b")).toBe(false);
  });
});
