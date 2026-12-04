// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { ProjectModel } from "../core/project";
import type { DocRefOptions } from "./contract";
import { notImplemented } from "./stub";

export function getProject(ctx: OpsContext, opts?: DocRefOptions): ProjectModel {
  void [ctx, opts];
  throw notImplemented("getProject");
}
