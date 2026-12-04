import { readVersionInfo } from "../paths";
import { printResult } from "../output";
import { lockSite } from "../sites";
import { dirLockName, openSession, sessionOptions, sessionPublishTarget, withSession } from "../ops/session";
import type { Command, OptionValue } from "./types";
import { boolOpt, jsonObjectOpt, positional, PROJECT_OPTIONS, table, usage } from "./util";

// `tools list|call` and `mcp`: the AI tool catalog (src/ai/tools.ts) from
// the command line and over MCP. publish_site gets the session's hosting.

export const toolsCommand: Command = {
  name: "tools",
  usage: "tools <list|call> [<name>] [--input <json|@file>]",
  summary: "The AI tool catalog (src/ai/tools.ts) — exactly what the MCP server and the in-admin assistant expose: list the tools with their JSON schemas, or call one with a JSON input.",
  subcommands: [
    { name: "list", usage: "tools list", summary: "Tools with description, input schema and whether they write." },
    { name: "call", usage: "tools call <name> --input <json|@file>", summary: "Run one tool on the project as the site's CLI user.", writes: true },
  ],
  options: [...PROJECT_OPTIONS, { name: "input", type: "string", description: "call: the tool input as a JSON object or @file." }],
  async run({ io, options, positionals }) {
    const [action = "list"] = positionals;
    if (action === "list") {
      const { listAiTools } = await import("../../src/ai/tools");
      const tools = listAiTools().map((t) => ({ name: t.name, description: t.description, mutating: t.mutating, inputSchema: t.inputSchema }));
      printResult(io, { tools }, () => table(tools, ["name", "mutating", "description"]));
      return;
    }
    if (action === "call") {
      const name = positional(positionals, 1, "tool name", "tools call <name> --input <json>");
      const { findTool, callTool, listAiTools, setPublishTargetResolver } = await import("../../src/ai/tools");
      const tool = findTool(name);
      if (!tool) usage(`Unknown tool "${name}".`, `\`agentdoc tools list\` lists them (${listAiTools().length} available).`);
      const input = jsonObjectOpt(options, "input") ?? {};
      return withSession(io, options, { write: tool.mutating }, async (session) => {
        setPublishTargetResolver(() => sessionPublishTarget(session));
        try {
          return { tool: name, result: await callTool(session.ctx, name, input) };
        } finally {
          setPublishTargetResolver(null);
        }
      }, (r) => JSON.stringify(r.result ?? null, null, 2));
    }
    usage(`Unknown tools action "${action}".`, "Use list or call.");
  },
};

export const mcpCommand: Command = {
  name: "mcp",
  usage: "mcp [--site <alias> | --dir <project>] [--read-only] [--as <user>]",
  summary:
    "Run the MCP server on stdio (JSON-RPC 2.0, protocol 2025-06-18 / 2025-03-26 / 2024-11-05): tools = the AI catalog (read-only mode hides the ones that write), resources = agentdoc://config, agentdoc://sidebars, agentdoc://lint, prompts = write_page, review_docs, translate_docs. For Claude Code / Claude Desktop / Cursor.",
  options: [...PROJECT_OPTIONS, { name: "read-only", type: "boolean", description: "Expose only the tools that don't write." }],
  async run({ options }) {
    return runMcp(options, { input: process.stdin, write: (line) => process.stdout.write(line + "\n"), log: (msg) => process.stderr.write(`${msg}\n`) });
  },
};

// The MCP server over any pair of streams (the command uses stdin / stdout;
// the e2e tests drive a real project in-process). Resolves when `input` ends.
export async function runMcp(options: Record<string, OptionValue>, io: { input: NodeJS.ReadableStream; write: (line: string) => void; log: (msg: string) => void }): Promise<number> {
  {
    const readOnly = boolOpt(options, "read-only");
    const { alias, open } = sessionOptions(options);
    const session = await openSession(alias, open);
    const log = io.log;
    for (const w of session.warnings) log(`[agentdoc mcp] note: ${w}`);
    const { listAiTools, setPublishTargetResolver } = await import("../../src/ai/tools");
    const { createMcpServer, serveStdio } = await import("../mcp/server");
    setPublishTargetResolver(() => sessionPublishTarget(session));
    let lastRefresh = Date.now();
    const server = createMcpServer({
      readOnly,
      tools: () => listAiTools(),
      log,
      backend: {
        serverName: "agentdoc",
        version: readVersionInfo().version,
        siteLabel: `${session.site ? `site ${session.site.alias}` : `project ${session.label}`}${session.user ? `, acting as ${session.user.email} (${session.user.role})` : ""}`,
        async context() {
          // Pick up changes made elsewhere (browser admin, editor, other agents).
          if (Date.now() - lastRefresh > 3000) {
            lastRefresh = Date.now();
            await session.store.refresh().catch((err) => log(`[agentdoc mcp] refresh failed: ${(err as Error).message}`));
          }
          return session.ctx;
        },
        async withWrite(fn) {
          const unlock = lockSite(session.site ? session.site.alias : dirLockName(session.label));
          try {
            return await fn();
          } finally {
            unlock();
          }
        },
      },
    });
    log(`[agentdoc mcp] serving ${session.label}${readOnly ? " (read-only)" : ""} on stdio — ${server.toolNames().length} tools`);
    try {
      await serveStdio(server, io.input, io.write, log);
    } finally {
      setPublishTargetResolver(null);
      await session.close();
    }
    return 0;
  }
}
