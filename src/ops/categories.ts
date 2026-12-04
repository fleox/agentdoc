// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { CategoryMeta } from "../core/types";
import type { DocRefOptions, SetCategoryInput } from "./contract";
import { notImplemented } from "./stub";

export function listCategories(ctx: OpsContext, opts?: DocRefOptions): CategoryMeta[] {
  void [ctx, opts];
  throw notImplemented("listCategories");
}

export function setCategory(ctx: OpsContext, input: SetCategoryInput): Promise<CategoryMeta> {
  void [ctx, input];
  throw notImplemented("setCategory");
}

export function deleteCategory(ctx: OpsContext, dir: string, opts?: DocRefOptions): Promise<void> {
  void [ctx, dir, opts];
  throw notImplemented("deleteCategory");
}
