import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cli, fakeDist, okCli as ok } from "./testing/cli";
import { engineStatus } from "./testing/engine";

// A hosted site on local folders, the way the install skill sets it up:
// install --plan (project folder + hosting folder + admin), deploy-admin,
// then doctor reports every check green (ok or skipped — no warn / fail).

const engine = await engineStatus();

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-e2e-inst-home-"));
});

describe.skipIf(!engine.seed || !engine.build)("install on local folders, deploy-admin, doctor", () => {
  it("is all green after install + publish + deploy-admin", async () => {
    const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-inst-"));
    process.env.AGENTDOC_DIST = fakeDist(root, "0.1.0");
    try {
      const www = join(root, "www");
      const planFile = join(root, "plan.json");
      writeFileSync(
        planFile,
        JSON.stringify({
          alias: "local-docs",
          project: { location: { type: "local-folder", settings: { path: join(root, "project") } }, title: "Local Docs", url: "https://docs.example.com" },
          hosting: { type: "local-folder", settings: { path: www }, adminFolder: "admin" },
        }),
      );
      const dry = await ok(["install", "--plan", planFile, "--dry-run"]);
      expect(dry.dryRun).toBe(true);
      expect(existsSync(join(root, "project"))).toBe(false);
      const installed = await ok(["install", "--plan", planFile]);
      expect(installed).toMatchObject({ installed: true, project: "seeded" });
      expect(existsSync(join(www, "admin", "index.html"))).toBe(true);

      const site = ["--site", "local-docs"];
      const deploy = await ok(["deploy-admin", ...site]);
      expect(deploy.needsConfirmation).toBe(true);
      await ok(["deploy-admin", "--yes", ...site]);
      const config = readFileSync(join(www, "admin", "config.js"), "utf8");
      expect(config).toContain('"backend": "docs-fs"');
      expect(config).not.toMatch(/"(token|secretAccessKey|accessKeyId|passphrase)"/);
      expect(JSON.parse(readFileSync(join(www, "admin", "version.json"), "utf8")).version).toBe("0.1.0");

      const published = await ok(["publish", "--yes", ...site]);
      expect(published.uploaded).toBeGreaterThan(5);
      expect(existsSync(join(www, "index.html"))).toBe(true);
      // The admin lives next to the site and is never deleted by a publish.
      expect(existsSync(join(www, "admin", "index.html"))).toBe(true);

      const doctor = await cli(["doctor", ...site]);
      expect(doctor.code).toBe(0);
      const checks = doctor.body.data.checks as Array<{ id: string; status: string; message: string }>;
      const notGreen = checks.filter((c) => c.status !== "ok" && c.status !== "skip");
      expect(notGreen).toEqual([]);
      expect(checks.map((c) => c.id)).toEqual(expect.arrayContaining(["config", "project-access", "project", "lint", "admin", "config-js"]));
    } finally {
      delete process.env.AGENTDOC_DIST;
    }
  });
});
