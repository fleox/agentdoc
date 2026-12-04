// Assistant runtime (pure, no React): the Anthropic Messages API called
// from the browser with the user's own key, and a tool-use loop over the
// shared AI tool catalog (src/ai/tools.ts — the same list MCP and the CLI
// expose). Mutating tools wait for the user's approval.

import type { OpsContext } from "../../ops/context";
import { callTool, findTool, listAiTools, type AiTool } from "../../ai/tools";
import { getSecret, setSecret } from "../../lib/runtimeConfig";

export const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_VERSION = "2023-06-01";
export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const MAX_ITERATIONS = 16;
export const REJECTED_MESSAGE = "The user rejected this action. Do not retry it; ask what they want instead.";

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };

export interface Message {
  role: "user" | "assistant";
  content: string | ContentBlock[];
}

export interface AssistantSettings {
  apiKey: string;
  model: string;
  maxTokens: number;
}

const SETTINGS_KEY = "agentdoc.assistant";

export function loadSettings(): AssistantSettings {
  let stored: Partial<AssistantSettings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<AssistantSettings>;
  } catch {
    stored = {};
  }
  return { apiKey: getSecret("assistant:apiKey") ?? "", model: stored.model || DEFAULT_MODEL, maxTokens: stored.maxTokens || 4096 };
}

export function saveSettings(s: AssistantSettings): void {
  setSecret("assistant:apiKey", s.apiKey.trim() || null);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ model: s.model, maxTokens: s.maxTokens }));
  } catch {
    // Not persisted.
  }
}

export interface ToolCatalog {
  list(): AiTool[];
  find(name: string): AiTool | undefined;
  call(ctx: OpsContext, name: string, input: unknown): Promise<unknown>;
}

export const sharedCatalog: ToolCatalog = { list: listAiTools, find: findTool, call: callTool };

export type LoopEvent =
  | { type: "message"; messages: Message[] }
  | { type: "tool_start"; id: string; name: string; input: unknown }
  | { type: "tool_end"; id: string; name: string; result: string; isError: boolean; rejected?: boolean };

export interface LoopOptions {
  ctx: OpsContext;
  settings: AssistantSettings;
  system: string;
  messages: Message[];
  signal?: AbortSignal;
  catalog?: ToolCatalog;
  // Resolves true to run a mutating tool.
  approve(call: { id: string; name: string; input: Record<string, unknown> }): Promise<boolean>;
  onEvent?(ev: LoopEvent): void;
  fetchImpl?: typeof fetch;
}

export class AssistantError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "AssistantError";
  }
}

function stringify(result: unknown): string {
  const s = typeof result === "string" ? result : JSON.stringify(result ?? null);
  return s.length > 60_000 ? `${s.slice(0, 60_000)}… [truncated]` : s;
}

export async function runAssistantLoop(opts: LoopOptions): Promise<{ messages: Message[]; status: "done" | "aborted" | "maxIterations" }> {
  const catalog = opts.catalog ?? sharedCatalog;
  const doFetch = opts.fetchImpl ?? fetch;
  const messages = [...opts.messages];
  const tools = catalog.list().map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    if (opts.signal?.aborted) return { messages, status: "aborted" };
    let res: Response;
    try {
      res = await doFetch(ANTHROPIC_API_URL, {
        method: "POST",
        signal: opts.signal,
        headers: {
          "content-type": "application/json",
          "x-api-key": opts.settings.apiKey,
          "anthropic-version": ANTHROPIC_VERSION,
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({ model: opts.settings.model, max_tokens: opts.settings.maxTokens, system: opts.system, tools, messages }),
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") return { messages, status: "aborted" };
      throw new AssistantError((err as Error).message);
    }
    const data = (await res.json().catch(() => ({}))) as { content?: ContentBlock[]; stop_reason?: string; error?: { message?: string } };
    if (!res.ok) throw new AssistantError(data.error?.message ?? `HTTP ${res.status}`, res.status);
    const content = data.content ?? [];
    messages.push({ role: "assistant", content });
    opts.onEvent?.({ type: "message", messages: [...messages] });
    if (data.stop_reason !== "tool_use") return { messages, status: "done" };

    const results: ContentBlock[] = [];
    for (const block of content) {
      if (block.type !== "tool_use") continue;
      const tool = catalog.find(block.name);
      if (opts.signal?.aborted) {
        results.push({ type: "tool_result", tool_use_id: block.id, content: "Stopped by the user.", is_error: true });
        continue;
      }
      if (tool?.mutating && !(await opts.approve({ id: block.id, name: block.name, input: block.input }))) {
        results.push({ type: "tool_result", tool_use_id: block.id, content: REJECTED_MESSAGE, is_error: true });
        opts.onEvent?.({ type: "tool_end", id: block.id, name: block.name, result: REJECTED_MESSAGE, isError: true, rejected: true });
        continue;
      }
      opts.onEvent?.({ type: "tool_start", id: block.id, name: block.name, input: block.input });
      try {
        const out = stringify(await catalog.call(opts.ctx, block.name, block.input));
        results.push({ type: "tool_result", tool_use_id: block.id, content: out });
        opts.onEvent?.({ type: "tool_end", id: block.id, name: block.name, result: out, isError: false });
      } catch (err) {
        const msg = (err as Error).message;
        results.push({ type: "tool_result", tool_use_id: block.id, content: msg, is_error: true });
        opts.onEvent?.({ type: "tool_end", id: block.id, name: block.name, result: msg, isError: true });
      }
    }
    messages.push({ role: "user", content: results });
    opts.onEvent?.({ type: "message", messages: [...messages] });
  }
  return { messages, status: "maxIterations" };
}

export function buildSystemPrompt(info: { siteTitle: string; version: string; locale: string; page?: string; styleNotes?: string; userName: string; role: string }): string {
  return [
    `You are the writing assistant of "${info.siteTitle}", a documentation site built with AgentDoc (Docusaurus-compatible Markdown / MDX: docs/, sidebars, versions, i18n, blog).`,
    `You act for ${info.userName} (role: ${info.role}) through tools that read and change the docs. Every change is a real write (one commit on git); the user approves each mutating tool call.`,
    `Current scope: version "${info.version}", locale "${info.locale}".${info.page ? ` The user is looking at: ${info.page}.` : ""}`,
    "Prefer reading (list_docs, get_doc, search_docs, lint) before writing. Keep Docusaurus syntax: front matter, :::note admonitions, relative .md links. Don't invent facts about the product: ask.",
    info.styleNotes ? `Style guide:\n${info.styleNotes}` : "",
    "Answer in the user's language, concisely, in Markdown.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
