import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { cli } from "./testing/cli";
import { engineStatus, writeMiniProject } from "./testing/engine";

// The zero-config path end to end, on a local project folder: init → write
// docs → lint → move with link rewriting → versions / translations →
// reference generation → export / import round trip. Skips while the
// engine (src/ops, docs-fs) is still made of contract stubs.

const engine = await engineStatus();
const content = engine.store;
const publish = engine.build && engine.seed;
const FIXTURE = resolve(__dirname, "..", "fixtures", "docusaurus-sample");

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-e2e-home-"));
});

async function ok(args: string[]) {
  const r = await cli(args);
  if (r.code !== 0 || !r.body.ok) throw new Error(`agentdoc ${args.join(" ")} → ${r.code}: ${JSON.stringify(r.body.error ?? r.body.data)}`);
  return r.body.data;
}

describe.skipIf(!content)("local project, end to end", () => {
  const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-"));
  const dir = join(root, "site");
  const p = ["--project", dir];
  const d = ["--dir", dir];

  it("creates a project and writes docs", async () => {
    if (engine.seed) {
      const init = await ok(["init", dir, "--title", "E2E Docs", "--url", "https://docs.example.com"]);
      expect(init.docs).toBeGreaterThan(0);
    } else writeMiniProject(dir);
    expect(existsSync(join(dir, "agentdoc.config.json"))).toBe(true);
    expect((await cli(["init", dir])).body.error?.code).toBe("project-exists");
    const before = (await ok(["docs", "list", ...p])).total;
    const created = await ok(["docs", "create", "guides/install.md", "--title", "Install", "--set", "description=How to install.", "--body", "## Steps\n\nRun the installer.\n", ...p]);
    expect(created).toMatchObject({ filePath: "docs/guides/install.md", title: "Install" });
    expect(readFileSync(join(dir, "docs/guides/install.md"), "utf8")).toContain("title: Install");
    await ok(["docs", "create", "guides/use.md", "--title", "Use", "--body", "See [install](./install.md).\n", ...p]);
    expect((await ok(["docs", "list", ...p])).total).toBe(before + 2);
    const got = await ok(["docs", "get", "guides/install", ...p]);
    expect(got).toMatchObject({ body: expect.stringContaining("Run the installer"), headings: [expect.objectContaining({ text: "Steps" })] });
    expect(got.inboundLinks.length).toBe(1);
    await ok(["docs", "update", "guides/install", "--set", "sidebar_position=1", ...p]);
    expect((await ok(["docs", "search", "installer", ...p])).hits[0].docId).toBe("guides/install");
  });

  it.skipIf(!engine.lint)("lints", async () => {
    const lint = await cli(["lint", ...d]);
    expect([0, 1]).toContain(lint.code);
    expect(lint.body.data.stats.docs).toBeGreaterThan(0);
  });

  it("moves a doc with a plan, link rewriting and a redirect", async () => {
    const plan = await ok(["docs", "move", "guides/install", "setup/install.md", ...p]);
    expect(plan.needsConfirmation).toBe(true);
    expect(existsSync(join(dir, "docs/guides/install.md"))).toBe(true);
    const moved = await ok(["docs", "move", "guides/install", "setup/install.md", "--yes", ...p]);
    expect(moved.rewritten.length).toBe(1);
    expect(readFileSync(join(dir, "docs/guides/use.md"), "utf8")).toContain("../setup/install.md");
    expect((await ok(["redirects", "list", ...d])).redirects.length).toBe(1);
    const del = await ok(["docs", "delete", "guides/use", ...p]);
    expect(del.needsConfirmation).toBe(true);
  });

  it("changes the config only with --yes", async () => {
    expect((await ok(["config", "set", "--set", "tagline=Fast docs", ...d])).needsConfirmation).toBe(true);
    expect((await ok(["config", "get", "tagline", ...d])).value).not.toBe("Fast docs");
    await ok(["config", "set", "--set", "tagline=Fast docs", "--yes", ...d]);
    expect((await ok(["config", "get", "tagline", ...d])).value).toBe("Fast docs");
  });

  it.skipIf(!engine.versions)("releases a version", async () => {
    expect((await ok(["versions", "create", "1.0", ...d])).needsConfirmation).toBe(true);
    await ok(["versions", "create", "1.0", "--yes", ...d]);
    expect((await ok(["versions", "list", ...d])).versions.map((v: { name: string }) => v.name)).toContain("1.0");
  });

  it.skipIf(!engine.locales)("drives a translation loop", async () => {
    await ok(["locales", "add", "fr", "--label", "Français", ...d]);
    const work = await ok(["translate", "--to", "fr", "--limit", "1", ...d]);
    expect(work.items).toHaveLength(1);
    expect(work.items[0].body.length).toBeGreaterThan(0);
    const file = join(root, "fr.md");
    writeFileSync(file, `Traduction : ${work.items[0].title}\n`);
    await ok(["locales", "save", "fr", "--source", work.items[0].source, "--title", "Titre", "--body", `@${file}`, ...d]);
    const after = await ok(["translate", "--to", "fr", ...d]);
    expect(after.pending).toBe(work.pending - 1);
    expect((await ok(["locales", "status", "fr", ...d])).summary.upToDate).toBe(1);
  });

  it("generates a CLI reference idempotently and calls AI tools", async () => {
    const help = join(root, "help.json");
    writeFileSync(help, JSON.stringify((await cli(["help"])).body));
    const plan = await ok(["reference", "from-cli-help", help, "--into", "reference/cli", ...d]);
    expect(plan.needsConfirmation).toBe(true);
    expect(plan.plan.create.length).toBeGreaterThan(10);
    const applied = await ok(["reference", "from-cli-help", help, "--into", "reference/cli", "--yes", ...d]);
    expect(applied.create.length).toBe(plan.plan.create.length);
    const again = await ok(["reference", "from-cli-help", help, "--into", "reference/cli", "--yes", ...d]);
    expect(again).toMatchObject({ create: [], update: [] });
    const tool = await ok(["tools", "call", "get_doc", "--input", JSON.stringify({ ref: "reference/cli/lint" }), ...d]);
    expect(tool.result.title).toBe("agentdoc lint");
  });

  it.skipIf(!engine.importExport)("exports to Docusaurus and imports it back", async () => {
    const out = join(root, "export");
    const exported = await ok(["export", "docusaurus", out, ...d]);
    expect(exported.files).toBeGreaterThan(0);
    expect(readdirSync(out)).toEqual(expect.arrayContaining(["docs"]));
    const back = join(root, "reimported");
    const dry = await ok(["import", "docusaurus", out, "--into", back, "--dry-run"]);
    expect(dry.dryRun).toBe(true);
    const imported = await ok(["import", "docusaurus", out, "--into", back]);
    expect(imported.docs).toBe(dry.docs);
    expect((await ok(["docs", "list", "--project", back])).total).toBe((await ok(["docs", "list", ...p])).total);
  });

  it.skipIf(!engine.importExport)("imports the sample Docusaurus site with its evaluated config", async () => {
    const into = join(root, "sample");
    const report = await ok(["import", "docusaurus", FIXTURE, "--into", into]);
    expect(report.evaluated).toEqual({ config: true, sidebars: true });
    expect(report.docs).toBeGreaterThan(10);
    expect((await ok(["config", "get", "title", "--dir", into])).value).toBe("Acme Widgets Docs");
  });
});

describe.skipIf(!publish)("local build and publish, end to end", () => {
  const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-pub-"));
  const dir = join(root, "site");
  const d = ["--dir", dir];

  it("builds, then publishes to a folder with a plan and skips unchanged files", async () => {
    await ok(["init", dir]);
    const build = await ok(["build", "--out", join(root, "build"), ...d]);
    expect(build.files).toBeGreaterThan(3);
    expect(existsSync(join(root, "build", "index.html")) || existsSync(join(root, "build", "docs", "index.html"))).toBe(true);
    const out = join(root, "published");
    const plan = await ok(["publish", "--out", out, ...d]);
    expect(plan).toMatchObject({ needsConfirmation: true, plan: { upload: expect.any(Number) } });
    expect(existsSync(out)).toBe(false);
    const first = await ok(["publish", "--out", out, "--yes", "--allow-lint-errors", ...d]);
    expect(first.uploaded).toBeGreaterThan(0);
    const second = await ok(["publish", "--out", out, "--yes", "--allow-lint-errors", ...d]);
    expect(second.uploaded).toBe(0);
    const preview = await ok(["tools", "call", "build_preview", "--input", JSON.stringify({ route: "/" }), ...d]).catch(() => null);
    if (preview) expect(preview.result.html).toContain("<html");
  });
});

describe.skipIf(!content || !engine.seed)("registered site on local folders (install, doctor, deploy-admin)", () => {
  it("installs from a plan, then doctor and deploy-admin work", async () => {
    const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-install-"));
    const { fakeDist } = await import("./testing/cli");
    process.env.AGENTDOC_DIST = fakeDist(root);
    try {
      const planFile = join(root, "plan.json");
      writeFileSync(planFile, JSON.stringify({ alias: "e2e-docs", project: { location: { type: "local-folder", settings: { path: join(root, "project") } }, title: "E2E" }, hosting: { type: "local-folder", settings: { path: join(root, "www") } } }));
      expect((await ok(["install", "--plan", planFile, "--dry-run"])).dryRun).toBe(true);
      const installed = await ok(["install", "--plan", planFile]);
      expect(installed).toMatchObject({ installed: true, project: "seeded" });
      expect(existsSync(join(root, "www", "admin", "index.html"))).toBe(true);
      expect(readFileSync(join(root, "www", "admin", "config.js"), "utf8")).toContain('"backend": "docs-fs"');
      expect((await ok(["docs", "list", "--site", "e2e-docs"])).total).toBeGreaterThan(0);
      const doctor = await cli(["doctor", "--site", "e2e-docs"]);
      expect(doctor.body.data.checks.find((c: { id: string }) => c.id === "project-access").status).toBe("ok");
      expect((await ok(["deploy-admin", "--site", "e2e-docs"])).needsConfirmation).toBe(true);
    } finally {
      delete process.env.AGENTDOC_DIST;
    }
  });
});
