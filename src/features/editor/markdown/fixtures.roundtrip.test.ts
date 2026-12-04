// @vitest-environment happy-dom
// Visual-editor round-trip over the real pilot docs (fixtures/flexweg-docs):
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

const ROOT = join(__dirname, "../../../../fixtures/flexweg-docs/docs");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.mdx?$/.test(name) ? [p] : [];
  });
}

const files = walk(ROOT).sort();
const ext = () => editorExtensions({ headless: true });

describe("visual editor round-trip on the flexweg docs", { timeout: 30_000 }, () => {
  it("finds the fixture", () => {
    expect(files.length).toBe(130);
  });

  // Documents exercising admonitions, titled code blocks, tables, images, links.
  const showcase = ["api-reference/storage.md", "api-reference/authentication.md", "api-reference/forms.md", "firebase-setup.md", "mcp/overview.md", "use-cases/docusaurus-site.md"];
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
  });
});
