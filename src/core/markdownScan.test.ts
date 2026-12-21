import { describe, expect, it } from "vitest";
import { contentTitle, countWords, createExcerpt, extractHeadings, extractLinks, footnoteAnchors, footnoteDefinitions, footnoteReferences, markdownToPlainText, rewriteLinks } from "./markdownScan";
import { createSlugger, slugifyHeading } from "./slugger";
import { sha256Hex } from "./sha256";
import { htmlAnchors, isMdxParsed, SAFE_MDX_COMPONENTS, scanUnsupportedMdx } from "./mdx";

describe("slugger (github-slugger compatible)", () => {
  it("slugifies", () => {
    expect(slugifyHeading("Hello World!")).toBe("hello-world");
    expect(slugifyHeading("foo() bar")).toBe("foo-bar");
    expect(slugifyHeading("Café & crème")).toBe("café--crème");
    expect(slugifyHeading("snake_case keeps _")).toBe("snake_case-keeps-_");
    expect(slugifyHeading("😄 emoji")).toBe("-emoji");
    const s = createSlugger();
    expect([s.slug("A"), s.slug("A"), s.slug("A"), s.slug("a-1")]).toEqual(["a", "a-1", "a-2", "a-1-1"]);
  });
});

describe("headings", () => {
  it("extracts ATX / setext headings with ids, skipping code", () => {
    const body = "# Title\n\n## Install `npm` **now** {#install}\n\n```md\n## not a heading\n```\n\nSetext two\n---\n\n### Install npm now\n### Same\n### Same\n";
    const h = extractHeadings(body);
    expect(h.map((x) => [x.level, x.text, x.id])).toEqual([
      [1, "Title", "title"],
      [2, "Install npm now", "install"],
      [2, "Setext two", "setext-two"],
      [3, "Install npm now", "install-npm-now"],
      [3, "Same", "same"],
      [3, "Same", "same-1"],
    ]);
    expect(h[1].explicitId).toBe(true);
  });

  it("content title is the leading H1 only", () => {
    expect(contentTitle("import X from 'y';\n\n# Hello *there*\n\ntext")).toBe("Hello there");
    expect(contentTitle("Intro text\n\n# Later")).toBeUndefined();
    expect(contentTitle("Title\n=====\n")).toBe("Title");
  });

  it("excerpt follows Docusaurus createExcerpt", () => {
    expect(createExcerpt("# Title\n\nimport A from 'b';\n\nThe **first** [para](x.md) `code`.\n\nSecond")).toBe("The first para code.");
    expect(createExcerpt("```js\ncode\n```\n\n:::tip\n\nInside tip\n")).toBe("Inside tip");
    expect(createExcerpt("")).toBeUndefined();
  });
});

describe("links", () => {
  it("finds links, images, definitions and HTML outside code", () => {
    const body = 'See [a](./a.md#x "t") and ![img](./i.png).\n\n`[no](code.md)`\n\n```\n[no](fence.md)\n```\n\n[![badge](b.svg)](https://x)\n\n[ref]: ../ref.md\n<a href="/abs">x</a> <img src="/img/y.png"/>\n<img src={require("./r.png").default} />';
    const links = extractLinks(body);
    expect(links.map((l) => [l.kind, l.href, l.line])).toEqual([
      ["link", "./a.md#x", 1],
      ["image", "./i.png", 1],
      ["image", "b.svg", 9],
      ["link", "https://x", 9],
      ["definition", "../ref.md", 11],
      ["html-link", "/abs", 12],
      ["html-image", "/img/y.png", 12],
      ["require", "./r.png", 13],
    ]);
    for (const l of links) expect(body.slice(l.start, l.end)).toBe(l.href);
  });

  it("rewrites hrefs in place", () => {
    const { body, count } = rewriteLinks("[a](a.md) [b](b.md) `[c](a.md)`", (l) => (l.href === "a.md" ? "z.md" : null));
    expect(body).toBe("[a](z.md) [b](b.md) `[c](a.md)`");
    expect(count).toBe(1);
  });
});

describe("plain text, hashes, MDX", () => {
  it("plain text and words", () => {
    expect(markdownToPlainText("# Hi\n\nSome **bold** [link](x).\n\n- item\n\n:::tip\nTip\n:::")).toBe("Hi\n\nSome bold link.\n\nitem\n\nTip");
    expect(countWords("Hello world, it's me.")).toBe(4);
  });

  it("sha256", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("a".repeat(1000))).toBe("41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3");
  });

  it("flags unsupported MDX", () => {
    const body = "import Tabs from '@theme/Tabs';\nimport Foo from '../foo';\nexport const x = 1;\n\n<Tabs><TabItem value=\"a\">A</TabItem></Tabs>\n<Foo bar />\n\n```jsx\n<Bar />\n```\n";
    expect(scanUnsupportedMdx(body).map((i) => [i.kind, i.line, i.name])).toEqual([
      ["import", 2, undefined],
      ["export", 3, undefined],
      ["component", 6, "Foo"],
    ]);
    expect(SAFE_MDX_COMPONENTS).toContain("Mermaid");
  });
});

describe("footnotes (GFM)", () => {
  const body = ["Text[^b] and more[^A].", "", "```", "[^c]: in code", "```", "", "[^a]: First note", "  continued.", "[^b]: Second note.", "[^unused]: Never referenced."].join("\n");
  it("collects definitions and references in order of first use", () => {
    expect(footnoteDefinitions(body)).toEqual(new Map([["a", "First note continued."], ["b", "Second note."], ["unused", "Never referenced."]]));
    expect(footnoteReferences(body)).toEqual(["b", "a"]);
    expect(footnoteAnchors(body)).toEqual(["footnote-label", "user-content-fn-b", "user-content-fn-a"]);
    expect(footnoteAnchors("No notes[^x] here.")).toEqual([]);
  });
  it("a footnote definition is not a link reference definition", () => {
    expect(extractLinks("[^1]: Rendered at the bottom.\n\n[ref]: ./a.md").map((l) => l.href)).toEqual(["./a.md"]);
  });
});

describe("MDX expressions (not evaluated)", () => {
  const body = [
    "export const C = ({x}) => (",
    "  <span style={{color: x}}>{x}</span>",
    ");",
    "",
    "## Title {#custom}",
    "",
    "The answer is {6 * 7}. `{not} code` {/* comment */}",
    "",
    '<span style={{color: "red"}}>red</span> <b title={"ok"}>b</b>',
    "",
    "<CodeBlock>{`const a = 1;`}</CodeBlock>",
  ].join("\n");
  it("reports {expressions} and HTML expression attributes, outside code, comments, heading ids and ESM", () => {
    expect(scanUnsupportedMdx(body).filter((i) => i.kind === "expression").map((i) => [i.line, i.message])).toEqual([
      [7, "MDX expression {6 * 7} is not evaluated; it is rendered as text."],
      [9, "<span style={…}>: JSX expression attributes are not evaluated; the attribute is dropped."],
    ]);
    expect(scanUnsupportedMdx(body, { expressions: false }).some((i) => i.kind === "expression")).toBe(false);
  });
  it("knows which files Docusaurus parses as MDX", () => {
    expect(isMdxParsed("docs/a.md", undefined)).toBe(true);
    expect(isMdxParsed("docs/a.md", "detect")).toBe(false);
    expect(isMdxParsed("docs/a.mdx", "detect")).toBe(true);
    expect(isMdxParsed("docs/a.mdx", "md")).toBe(true);
  });
});

describe("raw HTML anchors", () => {
  it("collects the ids (and <a name>) the published HTML keeps, outside code", () => {
    const body = [
      '<a id="vpn_ressources"></a>',
      "## VPN",
      '<a name="legacy-name"></a> and <div id="box">x</div> <span id=\'single\'>s</span> <b id={"lit"}>b</b>',
      '<span name="not-an-anchor">x</span> <section id="dropped-tag">x</section> <svg id="dropped-svg"></svg>',
      '<Tabs id="component"></Tabs> <b id={expr}>x</b> `<a id="inline-code"></a>` <!-- <a id="comment"></a> -->',
      "```html",
      '<a id="fenced"></a>',
      "```",
      "<div",
      '  id="multi-line">',
      "</div>",
    ].join("\n");
    expect(htmlAnchors(body)).toEqual(["vpn_ressources", "legacy-name", "box", "single", "lit", "multi-line"]);
    expect(htmlAnchors("No HTML here.")).toEqual([]);
  });
});

describe("multi-line JSX attributes", () => {
  it("does not report a literal attribute value spanning several lines of a supported component", () => {
    const body = [
      '<Tabs defaultValue="light" values={[',
      "  {label: 'NSN-Light', value: 'light'},",
      "  {label: 'NSN-Premium', value: 'premium'},",
      "  {label: 'NSN-PCA', value: 'pca'},",
      "]}>",
      "",
      '<TabItem value="light">',
      "",
      "content {6 * 7}",
      "",
      "</TabItem>",
      "</Tabs>",
    ].join("\n");
    expect(scanUnsupportedMdx(body).map((i) => [i.kind, i.line, i.message])).toEqual([
      ["expression", 9, "MDX expression {6 * 7} is not evaluated; it is rendered as text."],
    ]);
  });
  it("reports attribute expressions the renderer cannot evaluate, on supported components and multi-line HTML tags", () => {
    const body = ["<Tabs values={items.map((i) => i)}>", "", "x", "", "</Tabs>", "", "<span", "  style={{color: x}}", "  title={'ok'}>y</span>"].join("\n");
    expect(scanUnsupportedMdx(body).map((i) => [i.kind, i.line, i.message])).toEqual([
      ["expression", 1, "<Tabs values={…}>: JSX expression attributes are not evaluated; the attribute is dropped."],
      ["expression", 7, "<span style={…}>: JSX expression attributes are not evaluated; the attribute is dropped."],
    ]);
  });
});
