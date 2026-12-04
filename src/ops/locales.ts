// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { LocaleDef } from "../core/types";
import type { DocDetails, TranslationStatusEntry } from "./contract";
import { notImplemented } from "./stub";

export function listLocales(ctx: OpsContext): LocaleDef[] {
  void [ctx];
  throw notImplemented("listLocales");
}

export function addLocale(ctx: OpsContext, locale: Omit<LocaleDef, "id">): Promise<LocaleDef> {
  void [ctx, locale];
  throw notImplemented("addLocale");
}

export function updateLocale(ctx: OpsContext, code: string, patch: Partial<Omit<LocaleDef, "id" | "code">>): Promise<LocaleDef> {
  void [ctx, code, patch];
  throw notImplemented("updateLocale");
}

export function removeLocale(ctx: OpsContext, code: string, opts?: { deleteTranslations?: boolean }): Promise<{ deletedDocs: number }> {
  void [ctx, code, opts];
  throw notImplemented("removeLocale");
}

export function translationStatus(ctx: OpsContext, locale: string, opts?: { version?: string }): TranslationStatusEntry[] {
  void [ctx, locale, opts];
  throw notImplemented("translationStatus");
}

export function saveTranslation(ctx: OpsContext, input: { source: string; locale: string; version?: string; title?: string; frontMatter?: Record<string, unknown>; body: string }): Promise<DocDetails> {
  void [ctx, input];
  throw notImplemented("saveTranslation");
}
