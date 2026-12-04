import type { AiTool } from "../../src/ai/tools";
import type { OpsContext } from "../../src/ops/context";
import { toCliError } from "../output";

// MCP server over stdio, implemented by hand (no SDK): JSON-RPC 2.0, one
// message per line (mirror of AgentCRM agent/mcp/server.ts). Tools =
// listAiTools() (the shared AI catalog, the same list the in-admin
// assistant uses); resources = site config, sidebars, lint report;
// prompts = docs workflows that drive those tools.

export const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
export const LATEST_PROTOCOL = SUPPORTED_PROTOCOLS[0];

export type JsonRpcId = string | number | null;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export const RPC = { parse: -32700, invalidRequest: -32600, methodNotFound: -32601, invalidParams: -32602, internal: -32603, resourceNotFound: -32002 } as const;

// Tools that destroy or overwrite content / the published site (MCP destructiveHint).
const DESTRUCTIVE = new Set(["delete_doc", "move_doc", "set_sidebars", "update_site_config", "create_version", "publish_site", "update_doc"]);
const IDEMPOTENT = new Set(["update_doc", "set_category", "set_sidebars", "update_site_config", "save_translation", "reorder_docs", "update_blog_post", "update_page", "add_redirect"]);

export interface McpBackend {
  // A fresh context for each call (the backend refreshes remote changes).
  context(): Promise<OpsContext>;
  // Runs a mutating call under the site lock.
  withWrite<T>(fn: () => Promise<T>): Promise<T>;
  serverName: string;
  version: string;
  siteLabel: string;
}

export interface McpResource {
  uri: string;
  name: string;
  title: string;
  description: string;
  mimeType: string;
  read(ctx: OpsContext): Promise<unknown> | unknown;
}

export interface McpServerOptions {
  readOnly?: boolean;
  // The catalog, or a function returning it (extension tools come and go).
  tools: AiTool[] | (() => AiTool[]);
  // Runs one tool (default: callTool of src/ai/tools.ts — input checked against its schema).
  call?: (ctx: OpsContext, name: string, input: Record<string, unknown>) => Promise<unknown>;
  // Default: config, sidebars, lint (src/ops).
  resources?: McpResource[];
  backend: McpBackend;
  log?: (msg: string) => void;
}

interface PromptDef {
  name: string;
  title: string;
  description: string;
  arguments: { name: string; description: string; required: boolean }[];
  render(args: Record<string, string>): string;
}

export const PROMPTS: PromptDef[] = [
  {
    name: "write_page",
    title: "Write a doc page",
    description: "Write a new documentation page that fits the site: right Diátaxis type, place in the sidebar, style guide, links, then lint.",
    arguments: [
      { name: "topic", description: "What the page explains.", required: true },
      { name: "type", description: "tutorial | how-to | reference | explanation (default: decide from the topic).", required: false },
      { name: "audience", description: "Who reads it (default: from the style guide).", required: false },
    ],
    render: (a) =>
      [
        `Write a documentation page about: ${a.topic}.`,
        "1. Call get_site_config (read styleGuide), list_docs and search_docs to learn the structure and avoid duplicating an existing page; get_doc the 1-2 closest pages to match their tone and conventions.",
        `2. Pick the page type${a.type ? ` (${a.type})` : ""} — tutorial (learning by doing), how-to (a goal, numbered steps), reference (facts, tables) or explanation (why / concepts) — and its folder and sidebar position.`,
        `3. Draft it${a.audience ? ` for ${a.audience}` : ""}: front matter title + one-sentence description, an intro paragraph, ## sections, admonitions only for real warnings / tips, code blocks with a language, relative .md links to related pages.`,
        "4. Show me the outline and path first. After I agree, create_doc, then lint_docs and fix every error. Offer build_preview to check the rendering. Never publish without asking (publish_site is a dry run until I confirm).",
      ].join("\n"),
  },
  {
    name: "review_docs",
    title: "Review the docs",
    description: "Audit the documentation: lint issues, structure gaps, stale or thin pages, style guide violations; propose a prioritized fix list.",
    arguments: [{ name: "scope", description: "Folder or topic to review (default: everything).", required: false }],
    render: (a) =>
      [
        `Review the documentation${a.scope ? ` under ${a.scope}` : ""}.`,
        "1. Call lint_docs with { \"all\": true } and get_stats; list_docs (and get_sidebars with resolved: true) to see the structure.",
        "2. Read the pages that look weakest (short, no description, many lint issues, old updatedAt) with get_doc.",
        "3. Report: lint errors grouped by rule with the fix, structural gaps (missing getting-started, how-tos without reference, orphan pages), pages to merge or split, style guide violations.",
        "4. Propose a prioritized plan. Change nothing until I pick what to do.",
      ].join("\n"),
  },
  {
    name: "translate_docs",
    title: "Translate the docs",
    description: "Translate missing or stale pages into a locale, one batch at a time, keeping code, links and anchors intact.",
    arguments: [
      { name: "locale", description: "Target locale code (e.g. fr).", required: true },
      { name: "onlyStale", description: '"true" to only refresh outdated translations.', required: false },
    ],
    render: (a) =>
      [
        `Translate the documentation into ${a.locale}.`,
        `1. Call translation_status with { "locale": "${a.locale}", "onlyPending": true }${a.onlyStale === "true" ? " and keep only the stale entries" : ""}.`,
        "2. For each entry: get_doc the source (sourceStoreId), translate the title, description and body. Keep code blocks, inline code, link targets, {#anchor} ids, admonition keywords and component names unchanged.",
        `3. save_translation with { "source": <sourceStoreId>, "locale": "${a.locale}", "title", "frontMatter", "body" }. Work in batches of about 5 pages and report progress.`,
        `4. Finish with lint_docs { "locale": "${a.locale}" } and fix what it reports.`,
      ].join("\n"),
  },
];

async function defaultResources(): Promise<McpResource[]> {
  const o = await import("../../src/ops");
  return [
    { uri: "agentdoc://config", name: "config", title: "Site configuration", description: "The site config: title, url / baseUrl, navbar, footer, i18n, versions, theme and the style guide agents must follow.", mimeType: "application/json", read: (ctx) => ({ config: o.getSiteConfig(ctx), versions: o.listVersions(ctx), locales: o.listLocales(ctx) }) },
    { uri: "agentdoc://sidebars", name: "sidebars", title: "Sidebars", description: "The sidebars of the current version: as written (sidebars.json) and resolved (labels, hrefs).", mimeType: "application/json", read: (ctx) => ({ sidebars: o.getSidebars(ctx).sidebars, resolved: o.getResolvedSidebars(ctx) }) },
    { uri: "agentdoc://lint", name: "lint", title: "Lint report", description: "Current lint report of every version and locale (errors first): broken links, front matter, unsupported MDX, translations, style.", mimeType: "application/json", read: (ctx) => o.lintProject(ctx, { all: true }) },
  ];
}

function toolAnnotations(tool: AiTool) {
  return {
    title: tool.name.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()),
    readOnlyHint: !tool.mutating,
    destructiveHint: tool.mutating && DESTRUCTIVE.has(tool.name),
    idempotentHint: !tool.mutating || IDEMPOTENT.has(tool.name),
    openWorldHint: tool.name === "publish_site",
  };
}

export function createMcpServer(opts: McpServerOptions) {
  const all = (): AiTool[] => (typeof opts.tools === "function" ? opts.tools() : opts.tools);
  const visible = (): AiTool[] => all().filter((t) => !(opts.readOnly && t.mutating));
  let resources: McpResource[] | null = opts.resources ?? null;
  const getResources = async () => (resources ??= await defaultResources());
  let initialized = false;
  let protocol: string = LATEST_PROTOCOL;

  const ok = (id: JsonRpcId, result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result });
  const fail = (id: JsonRpcId, code: number, message: string, data?: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, error: { code, message, ...(data !== undefined ? { data } : {}) } });

  async function callTool(id: JsonRpcId, params: Record<string, unknown>): Promise<JsonRpcResponse> {
    const name = typeof params.name === "string" ? params.name : "";
    const tool = all().find((t) => t.name === name);
    if (!tool) return fail(id, RPC.invalidParams, `Unknown tool: ${name}`);
    if (opts.readOnly && tool.mutating) return fail(id, RPC.invalidParams, `Tool ${name} changes data and this server is read-only.`);
    const args = params.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
    try {
      const run = async () => {
        const ctx = await opts.backend.context();
        if (opts.call) return opts.call(ctx, name, args);
        const { callTool: call } = await import("../../src/ai/tools");
        return call(ctx, name, args);
      };
      const result = tool.mutating ? await opts.backend.withWrite(run) : await run();
      const structured = result && typeof result === "object" && !Array.isArray(result) ? (result as Record<string, unknown>) : { result: result ?? null };
      return ok(id, { content: [{ type: "text", text: JSON.stringify(result ?? null, null, 2) }], structuredContent: structured, isError: false });
    } catch (err) {
      // Tool failures are results (the model reads them), not protocol errors.
      const e = toCliError(err);
      const error = { code: e.code, message: e.message, ...(e.hint ? { hint: e.hint } : {}) };
      return ok(id, { content: [{ type: "text", text: JSON.stringify({ error }) }], structuredContent: { error }, isError: true });
    }
  }

  async function readResource(id: JsonRpcId, uri: string): Promise<JsonRpcResponse> {
    const resource = (await getResources()).find((r) => r.uri === uri);
    if (!resource) return fail(id, RPC.resourceNotFound, `Resource not found: ${uri}`, { uri });
    const value = await resource.read(await opts.backend.context());
    return ok(id, { contents: [{ uri, mimeType: resource.mimeType, text: JSON.stringify(value, null, 2) }] });
  }

  async function handle(msg: unknown): Promise<JsonRpcResponse | null> {
    if (!msg || typeof msg !== "object" || (msg as JsonRpcRequest).jsonrpc !== "2.0" || typeof (msg as JsonRpcRequest).method !== "string") {
      const id = msg && typeof msg === "object" && "id" in msg ? ((msg as { id: JsonRpcId }).id ?? null) : null;
      return fail(id, RPC.invalidRequest, "Invalid JSON-RPC 2.0 request.");
    }
    const req = msg as JsonRpcRequest;
    const isNotification = !("id" in req) || req.id === undefined;
    const id = req.id ?? null;
    const params = req.params ?? {};
    if (isNotification) {
      if (req.method === "notifications/initialized") initialized = true;
      return null;
    }
    try {
      switch (req.method) {
        case "initialize": {
          const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : LATEST_PROTOCOL;
          protocol = (SUPPORTED_PROTOCOLS as readonly string[]).includes(requested) ? requested : LATEST_PROTOCOL;
          return ok(id, {
            protocolVersion: protocol,
            capabilities: { tools: { listChanged: false }, resources: { listChanged: false, subscribe: false }, prompts: { listChanged: false }, logging: {} },
            serverInfo: { name: opts.backend.serverName, title: "AgentDoc", version: opts.backend.version },
            instructions: `AgentDoc (${opts.backend.siteLabel})${opts.readOnly ? " — READ-ONLY" : ""}: a Docusaurus-compatible documentation site. Call get_site_config first (it holds the style guide), list_docs / search_docs before creating pages to avoid duplicates, get_doc before updating one. Link docs by relative .md paths. Run lint_docs after every change. publish_site is a dry run unless confirm: true — show the plan and ask the user first; also confirm move_doc, delete_doc and create_version.`,
          });
        }
        case "ping":
          return ok(id, {});
        case "tools/list":
          return ok(id, { tools: visible().map((t) => ({ name: t.name, title: toolAnnotations(t).title, description: t.description, inputSchema: t.inputSchema, annotations: toolAnnotations(t) })) });
        case "tools/call":
          return callTool(id, params);
        case "resources/list":
          return ok(id, { resources: (await getResources()).map(({ read: _read, ...r }) => r) });
        case "resources/templates/list":
          return ok(id, { resourceTemplates: [] });
        case "resources/read":
          return readResource(id, typeof params.uri === "string" ? params.uri : "");
        case "prompts/list":
          return ok(id, { prompts: PROMPTS.map(({ render: _render, ...p }) => p) });
        case "prompts/get": {
          const prompt = PROMPTS.find((p) => p.name === params.name);
          if (!prompt) return fail(id, RPC.invalidParams, `Unknown prompt: ${String(params.name)}`);
          const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<string, string>;
          const missing = prompt.arguments.filter((a) => a.required && !args[a.name]);
          if (missing.length) return fail(id, RPC.invalidParams, `Missing argument(s): ${missing.map((a) => a.name).join(", ")}`);
          return ok(id, { description: prompt.description, messages: [{ role: "user", content: { type: "text", text: prompt.render(args) } }] });
        }
        case "logging/setLevel":
          return ok(id, {});
        default:
          return fail(id, RPC.methodNotFound, `Method not found: ${req.method}`);
      }
    } catch (err) {
      return fail(id, RPC.internal, (err as Error).message);
    }
  }

  return {
    handle,
    get initialized() {
      return initialized;
    },
    get protocol() {
      return protocol;
    },
    toolNames: () => visible().map((t) => t.name),
  };
}

export type McpServer = ReturnType<typeof createMcpServer>;

// Line-delimited JSON-RPC over a pair of streams (stdin / stdout). Batches
// (arrays) are answered with an array. Resolves when the input ends.
export function serveStdio(server: McpServer, input: NodeJS.ReadableStream, write: (line: string) => void, log: (msg: string) => void = () => undefined): Promise<void> {
  return new Promise((resolve) => {
    let buffer = "";
    let chain = Promise.resolve();
    const processLine = async (line: string) => {
      if (!line.trim()) return;
      let msg: unknown;
      try {
        msg = JSON.parse(line);
      } catch {
        write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: RPC.parse, message: "Parse error" } }));
        return;
      }
      if (Array.isArray(msg)) {
        const out = (await Promise.all(msg.map((m) => server.handle(m)))).filter((r): r is JsonRpcResponse => r !== null);
        if (out.length) write(JSON.stringify(out));
        return;
      }
      const res = await server.handle(msg);
      if (res) write(JSON.stringify(res));
    };
    input.setEncoding?.("utf8");
    input.on("data", (chunk: string | Buffer) => {
      buffer += chunk.toString();
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        // Requests are handled in order (writes never interleave).
        chain = chain.then(() => processLine(line)).catch((err) => log(`[mcp] ${(err as Error).message}`));
      }
    });
    input.on("end", () => {
      const rest = buffer;
      buffer = "";
      chain = chain.then(() => processLine(rest)).finally(() => resolve());
    });
  });
}
