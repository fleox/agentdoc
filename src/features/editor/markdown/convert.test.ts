import { describe, expect, it } from "vitest";
import { admonitionHead, decodeAttr, fenceFor, relativeDocLink, toEditorMarkdown } from "./convert";

const sourceOf = (md: string) => [...md.matchAll(/data-source="([^"]*)"/g)].map((m) => decodeAttr(m[1]));

describe("toEditorMarkdown", () => {
  it("wraps admonitions (nested, bracket titles) and keeps their markdown", () => {
    const md = toEditorMarkdown(":::tip My title\n\nHello **there**\n\n:::note[Inner]\nx\n:::\n\n:::");
    expect(md).toContain('<div data-admonition="tip" data-title="My%20title" data-colons="3" data-bracket="0">');
    expect(md).toContain('<div data-admonition="note" data-title="Inner" data-colons="3" data-bracket="1">');
    expect(md).toContain("Hello **there**");
    expect(md.match(/<\/div>/g)).toHaveLength(2);
  });

  it("turns MDX imports, JSX components, tables, comments and truncate into raw placeholders", () => {
    const body = [
      "import Tabs from '@theme/Tabs';",
      "import TabItem from '@theme/TabItem';",
      "",
      "<Tabs>",
      '  <TabItem value="a" label="A">',
      "",
      "  Text",
      "",
      "  </TabItem>",
      "</Tabs>",
      "",
      "| a | b |",
      "|---|---|",
      "| 1 | 2 |",
      "",
      "<!-- truncate -->",
      "",
      "<Card title=\"x\" />",
      "",
      "Para",
    ].join("\n");
    const md = toEditorMarkdown(body);
    const sources = sourceOf(md);
    expect(sources[0]).toBe("import Tabs from '@theme/Tabs';\nimport TabItem from '@theme/TabItem';");
    expect(sources[1].startsWith("<Tabs>") && sources[1].endsWith("</Tabs>")).toBe(true);
    expect(sources[2]).toBe("| a | b |\n|---|---|\n| 1 | 2 |");
    expect(sources[3]).toBe("<!-- truncate -->");
    expect(sources[4]).toBe('<Card title="x" />');
    expect(md).toContain("Para");
    expect(md).toContain('data-raw-block="tabs"');
  });

  it("leaves code fences (and directives inside them) alone", () => {
    const body = "```md title=\"x.md\"\n:::note\nnot an admonition\n:::\n```";
    expect(toEditorMarkdown(body)).toBe(body);
  });

  it("helpers", () => {
    expect(admonitionHead("note", "")).toBe(":::note");
    expect(admonitionHead("tip", "T", 4, true)).toBe("::::tip[T]");
    expect(fenceFor("a ``` b")).toBe("````");
    expect(relativeDocLink("guides/install.md", "intro.md")).toBe("../intro.md");
    expect(relativeDocLink("intro.md", "guides/install.md")).toBe("./guides/install.md");
    expect(relativeDocLink("guides/a.md", "guides/b.md")).toBe("./b.md");
  });
});
