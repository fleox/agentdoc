import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fakeDist } from "./testing/cli";

// The published package ships dist/agent only (no node_modules): the
// bundle must run with Node alone. Runs when dist/agent was built
// (`npm run build`, CI runs the tests again after the build).

const BUNDLE = resolve(__dirname, "..", "dist", "agent", "agentdoc.mjs");
const BUILTINS = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));
const has = existsSync(BUNDLE);

function run(args: string[], env: Record<string, string>) {
  const r = spawnSync(process.execPath, [BUNDLE, ...args, "--json"], { encoding: "utf8", env: { ...process.env, ...env } });
  return { code: r.status, body: JSON.parse(r.stdout.trim().split("\n").at(-1) || "{}"), stderr: r.stderr };
}

describe.skipIf(!has)("dist/agent bundle", () => {
  it("requires no package outside the bundle", () => {
    const dir = join(BUNDLE, "..");
    const files = [BUNDLE, ...readdirSync(join(dir, "chunks")).map((f) => join(dir, "chunks", f))];
    const offenders: string[] = [];
    for (const file of files) {
      const code = readFileSync(file, "utf8");
      for (const m of code.matchAll(/\brequire\d*\(\s*"([^"./][^"]*)"\s*\)|^import\s[^;]*?from\s+"([^"./][^"]*)";?$|\bimport\(\s*"([^"./][^"]*)"\s*\)/gm)) {
        const spec = m[1] ?? m[2] ?? m[3];
        // Client code generated as strings (theme scripts) may hold dynamic
        // imports of template placeholders or URLs: not Node imports.
        if (spec.includes("${") || /^https?:/.test(spec)) continue;
        if (!BUILTINS.has(spec) && !BUILTINS.has(spec.split("/")[0])) offenders.push(`${file.slice(dir.length + 1)}: ${spec}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("answers help --json and registers a site", () => {
    const root = mkdtempSync(join(tmpdir(), "agentdoc-bundle-"));
    const env = { AGENTDOC_HOME: join(root, "home"), AGENTDOC_DIST: fakeDist(root) };
    const help = run(["help"], env);
    expect(help.code).toBe(0);
    expect(help.body.data.name).toBe("agentdoc");
    expect(help.body.data.commands.map((c: { name: string }) => c.name)).toEqual(expect.arrayContaining(["help", "version", "site", "credentials", "init", "docs", "lint", "publish", "mcp"]));
    expect(run(["tools", "list"], env).body.data.tools.length).toBeGreaterThan(20);
    expect(run(["nope"], env).code).toBe(2);
    const add = run(["site", "add", "b", "--runtime", JSON.stringify({ backend: "local" })], env);
    expect(add.body).toMatchObject({ ok: true, data: { alias: "b", runtime: { backend: "local" } } });
    expect(run(["site", "list"], env).body.data.sites).toHaveLength(1);
  });
});
