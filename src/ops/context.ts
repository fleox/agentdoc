// OpsContext: what every op receives first. Roles are enforced here
// (assertCan) — the UI hides what a role can't do, but the rule lives in
// the engine so the CLI, MCP and the assistant obey it too.

import { plugins as defaultPlugins, type DocActionName, type DocActionPayloads, type PluginRegistry } from "../core/pluginRegistry";
import type { DocUser, UserRole } from "../core/types";
import type { DataStore } from "../data/types";

export interface OpsContext {
  store: DataStore;
  // The acting user. `null` = system context (CLI maintenance, import,
  // tests): every permission granted.
  user: DocUser | null;
  now(): number;
  log?: (msg: string) => void;
  // Plugin registry ops emit actions on (default: the process-wide one).
  plugins?: PluginRegistry;
}

export type OpsAction =
  | "docs.read"
  | "docs.write"
  | "publish"
  | "settings.read"
  | "settings.write"
  | "versions.write"
  | "users.read"
  | "users.write"
  | "assets.write"
  | "extensions.write"
  | "appearance.write"
  | "modules.write";

const VIEWER: OpsAction[] = ["docs.read", "settings.read", "users.read"];
const EDITOR: OpsAction[] = [...VIEWER, "docs.write", "assets.write", "publish"];
const ADMIN: OpsAction[] = [
  ...EDITOR,
  "settings.write",
  "versions.write",
  "users.write",
  "extensions.write",
  "appearance.write",
  "modules.write",
];

export const PERMISSIONS: Record<UserRole, ReadonlySet<OpsAction>> = {
  admin: new Set(ADMIN),
  editor: new Set(EDITOR),
  viewer: new Set(VIEWER),
};

export type OpsErrorCode = "forbidden" | "notFound" | "validation" | "conflict" | "invalid";

export class OpsError extends Error {
  constructor(
    readonly code: OpsErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "OpsError";
  }
}

export function can(user: DocUser | null, action: OpsAction): boolean {
  if (user === null) return true;
  if (user.disabled) return false;
  return PERMISSIONS[user.role]?.has(action) ?? false;
}

export function assertCan(ctx: Pick<OpsContext, "user">, action: OpsAction): void {
  if (!can(ctx.user, action)) {
    const who = ctx.user ? `${ctx.user.email || ctx.user.name} (${ctx.user.disabled ? "disabled" : ctx.user.role})` : "anonymous";
    throw new OpsError("forbidden", `Not allowed: ${who} can't ${action.replace(".", " ")}.`);
  }
}

export function createOpsContext(store: DataStore, user: DocUser | null, opts: Partial<Omit<OpsContext, "store" | "user">> = {}): OpsContext {
  return { store, user, now: opts.now ?? Date.now, log: opts.log, plugins: opts.plugins };
}

// Emits a typed docs action on the context's registry. Awaited, but a
// failing subscriber never fails the op (the registry isolates errors).
export async function emit<K extends DocActionName>(ctx: OpsContext, name: K, payload: DocActionPayloads[K]): Promise<void> {
  await (ctx.plugins ?? defaultPlugins).doAction(name, ctx, payload);
}

export function actorId(ctx: OpsContext): string | undefined {
  return ctx.user?.id;
}
