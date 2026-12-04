// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { Redirect } from "../core/types";
import { notImplemented } from "./stub";

export function listRedirects(ctx: OpsContext): Redirect[] {
  void [ctx];
  throw notImplemented("listRedirects");
}

export function addRedirect(ctx: OpsContext, input: { from: string; to: string; reason?: string }): Promise<Redirect> {
  void [ctx, input];
  throw notImplemented("addRedirect");
}

export function removeRedirect(ctx: OpsContext, from: string): Promise<void> {
  void [ctx, from];
  throw notImplemented("removeRedirect");
}
