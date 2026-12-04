import { PassThrough } from "node:stream";
import type { AiTool } from "../../src/ai/tools";
import { AI_TOOLS } from "../../src/ai/tools";
import { OpsError, type OpsContext } from "../../src/ops/context";
import { createMcpServer, serveStdio, type JsonRpcResponse, type McpResource } from "./server";

// MCP over an in-process stdio pair: handshake, tools/list (annotations,
// read-only mode), tools/call (structured result + text, tool errors as
// isError results), resources and prompts. Tools and resources are fakes:
// the protocol is tested independently of the engine.

const FAKE_TOOLS: AiTool[] = [
  { name: "search_docs", description: "Search the docs (fake).", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] }, mutating: false, handler: (_c, i) => ({ hits: [{ title: `About ${String(i.query)}` }] }) },
  { name: "get_doc", description: "Read a doc (fake).", inputSchema: { type: "object", properties: { ref: { type: "string" } }, required: ["ref"] }, mutating: false, handler: () => { throw new OpsError("notFound", "No doc nope."); } },
  { name: "create_doc", description: "Create a doc (fake).", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] }, mutating: true, handler: (_c, i) => ({ created: i.path }) },
  { name: "delete_doc", description: "Delete a doc (fake).", inputSchema: { type: "object", properties: { ref: { type: "string" } } }, mutating: true, handler: () => ({ ok: true }) },
  { name: "list_versions", description: "Versions (fake).", inputSchema: { type: "object", properties: {} }, mutating: false, handler: () => ["current"] },
];

const RESOURCES: McpResource[] = [
  { uri: "agentdoc://config", name: "config", title: "Config", description: "fake", mimeType: "application/json", read: () => ({ config: { title: "Docs" } }) },
  { uri: "agentdoc://sidebars", name: "sidebars", title: "Sidebars", description: "fake", mimeType: "application/json", read: () => ({ sidebars: { docs: [] } }) },
  { uri: "agentdoc://lint", name: "lint", title: "Lint", description: "fake", mimeType: "application/json", read: () => ({ issues: [], stats: { errors: 0 } }) },
];

async function setup(readOnly = false) {
  let writes = 0;
  const ctx = { store: {}, user: null, now: () => 0 } as unknown as OpsContext;
  const server = createMcpServer({
    readOnly,
    tools: FAKE_TOOLS,
    resources: RESOURCES,
    call: async (c, name, input) => FAKE_TOOLS.find((t) => t.name === name)!.handler(c, input),
    backend: {
      serverName: "agentdoc",
      version: "0.1.0",
      siteLabel: "test",
      context: async () => ctx,
      withWrite: async (fn) => {
        writes++;
        return fn();
      },
    },
  });
  const input = new PassThrough();
  const lines: string[] = [];
  const done = serveStdio(server, input, (l) => void lines.push(l));
  let nextId = 1;
  const request = async (method: string, params?: unknown): Promise<JsonRpcResponse> => {
    const id = nextId++;
    input.write(JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }) + "\n");
    for (let i = 0; i < 200; i++) {
      const hit = lines.map((l) => JSON.parse(l) as JsonRpcResponse).find((r) => !Array.isArray(r) && r.id === id);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error(`no answer to ${method}`);
  };
  const notify = (method: string) => input.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n");
  return { server, request, notify, input, lines, close: () => (input.end(), done), writes: () => writes };
}

describe("MCP server", () => {
  it("negotiates the protocol, lists and calls tools", async () => {
    const t = await setup();
    const init = await t.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(init.result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "agentdoc", title: "AgentDoc" }, capabilities: { tools: {}, resources: {}, prompts: {} } });
    expect((init.result as { instructions: string }).instructions).toContain("get_site_config");
    t.notify("notifications/initialized");
    expect((await t.request("initialize", { protocolVersion: "2024-11-05" })).result).toMatchObject({ protocolVersion: "2024-11-05" });
    expect((await t.request("initialize", { protocolVersion: "1999-01-01" })).result).toMatchObject({ protocolVersion: "2025-06-18" });
    expect(t.server.initialized).toBe(true);
    expect((await t.request("ping")).result).toEqual({});

    const list = (await t.request("tools/list")).result as { tools: { name: string; annotations: { readOnlyHint: boolean; destructiveHint: boolean } }[] };
    expect(list.tools.map((x) => x.name)).toEqual(FAKE_TOOLS.map((x) => x.name));
    expect(list.tools.find((x) => x.name === "delete_doc")!.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
    expect(list.tools.find((x) => x.name === "search_docs")!.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });

    const search = (await t.request("tools/call", { name: "search_docs", arguments: { query: "install" } })).result as { content: { type: string; text: string }[]; structuredContent: unknown; isError: boolean };
    expect(search.isError).toBe(false);
    expect(JSON.parse(search.content[0].text)).toEqual({ hits: [{ title: "About install" }] });
    expect(search.structuredContent).toEqual({ hits: [{ title: "About install" }] });
    const arr = (await t.request("tools/call", { name: "list_versions" })).result as { structuredContent: unknown };
    expect(arr.structuredContent).toEqual({ result: ["current"] });

    await t.request("tools/call", { name: "create_doc", arguments: { path: "a.md" } });
    expect(t.writes()).toBe(1);

    const bad = (await t.request("tools/call", { name: "get_doc", arguments: { ref: "nope" } })).result as { isError: boolean; structuredContent: { error: { code: string; hint: string } } };
    expect(bad).toMatchObject({ isError: true, structuredContent: { error: { code: "notFound" } } });
    expect((await t.request("tools/call", { name: "no_such_tool" })).error?.code).toBe(-32602);
    expect((await t.request("nope/method")).error?.code).toBe(-32601);
    await t.close();
  });

  it("serves resources and prompts", async () => {
    const t = await setup();
    const res = (await t.request("resources/list")).result as { resources: { uri: string; read?: unknown }[] };
    expect(res.resources.map((r) => r.uri)).toEqual(["agentdoc://config", "agentdoc://sidebars", "agentdoc://lint"]);
    expect(res.resources[0].read).toBeUndefined();
    const config = (await t.request("resources/read", { uri: "agentdoc://config" })).result as { contents: { text: string; mimeType: string }[] };
    expect(config.contents[0].mimeType).toBe("application/json");
    expect(JSON.parse(config.contents[0].text)).toEqual({ config: { title: "Docs" } });
    expect((await t.request("resources/read", { uri: "agentdoc://nope" })).error?.code).toBe(-32002);
    expect((await t.request("resources/templates/list")).result).toEqual({ resourceTemplates: [] });

    const prompts = (await t.request("prompts/list")).result as { prompts: { name: string }[] };
    expect(prompts.prompts.map((p) => p.name)).toEqual(["write_page", "review_docs", "translate_docs"]);
    const p = (await t.request("prompts/get", { name: "translate_docs", arguments: { locale: "fr" } })).result as { messages: { role: string; content: { text: string } }[] };
    expect(p.messages[0].role).toBe("user");
    expect(p.messages[0].content.text).toContain('"locale": "fr"');
    expect((await t.request("prompts/get", { name: "write_page", arguments: {} })).error?.code).toBe(-32602);
    await t.close();
  });

  it("hides and refuses mutating tools in read-only mode", async () => {
    const t = await setup(true);
    const names = ((await t.request("tools/list")).result as { tools: { name: string }[] }).tools.map((x) => x.name);
    expect(names).toEqual(["search_docs", "get_doc", "list_versions"]);
    expect((await t.request("tools/call", { name: "delete_doc", arguments: { ref: "x" } })).error?.code).toBe(-32602);
    expect(t.writes()).toBe(0);
    await t.close();
  });

  it("answers parse errors, invalid requests and batches", async () => {
    const t = await setup();
    t.input.write("{not json\n");
    t.input.write(JSON.stringify({ id: 7, method: "ping" }) + "\n");
    t.input.write(JSON.stringify([{ jsonrpc: "2.0", id: 8, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" }, { jsonrpc: "2.0", id: 9, method: "tools/list" }]) + "\n");
    await t.close();
    const out = t.lines.map((l) => JSON.parse(l));
    expect(out[0]).toMatchObject({ id: null, error: { code: -32700 } });
    expect(out[1]).toMatchObject({ id: 7, error: { code: -32600 } });
    expect(out[2].map((r: JsonRpcResponse) => r.id)).toEqual([8, 9]);
  });

  it("exposes the real catalog with annotations", () => {
    const server = createMcpServer({ tools: AI_TOOLS, resources: RESOURCES, readOnly: true, backend: { serverName: "agentdoc", version: "0", siteLabel: "x", context: async () => ({}) as OpsContext, withWrite: (fn) => fn() } });
    expect(server.toolNames()).toEqual(AI_TOOLS.filter((t) => !t.mutating).map((t) => t.name));
    expect(server.toolNames()).toContain("get_doc");
    expect(server.toolNames()).not.toContain("publish_site");
  });
});
