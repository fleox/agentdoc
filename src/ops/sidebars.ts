// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { ResolvedSidebarItem, SidebarsDoc } from "../core/types";
import type { DocRefOptions } from "./contract";
import { notImplemented } from "./stub";

export function getSidebars(ctx: OpsContext, version?: string): SidebarsDoc {
  void [ctx, version];
  throw notImplemented("getSidebars");
}

export function setSidebars(ctx: OpsContext, version: string, sidebars: SidebarsDoc["sidebars"]): Promise<SidebarsDoc> {
  void [ctx, version, sidebars];
  throw notImplemented("setSidebars");
}

export function getResolvedSidebars(ctx: OpsContext, opts?: DocRefOptions): Record<string, ResolvedSidebarItem[]> {
  void [ctx, opts];
  throw notImplemented("getResolvedSidebars");
}
