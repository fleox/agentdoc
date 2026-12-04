// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { SiteConfig } from "../core/types";
import { notImplemented } from "./stub";

export function getSiteConfig(ctx: OpsContext): SiteConfig {
  void [ctx];
  throw notImplemented("getSiteConfig");
}

export function updateSiteConfig(ctx: OpsContext, patch: Record<string, unknown>): Promise<SiteConfig> {
  void [ctx, patch];
  throw notImplemented("updateSiteConfig");
}
