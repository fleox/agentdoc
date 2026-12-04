// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import { notImplemented } from "./stub";

export function seedProject(ctx: OpsContext, opts: { template: "empty" | "starter"; title?: string; url?: string; locale?: string }): Promise<{ docs: number }> {
  void [ctx, opts];
  throw notImplemented("seedProject");
}
