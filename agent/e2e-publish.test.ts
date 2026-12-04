import { existsSync, mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, vi } from "vitest";
import { cli, okCli as ok, readTree } from "./testing/cli";
import { engineStatus } from "./testing/engine";
import { createFakeGithub } from "./testing/fakeGithub";
import { createFakeS3 } from "./testing/fakeS3";

// Publishing end to end, through the CLI in-process, without network:
//   (a) a local project → a local folder: plan, publish, re-publish (all
//       skipped), edit one doc (only its files uploaded), delete one
//       (stale files removed);
//   (b) the same to a fake S3 bucket and to a fake GitHub Pages repo
//       (exactly ONE commit per publish), and a project stored in a fake
//       GitHub repo (one commit per docs write, with the human message).

const engine = await engineStatus();
const ready = engine.seed && engine.build;

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-e2e-pub-home-"));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.skipIf(!ready)("publish a local project to a folder", () => {
  const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-folder-"));
  const dir = join(root, "site");
  const out = join(root, "www");
  const d = ["--dir", dir];

  it("init → write docs → lint → build", async () => {
    await ok(["init", dir, "--title", "Folder Docs", "--url", "https://docs.example.com"]);
    await ok(["docs", "create", "guides/install.md", "--title", "Install", "--set", "description=How to install.", "--body", "## Steps\n\nRun the installer.\n", ...d]);
    await ok(["docs", "create", "guides/use.md", "--title", "Use", "--set", "description=How to use it.", "--body", "Install first: [install](./install.md).\n", ...d]);
    await ok(["docs", "update", "guides/install", "--set", "sidebar_position=1", ...d]);
    await ok(["docs", "move", "guides/install", "setup/install.md", "--yes", ...d]);
    expect(readFileSync(join(dir, "docs/guides/use.md"), "utf8")).toContain("../setup/install.md");
    const lint = await cli(["lint", ...d]);
    expect(lint.body.data.stats.errors).toBe(0);
    const build = await ok(["build", "--out", join(root, "build"), ...d]);
    expect(build.routes).toBeGreaterThan(3);
    expect(existsSync(join(root, "build", "docs", "setup", "install", "index.html"))).toBe(true);
    expect(existsSync(join(root, "build", "sitemap.xml"))).toBe(true);
  });

  it("publishes with a plan, then skips everything on a second publish", async () => {
    const plan = await ok(["publish", "--out", out, ...d]);
    expect(plan).toMatchObject({ needsConfirmation: true, plan: { upload: expect.any(Number), lintErrors: 0 } });
    expect(existsSync(out)).toBe(false);
    const first = await ok(["publish", "--out", out, "--yes", ...d]);
    expect(first.uploaded).toBe(plan.plan.upload);
    expect(first.deleted).toBe(0);
    const files = readTree(out);
    expect(files.has("docs/setup/install/index.html")).toBe(true);
    expect(files.has("docs/setup/install.md")).toBe(true);
    // Age every file: a later upload shows as a fresh mtime.
    const old = new Date(Date.now() - 3600_000);
    for (const f of files.keys()) utimesSync(join(out, f), old, old);
    const second = await ok(["publish", "--out", out, "--yes", ...d]);
    expect(second).toMatchObject({ uploaded: 0, deleted: 0, skipped: first.uploaded });
    for (const f of files.keys()) expect(statSync(join(out, f)).mtimeMs).toBeLessThan(Date.now() - 1800_000);
  });

  it("uploads only what an edit changed and deletes what a removal made stale", async () => {
    await ok(["docs", "update", "setup/install", "--body", "## Steps\n\nRun the NEW installer.\n", ...d]);
    const plan = await ok(["publish", "--out", out, ...d]);
    const sample: string[] = plan.plan.uploadSample;
    expect(sample).toContain("docs/setup/install/index.html");
    expect(sample).not.toContain("docs/guides/use/index.html");
    expect(plan.plan.delete).toEqual([]);
    const third = await ok(["publish", "--out", out, "--yes", ...d]);
    expect(third.uploaded).toBe(plan.plan.upload);
    expect(third.uploaded).toBeLessThan(10);
    expect(readFileSync(join(out, "docs/setup/install/index.html"), "utf8")).toContain("NEW installer");
    expect(statSync(join(out, "docs/guides/use/index.html")).mtimeMs).toBeLessThan(Date.now() - 1800_000);

    await ok(["docs", "delete", "guides/use", "--yes", ...d]);
    const fourth = await ok(["publish", "--out", out, "--yes", ...d]);
    expect(fourth.deleted).toBeGreaterThanOrEqual(2);
    expect(existsSync(join(out, "docs/guides/use/index.html"))).toBe(false);
    expect(existsSync(join(out, "docs/guides/use.md"))).toBe(false);
    expect(existsSync(join(out, "docs/setup/install/index.html"))).toBe(true);
    // Publishing never rewrites content files: only .agentdoc/publish-state.json.
    expect(JSON.parse(readFileSync(join(dir, ".agentdoc/publish-state.json"), "utf8")).files["docs/setup/install/index.html"]).toMatch(/^[0-9a-f]{64}$/);
  });
});

// One fetch for both fakes (hosts don't overlap).
function fakeNetwork() {
  const s3 = createFakeS3({ accessKeyId: "AKTEST" });
  const gh = createFakeGithub({ login: "octo", token: "ghp_test" });
  const fetchImpl = ((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    return /fake\.test$/.test(url.hostname) ? s3.fetch(input, init) : gh.fetch(input, init);
  }) as typeof fetch;
  vi.stubGlobal("fetch", fetchImpl);
  return { s3, gh };
}

async function storeCredentials() {
  vi.stubEnv("E2E_S3_KEY", "AKTEST");
  vi.stubEnv("E2E_S3_SECRET", "secret");
  vi.stubEnv("E2E_GH_TOKEN", "ghp_test");
  await ok(["credentials", "set", "s3:e2e", "--from-env", "E2E_S3_KEY,E2E_S3_SECRET"]);
  await ok(["credentials", "set", "github:e2e", "--from-env", "E2E_GH_TOKEN"]);
}

describe.skipIf(!ready)("publish to remote hosts (fake S3, fake GitHub)", () => {
  it("S3: uploads every file once, then nothing, then only the change", async () => {
    const { s3 } = fakeNetwork();
    await storeCredentials();
    s3.createBucket("docs-site", { public: true });
    const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-s3-"));
    const plan = join(root, "plan.json");
    writeFileSync(
      plan,
      JSON.stringify({
        alias: "s3-docs",
        project: { location: { type: "local-folder", settings: { path: join(root, "project") } }, title: "S3 Docs" },
        hosting: { type: "s3", credential: "s3:e2e", settings: { bucket: "docs-site", region: "us-east-1", endpoint: s3.endpoint, forcePathStyle: true, siteUrl: s3.websiteUrl("docs-site") } },
        admin: false,
      }),
    );
    await ok(["install", "--plan", plan]);
    const site = ["--site", "s3-docs"];
    const first = await ok(["publish", "--yes", ...site]);
    expect(first.uploaded).toBeGreaterThan(5);
    expect(s3.keys("docs-site")).toEqual(expect.arrayContaining(["index.html", "sitemap.xml", "docs/getting-started/installation/index.html"]));
    const puts = () => s3.requests.filter((r) => r.startsWith("PUT ")).length;
    const before = puts();
    const second = await ok(["publish", "--yes", ...site]);
    expect(second).toMatchObject({ uploaded: 0, deleted: 0 });
    expect(puts()).toBe(before);
    await ok(["docs", "update", "getting-started/installation", "--body", "Changed intro.\n", ...site]);
    const third = await ok(["publish", "--yes", ...site]);
    expect(third.uploaded).toBeGreaterThan(0);
    expect(puts() - before).toBe(third.uploaded);
    expect(s3.text("docs-site", "docs/getting-started/installation/index.html")).toContain("Changed intro.");
  });

  it("GitHub Pages: exactly one commit per publish, none when nothing changed", async () => {
    const { gh } = fakeNetwork();
    await storeCredentials();
    gh.createRepo("octo/docs");
    gh.writeFiles("octo/docs", { "README.md": "# Docs site\n" });
    const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-gh-"));
    const plan = join(root, "plan.json");
    writeFileSync(
      plan,
      JSON.stringify({
        alias: "gh-docs",
        project: { location: { type: "local-folder", settings: { path: join(root, "project") } }, title: "GH Docs" },
        hosting: { type: "github-pages", credential: "github:e2e", settings: { owner: "octo", repo: "docs", branch: "main" } },
        admin: false,
      }),
    );
    await ok(["install", "--plan", plan]);
    const site = ["--site", "gh-docs"];
    const commits = () => gh.commits("octo/docs").length;
    // More files than one upload chunk (50): still one commit.
    for (let i = 1; i <= 16; i++) await ok(["docs", "create", `more/page-${i}.md`, "--title", `Page ${i}`, "--body", `Page ${i}.\n`, ...site]);
    const start = commits();
    const first = await ok(["publish", "--yes", ...site]);
    expect(first.uploaded).toBeGreaterThan(PUBLISH_CHUNK);
    expect(commits() - start).toBe(1);
    expect(gh.files("octo/docs").get("docs/tutorial/first-page/index.html")).toContain("<html");
    expect(gh.files("octo/docs").has(".nojekyll")).toBe(true);
    await ok(["publish", "--yes", ...site]);
    expect(commits() - start).toBe(1);
    await ok(["docs", "delete", "more/page-1", "--yes", ...site]);
    const third = await ok(["publish", "--yes", ...site]);
    expect(third.deleted).toBeGreaterThan(0);
    expect(commits() - start).toBe(2);
    expect(gh.files("octo/docs").has("docs/more/page-1/index.html")).toBe(false);
  });

  it("GitHub data repo: one commit per docs write, with the human message", async () => {
    const { gh } = fakeNetwork();
    await storeCredentials();
    gh.createRepo("octo/content");
    const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-ghdata-"));
    const plan = join(root, "plan.json");
    writeFileSync(plan, JSON.stringify({ alias: "gh-data", project: { location: { type: "github", credential: "github:e2e", settings: { owner: "octo", repo: "content", branch: "main" } }, title: "Repo Docs" } }));
    await ok(["install", "--plan", plan]);
    const site = ["--site", "gh-data"];
    const log = () => gh.commits("octo/content");
    expect(gh.files("octo/content").has("agentdoc.config.json")).toBe(true);
    const n = log().length;
    await ok(["docs", "create", "guides/setup.md", "--title", "Setup", "--body", "Steps.\n", ...site]);
    expect(log().length).toBe(n + 1);
    expect(log()[0]).toBe("Create doc guides/setup.md");
    await ok(["docs", "update", "guides/setup", "--body", "More steps.\n", ...site]);
    expect(log().length).toBe(n + 2);
    expect(log()[0]).toBe("Update doc guides/setup.md");
    expect(gh.files("octo/content").get("docs/guides/setup.md")).toContain("More steps.");
    // A read reloads from the repo: the tree + batched blob reads, not one request per file.
    gh.calls.length = 0;
    expect((await ok(["docs", "list", ...site])).total).toBeGreaterThan(1);
    const blobReads = gh.calls.filter((c) => /\/git\/blobs\/[0-9a-f]+$/.test(c));
    expect(blobReads).toEqual([]);
    expect(gh.calls.filter((c) => c.endsWith("/graphql")).length).toBeLessThanOrEqual(2);
  });
});

const PUBLISH_CHUNK = 50;
