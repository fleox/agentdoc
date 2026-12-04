import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./index";
import { parseCodeInfo, applyMagicComments } from "./code";
import { parseMdx } from "./tree";
import { sanitizeHtml } from "./sanitize";
import { createSlugger } from "./slugger";
import { registerMdxComponent, unregisterMdxComponent } from "../components/registry";

describe("admonitions", () => {
  for (const type of ["note", "tip", "info", "warning", "caution", "danger", "important", "success", "secondary"]) {
    it(`renders :::${type}`, async () => {
      const r = await renderMarkdown(`:::${type}\n\nBody **bold**\n\n:::`);
      expect(r.html).toContain(`admonition-${type}`);
      expect(r.html).toContain("<strong>bold</strong>");
    });
  }
  it("supports titles in both syntaxes", async () => {
    expect((await renderMarkdown(":::tip My *title*\nx\n:::")).html).toContain("My <em>title</em>");
    expect((await renderMarkdown(":::tip[Bracket title]\nx\n:::")).html).toContain("Bracket title");
  });
  it("nests with longer fences", async () => {
    const r = await renderMarkdown("::::info Outer\n\n:::danger Inner\n\ninner text\n\n:::\n\nafter inner\n\n::::\n\noutside");
    const outer = r.html.indexOf("admonition-info");
    const inner = r.html.indexOf("admonition-danger");
    expect(outer).toBeGreaterThanOrEqual(0);
    expect(inner).toBeGreaterThan(outer);
    expect(r.html).toMatch(/after inner[\s\S]*<\/div><\/div>\s*<p>outside<\/p>/);
  });
  it("ignores directives inside code fences", async () => {
    const r = await renderMarkdown("```md\n:::note\nx\n:::\n```");
    expect(r.html).not.toContain("admonition");
    expect(r.html).toContain(":::note");
  });
});

describe("code blocks", () => {
  it("parses meta", () => {
    const m = parseCodeInfo('ts title="src/a.ts" {1,3-5} showLineNumbers');
    expect(m.lang).toBe("ts");
    expect(m.title).toBe("src/a.ts");
    expect([...m.highlightLines]).toEqual([1, 3, 4, 5]);
    expect(m.showLineNumbers).toBe(true);
  });
  it("applies magic comments", () => {
    const r = applyMagicComments("a\n// highlight-next-line\nb\n// highlight-start\nc\nd\n// highlight-end\ne");
    expect(r.code).toBe("a\nb\nc\nd\ne");
    expect([...r.lines]).toEqual([2, 3, 4]);
  });
  it("renders title, highlighted lines, line numbers and copy button", async () => {
    const r = await renderMarkdown('```js title="hello.js" {2} showLineNumbers\nconst a = 1;\nconst b = 2;\n```');
    expect(r.html).toContain('<div class="code-block-title">hello.js</div>');
    expect(r.html).toContain("code-block--line-numbers");
    expect(r.html).toMatch(/class="line highlighted"/);
    expect(r.html).toContain("copy-button");
    expect(r.html).toContain("--shiki-dark");
  });
  it("renders mermaid as a diagram container", async () => {
    const r = await renderMarkdown("```mermaid\ngraph TD; A-->B;\n```");
    expect(r.hasMermaid).toBe(true);
    expect(r.html).toContain('<pre class="mermaid">graph TD; A--&gt;B;</pre>');
  });
});

describe("headings", () => {
  it("github-slugger ids, duplicates, custom ids, toc and content title", async () => {
    const r = await renderMarkdown("# Page title\n\n## Hello World!\n\n## Hello World!\n\n### Custom {#my-id}\n\n## Ça va ?");
    expect(r.contentTitle).toBe("Page title");
    expect(r.toc.map((t) => t.id)).toEqual(["hello-world", "hello-world-1", "my-id", "ça-va-"]);
    expect(r.html).toContain('<h3 id="my-id" class="anchor">Custom<a href="#my-id" class="hash-link"');
    expect(r.toc[2]).toEqual({ id: "my-id", text: "Custom", level: 3 });
  });
  it("slugger matches github-slugger", () => {
    const s = createSlugger();
    expect(s.slug("API v2.0 — Overview")).toBe("api-v20--overview");
    expect(s.slug("foo_bar")).toBe("foo_bar");
  });
});

describe("links and images", () => {
  it("rewrites links through the resolver and reports broken ones", async () => {
    const r = await renderMarkdown("[a](./a.md#x) [b](./missing.md) [c](https://x.com) [d](#local)", {
      resolveLink: (href) => (href.startsWith("./a.md") ? { href: "/docs/a#x" } : href.endsWith(".md") ? { href, broken: true } : href),
    });
    expect(r.html).toContain('<a href="/docs/a#x">a</a>');
    expect(r.html).toContain('<a href="./missing.md">b</a>');
    expect(r.html).toContain('href="https://x.com" target="_blank" rel="noopener noreferrer"');
    expect(r.html).toContain('<a href="#local">d</a>');
    expect(r.issues.filter((i) => i.rule === "broken-link")).toHaveLength(1);
  });
  it("rewrites images and drops unsafe urls", async () => {
    const r = await renderMarkdown("![x](./img/a.png) [bad](javascript:alert(1))", { resolveAsset: () => "/base/docs/img/a.png" });
    expect(r.html).toContain('<img src="/base/docs/img/a.png" alt="x" loading="lazy">');
    expect(r.html).not.toContain("javascript:");
  });
});

describe("MDX", () => {
  it("removes imports with a warning, except theme components", async () => {
    const r = await renderMarkdown("import Tabs from '@theme/Tabs';\nimport Foo from './Foo';\nexport const x = {\n a: 1,\n};\n\nText");
    expect(r.html.trim()).toBe("<p>Text</p>");
    expect(r.issues.filter((i) => i.rule === "mdx-import")).toHaveLength(2);
  });
  it("renders Tabs / TabItem with groupId, queryString and default", async () => {
    const src = `<Tabs groupId="os" queryString>\n<TabItem value="mac" label="macOS">\n\nMac **text**\n\n</TabItem>\n<TabItem value="win" label="Windows" default>\n\n\`\`\`bash\necho hi\n\`\`\`\n\n</TabItem>\n</Tabs>\n\nAfter`;
    const r = await renderMarkdown(src);
    expect(r.html).toContain('data-group-id="os"');
    expect(r.html).toContain('data-query-key="os"');
    expect(r.html).toMatch(/aria-selected="true"[^>]*data-value="win"/);
    expect(r.html).toMatch(/data-value="mac" hidden>[\s\S]*Mac <strong>text<\/strong>/);
    expect(r.html).toContain("<p>After</p>");
    expect(r.issues).toEqual([]);
  });
  it("Tabs values prop provides labels", async () => {
    const r = await renderMarkdown(`<Tabs\n  defaultValue="b"\n  values={[\n    {label: 'Apple', value: 'a'},\n    {label: 'Banana', value: 'b'},\n  ]}>\n<TabItem value="a">A</TabItem>\n<TabItem value="b">B</TabItem>\n</Tabs>`);
    expect(r.html).toContain(">Apple</button>");
    expect(r.html).toMatch(/aria-selected="true"[^>]*data-value="b"/);
  });
  it("renders details / summary and Details", async () => {
    const r = await renderMarkdown("<details>\n<summary>Click *me*</summary>\n\nHidden **content**\n\n</details>");
    expect(r.html).toContain('<details class="details"><summary>Click <em>me</em></summary>');
    expect(r.html).toContain("Hidden <strong>content</strong>");
    const r2 = await renderMarkdown('<Details summary="More">\n\nx\n\n</Details>');
    expect(r2.html).toContain("<summary>More</summary>");
  });
  it("renders Admonition, CodeBlock, Highlight and DocCardList", async () => {
    const r = await renderMarkdown(
      '<Admonition type="warning" title="Careful">\n\nbody\n\n</Admonition>\n\n<CodeBlock language="js" title="x.js">\n{`const a = "<b>";`}\n</CodeBlock>\n\nSome <Highlight color="#25c2a0">green</Highlight> text.\n\n<DocCardList />',
      { docCards: [{ title: "Install", href: "/docs/install", kind: "doc", description: "How to install" }] },
    );
    expect(r.html).toContain("admonition-warning");
    expect(r.html).toContain("Careful");
    expect(r.html).toContain('<div class="code-block-title">x.js</div>');
    expect(r.html).toContain("&#x3C;b>");
    expect(r.html).toContain('<mark class="mdx-highlight" style="background-color:#25c2a0;color:#fff">green</mark>');
    expect(r.html).toContain('href="/docs/install"');
    expect(r.html).toContain("How to install");
    expect(r.issues).toEqual([]);
  });
  it("renders unknown JSX inertly and reports it", async () => {
    const r = await renderMarkdown('<Foo bar="1">\n\ninside\n\n</Foo>\n\nInline <Bar /> here');
    expect(r.html).toContain("&lt;Foo bar=&quot;1&quot;&gt;");
    expect(r.html).toContain("<p>inside</p>");
    expect(r.html).toContain("&lt;Bar /&gt;");
    expect(r.issues.filter((i) => i.rule === "unsupported-mdx").length).toBe(2);
  });
  it("supports custom registered components", async () => {
    registerMdxComponent("Shout", (node, api) => `<div class="shout">${api.renderChildren(node.children).toUpperCase()}</div>`);
    const r = await renderMarkdown("<Shout>\n\nhello\n\n</Shout>");
    expect(r.html).toContain('<div class="shout"><P>HELLO</P>');
    unregisterMdxComponent("Shout");
  });
  it("removes MDX comments and handles truncate", async () => {
    const r = await renderMarkdown("Intro {/* hidden */}\n\n<!-- truncate -->\n\nRest");
    expect(r.excerptHtml).toBe("<p>Intro </p>\n");
    expect(r.html).toContain("Rest");
    expect(r.html).not.toContain("hidden");
  });
  it("does not treat generics in code as JSX", async () => {
    const r = await renderMarkdown("```ts\nconst x: Record<string, T> = {};\n<TConfig foo />\n```");
    expect(r.issues).toEqual([]);
  });
  it("strips front matter", async () => {
    const r = await renderMarkdown("---\ntitle: x\n---\n\nBody");
    expect(r.html.trim()).toBe("<p>Body</p>");
  });
});

describe("sanitizer", () => {
  it("drops scripts, event handlers and javascript urls", () => {
    const out = sanitizeHtml('<div onclick="x()" class="a"><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="/a.png" onerror="y"></div><iframe src="x"></iframe>');
    expect(out).toBe('<div class="a"><a>x</a><img src="/a.png"></div>');
  });
  it("keeps tables, kbd, and maps className", () => {
    expect(sanitizeHtml('<kbd className="k">Ctrl</kbd>')).toBe('<kbd class="k">Ctrl</kbd>');
  });
  it("parseMdx keeps line numbers", () => {
    const { nodes } = parseMdx("a\n\n<Tabs>\n<TabItem value=\"x\">\n\nb\n\n</TabItem>\n</Tabs>");
    expect(nodes[1]).toMatchObject({ type: "component", name: "Tabs", line: 3 });
  });
});
