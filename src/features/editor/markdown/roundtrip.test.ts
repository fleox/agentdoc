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

  it("keeps marks inside list items and blockquotes (prosemirror-markdown 1.14 regression)", () => {
    // prosemirror-markdown 1.14 + tiptap-markdown ate the first characters
    // of a list item / quote holding a mark — pinned to 1.13 in package.json.
    for (const s of ["- A computer running **macOS**", "> *x*", "> **Note** this", "1. Ab `c` d"]) expect(roundTrip(s, ext())).toBe(s);
  });

  it("nests inline code with bold, italic and links", () => {
    for (const s of ["**Use `npm ci`** now", "*as `cafe.html`.*", "See [`flexweg-blocks`](/x) here", "**[Guide](/g)** — read it"]) {
      expect(roundTrip(s, ext())).toBe(s);
    }
    expect(semanticallyEqual("[**x**](/y)", "**[x](/y)**")).toBe(true);
  });

  it("keeps relative doc links (Tiptap's URI check drops `a/b.md`)", () => {
    for (const s of ["See [the tutorial](tutorial/first-page.mdx).", "[x](../a/b.md#c)", "[y](./img/a.png)"]) expect(roundTrip(s, ext())).toBe(s);
    expect(roundTrip("[bad](javascript:alert(1))", ext()).startsWith("[bad](")).toBe(false); // kept as text, never a link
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

  it("keeps soft line breaks of hand-wrapped paragraphs (no diff noise)", () => {
    for (const s of [
      "First line of a paragraph\nwrapped by hand\nthree times.",
      "Text with **bold\nacross** lines and [a\nlink](./a.md).",
      "- item that wraps\n  onto a second line\n- next",
      "> quoted text\n> that wraps",
      ":::note\n\nAn admonition\nwrapped.\n\n:::",
      "Hard break\\\nthen soft\nbreak.",
      "Look at this\n![diagram](./img/a.png)\nand that.",
    ]) {
      const out = roundTrip(s, ext());
      expect(out).toBe(s);
      expect(checkRoundTrip(s, ext()).ok).toBe(true);
    }
  });

  it("writes a space instead when the next line would start a block", async () => {
    const { softBreakOutput } = await import("../extensions/SoftBreak");
    const text = (t: string) => ({ type: "text", isText: true, text: t });
    expect(softBreakOutput(text("plain words"))).toBe("\n");
    for (const t of ["# heading?", "- item?", "+ item", "* x", "> quote", "1. one", "2) two", "```js", "~~~", "===", "---", ":::note", "| a |", "<div>"]) {
      expect(softBreakOutput(text(t))).toBe(" ");
    }
    expect(softBreakOutput(null)).toBe(" ");
    expect(softBreakOutput({ type: { name: "hardBreak" } })).toBe(" ");
    expect(softBreakOutput({ type: { name: "image" } })).toBe("\n");
  });
});
