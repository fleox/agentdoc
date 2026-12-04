import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { okCli as ok, readTree } from "./testing/cli";
import { engineStatus } from "./testing/engine";

// Docusaurus round trip on the sample site: import fixtures/docusaurus-sample →
// export docusaurus → import the export again. The two AgentDoc projects
// must hold the same docs (files byte for byte), sidebars and config.

const engine = await engineStatus();
const FIXTURE = resolve(__dirname, "..", "fixtures", "docusaurus-sample");

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-e2e-rt-home-"));
});

describe.skipIf(!engine.importExport)("Docusaurus import → export → import", () => {
  it("is lossless for docs, sidebars and config", async () => {
    const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-rt-"));
    const first = join(root, "first");
    const exported = join(root, "exported");
    const second = join(root, "second");

    const a = await ok(["import", "docusaurus", FIXTURE, "--into", first]);
    expect(a.docs).toBe(54);
    const ex = await ok(["export", "docusaurus", exported, "--dir", first]);
    expect(ex.files).toBeGreaterThan(54);
    const b = await ok(["import", "docusaurus", exported, "--into", second]);
    expect(b).toMatchObject({ docs: a.docs, categories: a.categories, blog: a.blog, pages: a.pages, versions: a.versions, locales: a.locales });

    // Same project files (docs, categories, sidebars, config…), byte for byte —
    // except one documented loss: the classic preset's `theme.customCss` is not
    // exported (custom CSS files are not part of an AgentDoc project).
    const skip = (rel: string) => rel === ".agentdoc";
    const cfgA = JSON.parse(readFileSync(join(first, "agentdoc.config.json"), "utf8"));
    expect(cfgA.extra.presetClassic.theme).toEqual({ customCss: "./src/css/custom.css" });
    delete cfgA.extra.presetClassic;
    writeFileSync(join(first, "agentdoc.config.json"), JSON.stringify(cfgA, null, 2) + "\n");
    const filesA = readTree(first, skip);
    const filesB = readTree(second, skip);
    expect([...filesB.keys()].sort()).toEqual([...filesA.keys()].sort());
    const differing = [...filesA].filter(([p, buf]) => !buf.equals(filesB.get(p)!)).map(([p]) => p);
    expect(differing).toEqual([]);

    // And the same model through the engine.
    const listA = await ok(["docs", "list", "--project", first]);
    const listB = await ok(["docs", "list", "--project", second]);
    expect(listB.docs).toEqual(listA.docs);
    expect(await ok(["sidebars", "get", "--dir", second])).toEqual(await ok(["sidebars", "get", "--dir", first]));
    expect(await ok(["config", "get", "--dir", second])).toEqual(await ok(["config", "get", "--dir", first]));
  });
});
