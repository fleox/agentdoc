import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { okCli as ok } from "./testing/cli";
import { engineStatus } from "./testing/engine";

// Versions + translations end to end: cut a version, add a locale, run
// the agent translation loop (`translate --to fr` work list → `locales
// save`), then build: /fr/ and /next/ routes exist, pages carry hreflang
// alternates and the version / locale dropdowns.

const engine = await engineStatus();

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-e2e-i18n-home-"));
});

describe.skipIf(!engine.versions || !engine.locales || !engine.build)("versions and translations", () => {
  const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-i18n-"));
  const dir = join(root, "site");
  const out = join(root, "build");
  const d = ["--dir", dir];
  const html = (p: string) => readFileSync(join(out, p), "utf8");

  it("cuts a version, adds French and translates every doc", async () => {
    await ok(["init", dir, "--title", "Multi Docs", "--url", "https://docs.example.com"]);
    await ok(["versions", "create", "1.0", "--yes", ...d]);
    expect((await ok(["versions", "list", ...d])).versions.map((v: { name: string }) => v.name)).toEqual(expect.arrayContaining(["current", "1.0"]));
    await ok(["locales", "add", "fr", "--label", "Français", ...d]);

    const work = await ok(["translate", "--to", "fr", ...d]);
    expect(work.items.length).toBeGreaterThan(1);
    expect(work.pending).toBe(work.items.length);
    for (const item of work.items as Array<{ source: string; title: string; body: string }>) {
      const file = join(root, "fr.md");
      // A "translation" that keeps the Markdown structure (links, code) intact.
      writeFileSync(file, `Version française.\n\n${item.body}`);
      await ok(["locales", "save", "fr", "--source", item.source, "--title", `${item.title} (FR)`, "--body", `@${file}`, ...d]);
    }
    expect((await ok(["translate", "--to", "fr", ...d])).pending).toBe(0);
    const status = await ok(["locales", "status", "fr", ...d]);
    expect(status.summary.upToDate).toBe(work.items.length);
  });

  it("builds /fr/ and /next/ with hreflang alternates and dropdowns", async () => {
    await ok(["build", "--out", out, "--clean", ...d]);
    // Current docs are "next" once a version exists; 1.0 is the default.
    expect(existsSync(join(out, "docs/next/getting-started/installation/index.html"))).toBe(true);
    expect(existsSync(join(out, "docs/getting-started/installation/index.html"))).toBe(true);
    expect(existsSync(join(out, "fr/docs/next/getting-started/installation/index.html"))).toBe(true);

    const fr = html("fr/docs/next/getting-started/installation/index.html");
    expect(fr).toMatch(/<html[^>]*lang="fr"/);
    expect(fr).toContain("Version française.");
    // HTML attribute names are case-insensitive (React writes hrefLang).
    expect(fr).toMatch(/<link rel="alternate" hreflang="en" href="https:\/\/docs\.example\.com\/docs\/next\/getting-started\/installation"/i);
    expect(fr).toMatch(/hreflang="fr"/i);
    expect(fr).toMatch(/hreflang="x-default"/i);
    expect(fr).toContain("https://docs.example.com/docs/next/getting-started/installation");

    const en = html("docs/next/getting-started/installation/index.html");
    expect(en).toContain('href="https://docs.example.com/fr/docs/next/getting-started/installation"');
    // Locale dropdown → the same page in French; version dropdown → 1.0 and Next.
    expect(en).toContain("Français");
    expect(en).toMatch(/href="\/fr\/docs\/next\/getting-started\/installation\/?"/);
    expect(en).toMatch(/href="\/docs\/getting-started\/installation\/?"/);
    expect(en).toContain("navbar-versions");
    expect(en).toContain("navbar-locales");
    expect(en).toContain("1.0");
    expect(en).toMatch(/Next/);
    // `versions create` / `locales add` added the dropdowns to the navbar.
    const cfg = JSON.parse(readFileSync(join(dir, "agentdoc.config.json"), "utf8"));
    expect(cfg.navbar.items.map((i: { type?: string }) => i.type)).toEqual(expect.arrayContaining(["docsVersionDropdown", "localeDropdown"]));

    const sitemap = html("sitemap.xml");
    expect(sitemap).toContain("https://docs.example.com/fr/docs/next/getting-started/installation");
    expect(existsSync(join(out, "search-index-fr.json"))).toBe(true);
  });
});
