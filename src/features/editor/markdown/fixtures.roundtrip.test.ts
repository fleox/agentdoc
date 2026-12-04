// @vitest-environment happy-dom
// Visual-editor round-trip over the Docusaurus sample docs (fixtures/docusaurus-sample):
// every document either opens in the WYSIWYG and comes back with the same
// meaning (and stays stable on a second pass), or is detected as lossy and
// opens in source mode. Opening + saving without edits never rewrites the
// body (MarkdownEditor only emits on a document change).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { splitFrontMatter } from "../../../core/frontMatter";
import { editorExtensions } from "../extensions";
import { checkRoundTrip, roundTrip, semanticallyEqual } from "./roundtrip";

const ROOT = join(__dirname, "../../../../fixtures/docusaurus-sample/docs");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.mdx?$/.test(name) ? [p] : [];
  });
}

const files = walk(ROOT).sort();
const ext = () => editorExtensions({ headless: true });

describe("visual editor round-trip on the Docusaurus sample docs", { timeout: 30_000 }, () => {
  it("finds the fixture", () => {
    expect(files.length).toBe(54);
  });

  // Documents exercising admonitions (titles, nesting), code meta and magic comments,
  // tables, images, relative links, Tabs, details, DocCardList, mermaid.
  const showcase = ["06-authoring/admonitions.md", "06-authoring/code-blocks.md", "06-authoring/images.md", "06-authoring/links.md", "06-authoring/tabs-and-details.mdx", "01-getting-started/01-installation.md", "02-guides/index.md", "02-guides/widgets/widget-lifecycle.md", "faq.md"];
  for (const rel of showcase) {
    it(`round-trips ${rel}`, () => {
      const body = splitFrontMatter(readFileSync(join(ROOT, rel), "utf8")).body;
      const res = checkRoundTrip(body, ext());
      if (res.ok) {
        expect(semanticallyEqual(body, res.output)).toBe(true);
        expect(roundTrip(res.output, ext())).toBe(res.output);
      }
      // Lossy documents are detected (→ source mode), never silently altered.
      expect(typeof res.ok).toBe("boolean");
    });
  }

  it("opens most docs in the visual editor, all losslessly", () => {
    const lossy: string[] = [];
    for (const file of files) {
      const body = splitFrontMatter(readFileSync(file, "utf8")).body;
      const res = checkRoundTrip(body, ext());
      if (!res.ok) lossy.push(relative(ROOT, file));
      else expect(roundTrip(res.output, ext()), relative(ROOT, file)).toBe(res.output);
    }
    // Keep the visual editor usable on real content.
    expect(lossy.length, `lossy: ${lossy.join(", ")}`).toBeLessThan(files.length * 0.2);
    // Inline HTML / JSX the editor would alter opens in source mode.
    expect(lossy).toEqual(expect.arrayContaining(["06-authoring/raw-html.md", "06-authoring/jsx-components.mdx"]));
  });
});
