import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { runMcp } from "./commands/tools";
import { okCli as ok } from "./testing/cli";
import { engineStatus } from "./testing/engine";

// An MCP session against a real local project: initialize, tools/list,
// tools/call create_doc → lint_docs → build_preview → publish_site (dry
// run). In-process over a stream pair (always), and over the real stdio
// of the bundled CLI when dist/agent was built.

const engine = await engineStatus();
const BUNDLE = resolve(__dirname, "..", "dist", "agent", "agentdoc.mjs");

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-e2e-mcp-home-"));
});

interface Rpc {
  id?: number;
  result?: Record<string, unknown> & { content?: Array<{ type: string; text: string }>; structuredContent?: Record<string, unknown>; isError?: boolean };
  error?: { code: number; message: string };
}

// A project with a local-folder hosting recorded (publish_site needs one).
async function project(): Promise<{ dir: string; www: string }> {
  const root = mkdtempSync(join(tmpdir(), "agentdoc-e2e-mcp-"));
  const dir = join(root, "site");
  const www = join(root, "www");
  await ok(["init", dir, "--title", "MCP Docs", "--url", "https://docs.example.com"]);
  mkdirSync(join(dir, ".agentdoc", "config"), { recursive: true });
  writeFileSync(join(dir, ".agentdoc", "config", "hosting.json"), JSON.stringify({ connectorId: "local-folder", settings: { path: www } }, null, 2));
  return { dir, www };
}

// Drives a session: `send` writes one request line, answers are collected.
function session(write: (line: string) => void, lines: string[]) {
  let id = 0;
  const request = async (method: string, params?: unknown): Promise<Rpc> => {
    const my = ++id;
    write(JSON.stringify({ jsonrpc: "2.0", id: my, method, ...(params ? { params } : {}) }));
    for (let i = 0; i < 1000; i++) {
      const hit = lines.map((l) => JSON.parse(l) as Rpc).find((r) => r.id === my);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`no answer to ${method}`);
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await request("tools/call", { name, arguments: args });
    if (r.error) throw new Error(`${name}: ${r.error.message}`);
    return r.result!;
  };
  return { request, call, notify: (method: string) => write(JSON.stringify({ jsonrpc: "2.0", method })) };
}

async function scenario(s: ReturnType<typeof session>, dir: string, www: string) {
  const init = await s.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } });
  expect(init.result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "agentdoc" } });
  s.notify("notifications/initialized");

  const list = await s.request("tools/list");
  const names = (list.result!.tools as Array<{ name: string }>).map((t) => t.name);
  expect(names).toEqual(expect.arrayContaining(["create_doc", "lint_docs", "build_preview", "publish_site", "get_doc"]));

  const created = await s.call("create_doc", { path: "guides/mcp.md", title: "From MCP", frontMatter: { description: "Written over MCP." }, body: "## Hello\n\nWritten by an agent. See [installation](../getting-started/installation.md).\n" });
  expect(created.isError).not.toBe(true);
  expect(readFileSync(join(dir, "docs/guides/mcp.md"), "utf8")).toContain("title: From MCP");

  const lint = await s.call("lint_docs");
  expect(lint.isError).not.toBe(true);
  expect((lint.structuredContent as { stats: { errors: number } }).stats.errors).toBe(0);

  const preview = await s.call("build_preview", { ref: "guides/mcp" });
  const html = String((preview.structuredContent as { html: string }).html);
  expect(html).toContain("<h1>From MCP</h1>");
  expect(html).toContain('href="/docs/getting-started/installation"');

  const plan = await s.call("publish_site");
  expect(plan.structuredContent).toMatchObject({ needsConfirmation: true, dryRun: true, lintErrors: 0 });
  expect((plan.structuredContent as { plan: { upload: number } }).plan.upload).toBeGreaterThan(5);
  // A dry run touches nothing.
  expect(existsSync(www)).toBe(false);

  const missing = await s.call("get_doc", { ref: "nope/nope" });
  expect(missing.isError).toBe(true);
}

describe.skipIf(!engine.seed || !engine.build)("MCP session on a local project", () => {
  it("in-process: initialize, tools/list, create_doc, lint_docs, build_preview, publish_site (dry run)", async () => {
    const { dir, www } = await project();
    const input = new PassThrough();
    const lines: string[] = [];
    const logs: string[] = [];
    const done = runMcp({ dir }, { input, write: (l) => void lines.push(l), log: (m) => void logs.push(m) });
    await scenario(session((l) => input.write(l + "\n"), lines), dir, www);
    input.end();
    expect(await done).toBe(0);
    expect(logs.join("\n")).toContain("serving");
  });

  it.skipIf(!existsSync(BUNDLE))("over the real stdio of the bundled CLI", async () => {
    const { dir, www } = await project();
    const child = spawn(process.execPath, [BUNDLE, "mcp", "--dir", dir], { env: { ...process.env }, stdio: ["pipe", "pipe", "pipe"] });
    const lines: string[] = [];
    let buf = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) lines.push(line);
      }
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (c: string) => (stderr += c));
    try {
      await scenario(session((l) => child.stdin.write(l + "\n"), lines), dir, www);
    } finally {
      child.stdin.end();
      await new Promise((r) => child.on("exit", r));
    }
    // stdout carries JSON-RPC only; logs go to stderr.
    for (const l of lines) expect(() => JSON.parse(l)).not.toThrow();
    expect(stderr).toContain("[agentdoc mcp] serving");
  }, 30_000);
});
