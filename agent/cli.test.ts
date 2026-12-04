import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { COMMANDS } from "./commands";
import { fieldsInput, parseScalar } from "./commands/util";
import { cli } from "./testing/cli";

// The JSON contract agents rely on: exactly one {ok,data} / {ok:false,
// error:{code,message,hint}} object on stdout, logs on stderr, exit 2 for
// usage errors, help --json listing every command with its arguments.

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-cli-"));
});

const REQUIRED = [
  "help", "version", "status", "options", "install", "init", "credentials", "site", "doctor", "serve", "deploy-admin",
  "docs", "categories", "sidebars", "versions", "locales", "translate", "blog", "pages", "assets", "config", "redirects", "reference",
  "lint", "build", "publish", "import", "export", "tools", "mcp", "appearance", "ext",
];

describe("CLI contract", () => {
  it("help --json lists every command with usage, options and subcommands", async () => {
    const r = await cli(["help"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toHaveLength(1);
    const names = r.body.data.commands.map((c: { name: string }) => c.name);
    expect(names).toEqual(expect.arrayContaining(REQUIRED));
    const site = r.body.data.commands.find((c: { name: string }) => c.name === "site");
    expect(site.subcommands.map((s: { name: string }) => s.name)).toEqual(["list", "show", "add", "use", "rename", "forget", "credentials", "runtime"]);
    expect(site.options.map((o: { name: string }) => o.name)).toEqual(expect.arrayContaining(["admin-url", "runtime", "data-credential", "user"]));
    for (const c of r.body.data.commands) {
      expect(c.usage.startsWith(c.name)).toBe(true);
      expect(c.summary.length).toBeGreaterThan(10);
    }
    const one = await cli(["help", "site"]);
    expect(one.body.data.commands).toHaveLength(1);
    expect((await cli(["site", "--help"])).body.data.commands[0].name).toBe("site");
  });

  it("prints the version", async () => {
    const r = await cli(["version"]);
    expect(r.body).toMatchObject({ ok: true, data: { version: expect.stringMatching(/^\d+\.\d+\.\d+/), dataSchema: 1 } });
  });

  it("exits 2 with an error object on usage errors", async () => {
    const cases: [string[], string][] = [
      [["nope"], "unknown-command"],
      [["help", "--bogus"], "usage"],
      [["site", "frobnicate"], "usage"],
      [["site", "use"], "usage"],
      [["site", "add", "x"], "usage"],
      [["credentials", "set", "nope:x"], "invalid-account"],
      [["credentials", "set", "firebase:x"], "invalid-account"],
      [["init"], "usage"],
      [["init", "x", "--template", "fancy"], "usage"],
      [["docs", "get"], "usage"],
      [["docs", "frobnicate"], "usage"],
      [["docs", "move", "a"], "usage"],
      [["docs", "create", "a.md", "--format", "html"], "usage"],
      [["docs", "update", "a"], "usage"],
      [["translate"], "usage"],
      [["lint", "--min-severity", "loud"], "usage"],
      [["reference", "from-openapi", "spec.json"], "usage"],
      [["reference", "from-nothing", "x"], "usage"],
      [["import", "nope"], "usage"],
      [["import", "docusaurus"], "usage"],
      [["export", "pdf", "x"], "usage"],
      [["config", "set"], "usage"],
      [["install"], "usage"],
      [["tools", "call", "no_such_tool"], "usage"],
      [["tools", "frobnicate"], "usage"],
      [["versions", "create"], "usage"],
      [["locales", "save", "fr"], "usage"],
    ];
    for (const [args, code] of cases) {
      const r = await cli(args);
      expect({ args, exit: r.code }).toEqual({ args, exit: 2 });
      expect(r.stdout).toHaveLength(1);
      expect(r.body).toMatchObject({ ok: false, error: { code, message: expect.any(String) } });
    }
  });

  it("fails with site-not-found + a hint when nothing is registered", async () => {
    const r = await cli(["site", "show"]);
    expect(r.code).toBe(1);
    expect(r.body.error).toMatchObject({ code: "site-not-found", hint: expect.stringContaining("site add") });
  });

  it("stores credentials without ever printing them", async () => {
    process.env.T_TOKEN = "ghp_supersecret";
    const set = await cli(["credentials", "set", "github:me", "--from-env", "T_TOKEN"]);
    expect(set.body.data).toEqual({ account: "github:me", type: "github", fields: ["token"] });
    const list = await cli(["credentials", "list"]);
    expect(JSON.stringify(list.body)).not.toContain("supersecret");
    expect((await cli(["credentials", "remove", "github:me"])).body.data.removed).toBe(true);
    expect((await cli(["credentials", "set", "s3:x", "--from-env", "ONLY_ONE"])).code).toBe(2);
  });

  it("registers a docs site from its runtime config, without secrets", async () => {
    const runtime = { backend: "docs-fs", connector: "git-pages", settings: { provider: "github", owner: "acme", repo: "docs", branch: "main", token: "ghp_leak" }, hosting: { connectorId: "s3", settings: { bucket: "site" } } };
    const add = await cli(["site", "add", "acme-docs", "--runtime", JSON.stringify(runtime)]);
    expect(add.code).toBe(0);
    expect(add.body.data).toMatchObject({ alias: "acme-docs", runtime: { backend: "docs-fs", connector: "git-pages" }, hosting: { connectorId: "s3" } });
    expect(add.body.data.warnings.join(" ")).toContain("No credential can open the docs project");
    const list = await cli(["site", "list"]);
    expect(list.body.data.sites).toEqual([expect.objectContaining({ alias: "acme-docs", backend: "docs-fs", location: "git-pages", default: false })]);
    expect((await cli(["site", "use", "acme-docs"])).body.data.default).toBe("acme-docs");
    expect((await cli(["site", "rename", "acme-docs", "acme"])).code).toBe(0);
    expect((await cli(["site", "show"])).body.data.alias).toBe("acme");
    expect((await cli(["site", "forget", "acme"])).body.data.removed).toBe(true);
    expect((await cli(["site", "add", "bad", "--runtime", '{"backend":"git-json"}'])).body.error?.code).toBe("config-invalid");
  });

  it("documents the install choices and validates plans before touching anything", async () => {
    const opts = await cli(["options"]);
    expect(opts.code).toBe(0);
    expect(opts.body.data.locations.map((l: { id: string }) => l.id)).toEqual(["github", "gitlab", "s3", "local-folder"]);
    expect(opts.body.data.hostings.map((h: { id: string }) => h.id)).toContain("github-pages");
    expect(opts.body.data.plan.example.alias).toBe("acme-docs");
    const dir = mkdtempSync(join(tmpdir(), "agentdoc-plan-"));
    const write = (plan: unknown) => {
      const f = join(dir, `p${Math.random()}.json`);
      writeFileSync(f, JSON.stringify(plan));
      return f;
    };
    const secret = await cli(["install", "--plan", write({ alias: "x", project: { location: { type: "github", settings: { owner: "a", repo: "b", token: "ghp_x" } } } })]);
    expect(secret.body.error).toMatchObject({ code: "invalid-plan", message: expect.stringContaining("token") });
    const noCred = await cli(["install", "--plan", write({ alias: "x", project: { location: { type: "github", settings: { owner: "a", repo: "b" } } } })]);
    expect(noCred.body.error).toMatchObject({ code: "invalid-plan", message: expect.stringContaining("credential") });
    const relative = await cli(["install", "--plan", write({ alias: "x", project: { location: { type: "local-folder", settings: { path: "docs" } } } })]);
    expect(relative.body.error?.code).toBe("invalid-plan");
    const same = await cli(["install", "--plan", write({ alias: "x", project: { location: { type: "local-folder", settings: { path: dir } } }, hosting: { type: "local-folder", settings: { path: dir } } })]);
    expect(same.body.error?.message).toContain("project folder itself");
    expect((await cli(["install", "--plan", join(dir, "missing.json")])).body.error?.code).toBe("invalid-plan");
  });

  it("answers unknown ext / appearance actions with a usage error", async () => {
    for (const cmd of ["ext", "appearance"]) {
      const r = await cli([cmd, "nope"]);
      expect(r.code).toBe(2);
      expect(r.body.error).toMatchObject({ code: "usage", hint: expect.stringContaining("Actions:") });
    }
  });

  it("refuses a folder that is not a project, with a hint", async () => {
    const empty = mkdtempSync(join(tmpdir(), "agentdoc-noproj-"));
    const r = await cli(["docs", "list", "--project", empty]);
    expect(r.code).toBe(2);
    expect(r.body.error).toMatchObject({ code: "not-a-project", hint: expect.stringContaining("agentdoc init") });
  });

  it("lists the AI tools without a site", async () => {
    const r = await cli(["tools", "list"]);
    expect(r.code).toBe(0);
    expect(r.body.data.tools.map((t: { name: string }) => t.name)).toEqual(expect.arrayContaining(["get_doc", "lint_docs", "publish_site"]));
    expect(r.body.data.tools.find((t: { name: string }) => t.name === "publish_site").mutating).toBe(true);
  });

  it("every subcommand usage starts with its command", () => {
    for (const c of COMMANDS) for (const s of c.subcommands ?? []) expect(s.usage.startsWith(`${c.name} `) || s.usage === `${c.name} ${s.name}`).toBe(true);
  });
});

describe("option parsing", () => {
  it("parses scalars and --set values", () => {
    expect(parseScalar("00123")).toBe("00123");
    expect(parseScalar("+33612")).toBe("+33612");
    expect(parseScalar("42")).toBe(42);
    expect(parseScalar("null")).toBeNull();
    expect(parseScalar('["a"]')).toEqual(["a"]);
    expect(parseScalar("2024-01-01")).toBe("2024-01-01");
    expect(fieldsInput({ fields: '{"a":1}', set: ["b=x=y", "a=2"] })).toEqual({ a: 2, b: "x=y" });
  });
});
