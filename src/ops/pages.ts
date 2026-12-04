// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { StandalonePage } from "../core/types";
import { notImplemented } from "./stub";

export function listPages(ctx: OpsContext, opts?: { locale?: string }): StandalonePage[] {
  void [ctx, opts];
  throw notImplemented("listPages");
}

export function getPage(ctx: OpsContext, ref: string, opts?: { locale?: string }): StandalonePage {
  void [ctx, ref, opts];
  throw notImplemented("getPage");
}

export function createPage(ctx: OpsContext, input: { path: string; title?: string; body: string; frontMatter?: Record<string, unknown>; locale?: string }): Promise<StandalonePage> {
  void [ctx, input];
  throw notImplemented("createPage");
}

export function updatePage(ctx: OpsContext, ref: string, patch: { frontMatter?: Record<string, unknown>; body?: string }, opts?: { locale?: string }): Promise<StandalonePage> {
  void [ctx, ref, patch, opts];
  throw notImplemented("updatePage");
}

export function deletePage(ctx: OpsContext, ref: string, opts?: { locale?: string }): Promise<void> {
  void [ctx, ref, opts];
  throw notImplemented("deletePage");
}
