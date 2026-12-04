import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { runMcp } from "./commands/tools";
import { cli, okCli as ok } from "./testing/cli";
import { engineStatus } from "./testing/engine";

// Extension AI tools reach every front door of the CLI: a project with the
// example `feedback` module installed (external/modules/feedback, built by
// `npm run build:examples` → dist/extensions/feedback-<v>.zip) exposes its
// `feedback_settings` tool in `tools list`, `tools call` and over MCP.
// Skips when the example ZIP or the runtime stubs were not built.

const engine = await engineStatus();
const ZIP = resolve(__dirname, "..", "dist", "extensions", "feedback-1.0.0.zip");
const RUNTIME = [resolve(__dirname, "..", "dist", "admin", "runtime", "agentdoc-runtime.js"), resolve(__dirname, "..", "public", "runtime", "agentdoc-runtime.js")].some(existsSync);

beforeAll(() => {
  process.env.AGENTDOC_HOME = mkdtempSync(join(tmpdir(), "agentdoc-e2e-ext-home-"));
});

describe.skipIf(!engine.seed || !existsSync(ZIP) || !RUNTIME)("extension AI tools in tools list / call and MCP", () => {
  it("exposes the feedback module's AI tool once the module is installed", async () => {
    const dir = join(mkdtempSync(join(tmpdir(), "agentdoc-e2e-ext-")), "site");
    await ok(["init", dir]);
    const d = ["--dir", dir];
    const before = (await ok(["tools", "list", ...d])).tools.map((t: { name: string }) => t.name);
    expect(before).not.toContain("feedback_settings");

    expect((await ok(["ext", "install", ZIP, ...d])).needsConfirmation).toBe(true);
    await ok(["ext", "install", ZIP, "--yes", ...d]);

    const after = (await ok(["tools", "list", ...d])).tools.map((t: { name: string }) => t.name);
    expect(after).toContain("feedback_settings");
    const called = await cli(["tools", "call", "feedback_settings", "--input", "{}", ...d]);
    expect(called.body.ok).toBe(true);

    const input = new PassThrough();
    const lines: string[] = [];
    const done = runMcp({ dir }, { input, write: (l) => void lines.push(l), log: () => undefined });
    input.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } } }) + "\n");
    input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n");
    for (let i = 0; i < 500 && !lines.some((l) => JSON.parse(l).id === 2); i++) await new Promise((r) => setTimeout(r, 10));
    input.end();
    await done;
    const list = lines.map((l) => JSON.parse(l)).find((r) => r.id === 2);
    expect(list.result.tools.map((t: { name: string }) => t.name)).toContain("feedback_settings");
  }, 60_000);
});
