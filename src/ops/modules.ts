// Modules = extensions of kind "module" (AgentDoc has no catalog of
// optional built-in features yet). A module is enabled through its extension
// doc; its configuration lives in `config/modules` → `config.<moduleId>`
// (JSON ≤ 256 KB, no secrets), kept when the module is disabled or
// uninstalled. Adapted from AgentCRM src/ops/modules.ts.

import type { StoredDoc } from "../data/types";
import { assertCan, emit, OpsError, type OpsContext } from "./context";
import { extensionDocOf, extensionDocsOf } from "./extensions";

export const MODULES_CONFIG_ID = "modules";
export const MAX_MODULE_CONFIG_BYTES = 256 * 1024;

export interface ModulesConfigDoc {
  id: "modules";
  config: Record<string, unknown>;
  updatedAt?: number;
}

export interface ModuleInfo {
  id: string;
  name: string;
  description: string;
  version: string;
  enabled: boolean;
  icon?: string;
  hasConfig: boolean;
}

function configDoc(ctx: OpsContext): ModulesConfigDoc {
  const d = ctx.store.get("config", MODULES_CONFIG_ID) as unknown as ModulesConfigDoc | undefined;
  return { id: "modules", config: d?.config && typeof d.config === "object" ? d.config : {} };
}

export function listModules(ctx: OpsContext): ModuleInfo[] {
  assertCan(ctx, "settings.read");
  const config = configDoc(ctx).config;
  return extensionDocsOf(ctx.store)
    .filter((d) => d.kind === "module")
    .map((d) => ({ id: d.id, name: d.manifest.name, description: d.manifest.description, version: d.manifest.version, enabled: !!d.enabled, ...(d.manifest.icon ? { icon: d.manifest.icon } : {}), hasConfig: config[d.id] !== undefined }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function isModuleEnabled(ctx: Pick<OpsContext, "store">, id: string): boolean {
  const d = extensionDocOf(ctx.store, id);
  return !!d && d.kind === "module" && !!d.enabled;
}

/** The module's configuration (undefined when never set). Readable by every role. */
export function getModuleConfig<T = unknown>(ctx: OpsContext, id: string): T | undefined {
  assertCan(ctx, "settings.read");
  return configDoc(ctx).config[id] as T | undefined;
}

const SECRET_KEY = /(secret|password|passphrase|token|apikey|api_key|privatekey|private_key)/i;

function findSecretKey(value: unknown, path = ""): string | null {
  if (!value || typeof value !== "object") return null;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEY.test(k) && typeof v === "string" && v) return path ? `${path}.${k}` : k;
    const nested = findSecretKey(v, path ? `${path}.${k}` : k);
    if (nested) return nested;
  }
  return null;
}

/**
 * Replaces the configuration of a module (`null` removes it). The value is
 * stored in the project files (git): secrets are refused.
 */
export async function setModuleConfig(ctx: OpsContext, id: string, value: unknown): Promise<unknown> {
  assertCan(ctx, "modules.write");
  if (!/^[a-z][a-z0-9-]{1,48}[a-z0-9]$/.test(id)) throw new OpsError("validation", `Invalid module id "${id}".`);
  if (value !== null) {
    let text: string;
    try {
      text = JSON.stringify(value);
    } catch {
      throw new OpsError("validation", "The module configuration must be JSON.");
    }
    if (text === undefined) throw new OpsError("validation", "The module configuration must be JSON.");
    if (new TextEncoder().encode(text).length > MAX_MODULE_CONFIG_BYTES) throw new OpsError("validation", `The module configuration is larger than ${MAX_MODULE_CONFIG_BYTES / 1024} KB.`);
    const secret = findSecretKey(value);
    if (secret) throw new OpsError("validation", `"${secret}" looks like a secret: module configuration is stored in the project files (git) — never put secrets there.`);
  }
  const doc = configDoc(ctx);
  const config = { ...doc.config };
  if (value === null) delete config[id];
  else config[id] = JSON.parse(JSON.stringify(value));
  await ctx.store.write([{ op: "set", collection: "config", doc: { id: MODULES_CONFIG_ID, config, updatedAt: ctx.now() } as unknown as StoredDoc }], { message: `Configure module ${id}` });
  await emit(ctx, "config.updated", { id: MODULES_CONFIG_ID });
  return config[id] ?? null;
}
