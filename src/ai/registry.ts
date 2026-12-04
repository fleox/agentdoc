// AI tool types + the registry of tools added by extension modules.
//
// Dependency-free on purpose: the extension runtime / registry
// (src/extensions/) register tools through this file without importing the
// catalog (src/ai/tools.ts → every op → the publisher), so the admin's main
// chunk does not carry the catalog. tools.ts reserves the built-in names
// when it loads and merges these tools into listAiTools() / findTool().

import type { OpsContext } from "../ops/context";

export type JsonSchema = {
  type?: string | string[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: readonly unknown[];
  additionalProperties?: boolean | JsonSchema;
  default?: unknown;
  minimum?: number;
  maximum?: number;
};

export interface AiTool<I = Record<string, unknown>> {
  name: string;
  description: string;
  inputSchema: JsonSchema & { type: "object" };
  // Writes data or files (the assistant asks for confirmation, MCP annotates it).
  mutating: boolean;
  handler(ctx: OpsContext, input: I): Promise<unknown> | unknown;
}

const TOOL_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;
const extraTools = new Map<string, AiTool>();
const toolListeners = new Set<() => void>();
let builtinNames: ReadonlySet<string> = new Set();

function notify(): void {
  for (const l of [...toolListeners]) l();
}

/**
 * Called once by src/ai/tools.ts with the catalog's names. An extension
 * tool registered earlier under a built-in name (the catalog was not loaded
 * yet) is dropped: built-in tools always win.
 */
export function reserveBuiltinToolNames(names: Iterable<string>): void {
  builtinNames = new Set(names);
  let dropped = false;
  for (const name of [...extraTools.keys()]) {
    if (!builtinNames.has(name)) continue;
    extraTools.delete(name);
    dropped = true;
    console.warn(`AI tool "${name}" of an extension conflicts with a built-in tool: ignored.`);
  }
  if (dropped) notify();
}

// Extension modules add tools (unregister with the returned function).
// They are mutating unless they say otherwise.
export function registerAiTool(tool: AiTool): () => void {
  if (!tool || typeof tool.name !== "string" || !TOOL_NAME_RE.test(tool.name)) throw new Error(`Invalid AI tool name "${String(tool?.name)}" (snake_case, ≤ 64 chars).`);
  if (typeof tool.handler !== "function") throw new Error(`AI tool "${tool.name}" needs a handler.`);
  if (!tool.inputSchema || tool.inputSchema.type !== "object") throw new Error(`AI tool "${tool.name}" needs an object inputSchema.`);
  if (builtinNames.has(tool.name) || extraTools.has(tool.name)) throw new Error(`AI tool "${tool.name}" already exists.`);
  const entry: AiTool = { ...tool, mutating: tool.mutating !== false };
  extraTools.set(tool.name, entry);
  notify();
  return () => {
    if (extraTools.get(tool.name) === entry && extraTools.delete(tool.name)) notify();
  };
}

/** Tools of the loaded extension modules, in registration order. */
export function listExtensionAiTools(): AiTool[] {
  return [...extraTools.values()];
}

export function findExtensionAiTool(name: string): AiTool | undefined {
  return extraTools.get(name);
}

export function subscribeAiTools(listener: () => void): () => void {
  toolListeners.add(listener);
  return () => toolListeners.delete(listener);
}
