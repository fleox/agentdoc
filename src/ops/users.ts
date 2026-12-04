// Users of the project (.agentdoc/users.json) — read only here; roles are
// enforced by assertCan (ops/context.ts).

import type { DocUser } from "../core/types";
import { assertCan, type OpsContext } from "./context";

export function listUsers(ctx: OpsContext): DocUser[] {
  assertCan(ctx, "users.read");
  return (ctx.store.list("users") as unknown as DocUser[]).slice().sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
}
