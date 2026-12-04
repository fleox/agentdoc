// The resolved project of one version × locale (cached per store
// revision — see helpers.modelFor).

import type { ProjectModel } from "../core/project";
import { assertCan, type OpsContext } from "./context";
import type { DocRefOptions } from "./contract";
import { modelFor, scope } from "./helpers";

export function getProject(ctx: OpsContext, opts?: DocRefOptions): ProjectModel {
  assertCan(ctx, "docs.read");
  const { version, locale } = scope(ctx.store, opts);
  return modelFor(ctx.store, version, locale);
}
