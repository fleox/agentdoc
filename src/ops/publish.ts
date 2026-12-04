// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent B.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { BuildOptions, PublishOptions, PublishReport, PublishTarget, SiteBuild } from "./contract";
import { notImplemented } from "./stub";

export function buildSite(ctx: OpsContext, opts?: BuildOptions): Promise<SiteBuild> {
  void [ctx, opts];
  throw notImplemented("buildSite");
}

export function publishSite(ctx: OpsContext, target: PublishTarget, opts?: PublishOptions): Promise<PublishReport> {
  void [ctx, target, opts];
  throw notImplemented("publishSite");
}
