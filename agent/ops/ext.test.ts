// `agentdoc ext …` and `agentdoc appearance …` end to end on a local project
// folder: scaffold, check, pack, install (plan → --yes), the CLI build using
// the installed extensions (same output as the admin), preview, appearance
// set / get / preset / logo / reset, disable, export, uninstall.

import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import JSZip from "jszip";
import { build } from "vite";
import { setExtensionSync } from "../../src/extensions/assets";
import { deactivateAllExtensions } from "../../src/extensions/registry";
import { setCodeThemes } from "../../src/publish/highlight";
import { cli } from "../testing/cli";

const root = resolve(__dirname, "../..");
const tmp = mkdtempSync(join(tmpdir(), "agentdoc-ext-cli-"));

async function ok(args: string[]) {
  const r = await cli(args);
  if (r.code !== 0 || !r.body.ok) throw new Error(`agentdoc ${args.join(" ")} → ${r.code}: ${JSON.stringify(r.body.error ?? r.body.data)}`);
  return r.body.data;
}

// Builds an example of external/ into a ZIP (what `npm run build:examples` does).
async function exampleZip(dir: string): Promise<string> {
  const abs = resolve(root, dir);
  type Out = { output: { type: string; fileName: string; code?: string }[] };
  const result = (await build({ root: abs, configFile: resolve(abs, "vite.config.ts"), mode: "production", logLevel: "silent", build: { write: false } })) as Out | Out[];
  const bundle = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output).find((o) => o.fileName === "bundle.js")!.code!;
  const manifest = JSON.parse(readFileSync(resolve(abs, "manifest.json"), "utf8"));
  const zip = new JSZip();
  zip.file("manifest.json", JSON.stringify(manifest));
  zip.file("bundle.js", bundle);
  if (manifest.style) zip.file("style.css", readFileSync(resolve(abs, "src/style.css"), "utf8"));
  if (manifest.client) zip.file("client.js", readFileSync(resolve(abs, "src/client.js"), "utf8"));
  const file = join(tmp, `${manifest.id}.zip`);
  writeFileSync(file, await zip.generateAsync({ type: "uint8array" }));
  return file;
}

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-ext-home-"));
});

afterAll(async () => {
  setExtensionSync(null);
  deactivateAllExtensions();
  await setCodeThemes(null);
});

describe("agentdoc ext / appearance", () => {
  const dir = join(tmp, "site");
  const d = ["--dir", dir];

  it("scaffolds projects of every kind", async () => {
    for (const kind of ["theme", "component", "module"]) {
      const into = join(tmp, `my-${kind}`);
      const res = await ok(["ext", "new", kind, `my-${kind}`, "--into", into]);
      expect(res.files).toEqual(expect.arrayContaining(["manifest.json", "package.json", "vite.config.ts", "types/agentdoc-runtime.d.ts", "src/style.css"]));
      const pkg = JSON.parse(readFileSync(join(into, "package.json"), "utf8"));
      expect(pkg.scripts.check).toMatch(/^npx -y @fleox-agent-doc\/agentdoc@\d+\.\d+\.\d+ ext check \.$/);
    }
    expect((await cli(["ext", "new", "theme", "default", "--into", join(tmp, "x")])).body.error?.code).toBe("usage");
    expect((await cli(["ext", "new", "plugin", "x-y"])).code).toBe(2);
    // A scaffolded project is not built yet.
    expect((await cli(["ext", "check", join(tmp, "my-theme")])).body.data?.errors?.[0]?.code ?? (await cli(["ext", "check", join(tmp, "my-theme")])).body.error?.code).toBeTruthy();
  });

  it("checks, installs, builds with, previews, disables, exports and uninstalls extensions", async () => {
    const [paper, endpoint, feedback] = await Promise.all([exampleZip("external/themes/paper"), exampleZip("external/components/api-endpoint"), exampleZip("external/modules/feedback")]);
    const report = await ok(["ext", "check", endpoint]);
    expect(report).toMatchObject({ valid: true, kind: "component", registered: { components: ["ApiEndpoint", "Param"] } });
    expect(report.demo.pages).toBeGreaterThan(1);
    const fb = await ok(["ext", "check", feedback]);
    expect(fb.registered).toMatchObject({ aiTools: ["feedback_settings"], filters: ["page.html"], settingsPage: true });
    expect(fb.toolCalls).toEqual([{ name: "feedback_settings", ok: true }]);

    await ok(["init", dir, "--title", "Ext Docs", "--url", "https://docs.example.com"]);
    const plan = await ok(["ext", "install", paper, ...d]);
    expect(plan).toMatchObject({ needsConfirmation: true, plan: { id: "paper", kind: "theme", mode: "install" } });
    expect(existsSync(join(dir, ".agentdoc/extensions/paper.json"))).toBe(false);
    const installed = await ok(["ext", "install", paper, "--select", "--yes", ...d]);
    expect(installed).toMatchObject({ id: "paper", enabled: true, selected: true, load: { status: "loaded" } });
    expect(existsSync(join(dir, ".agentdoc/extensions/paper.json"))).toBe(true);
    await ok(["ext", "install", endpoint, "--yes", ...d]);
    await ok(["ext", "install", feedback, "--yes", ...d]);
    const list = await ok(["ext", "list", ...d]);
    expect(list.map((e: { id: string; load: string }) => [e.id, e.load])).toEqual([
      ["api-endpoint", "loaded"],
      ["feedback", "loaded"],
      ["paper", "loaded"],
    ]);

    await ok(["docs", "create", "api.mdx", "--title", "API", "--body", '<ApiEndpoint method="GET" path="/v1/ping" summary="Ping" />\n', ...d]);
    const out = join(tmp, "build");
    await ok(["build", "--out", out, ...d]);
    const page = readFileSync(join(out, "docs/api/index.html"), "utf8");
    expect(page).toContain('class="paper-layout');
    expect(page).toContain('<span class="api-endpoint-method">GET</span>');
    expect(page).toContain('class="adoc-feedback"');
    expect(readFileSync(join(out, "theme-assets/paper.css"), "utf8")).toContain(".api-endpoint");

    // Appearance through the CLI.
    expect((await ok(["appearance", "set", "--accent", "#0f766e", ...d])).needsConfirmation).toBe(true);
    const set = await ok(["appearance", "set", "--accent", "#0f766e", "--code-theme", "vitesse", "--yes", ...d]);
    expect(set.explicit).toMatchObject({ accent: "#0f766e", codeTheme: "vitesse", preset: "custom" });
    writeFileSync(join(tmp, "logo.png"), PNG);
    await ok(["appearance", "logo", join(tmp, "logo.png"), "--yes", ...d]);
    expect((await ok(["appearance", "get", ...d])).explicit.logo).toMatch(/^\(image/);
    expect((await ok(["appearance", "preset", ...d])).length).toBeGreaterThan(3);
    await ok(["appearance", "preset", "ocean", "--yes", ...d]);
    await ok(["build", "--out", out, ...d]);
    expect(readFileSync(join(out, "theme-assets/paper.css"), "utf8")).toContain("--ad-primary-dark: #0891b2"); // ocean accent (dark mode step)
    expect(readdirSync(join(out, "theme-assets/brand")).some((f) => f.startsWith("logo-"))).toBe(true);
    expect((await cli(["appearance", "set", "--accent", "red", "--yes", ...d])).code).not.toBe(0);
    await ok(["appearance", "reset", "--branding", "--yes", ...d]);
    expect(existsSync(join(dir, ".agentdoc/config/appearance.json"))).toBe(false);

    // Preview: the demo site with the theme + component, into a folder.
    const preview = await ok(["ext", "preview", paper, endpoint, "--out", join(tmp, "preview")]);
    expect(preview.failed).toEqual([]);
    expect(preview.demoPage).toBe("/docs/extension-demo");
    expect(readFileSync(join(tmp, "preview/docs/extension-demo/index.html"), "utf8")).toContain("api-endpoint");

    // Disable / export / uninstall.
    await ok(["ext", "disable", "feedback", "--yes", ...d]);
    await ok(["build", "--out", out, ...d]);
    expect(readFileSync(join(out, "docs/api/index.html"), "utf8")).not.toContain("adoc-feedback");
    const exported = await ok(["ext", "export", "api-endpoint", "--out", join(tmp, "export.zip"), ...d]);
    expect(exported.bytes).toBeGreaterThan(500);
    expect((await ok(["ext", "uninstall", "paper", ...d])).plan.note).toMatch(/site theme/);
    await ok(["ext", "uninstall", "paper", "--yes", ...d]);
    expect(existsSync(join(dir, ".agentdoc/extensions/paper.json"))).toBe(false);
    expect((await cli(["ext", "enable", "nope", "--yes", ...d])).body.error?.code).toBeTruthy();
  }, 180_000);
});
