// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { LintOptions, LintReport } from "./contract";
import { notImplemented } from "./stub";

export function lintProject(ctx: OpsContext, opts?: LintOptions): LintReport {
  void [ctx, opts];
  throw notImplemented("lintProject");
}
