// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { DocPage } from "../core/types";
import type { CreateDocInput, DocDetails, DocRefOptions, DocSummary, ListDocsOptions, MoveDocOptions, MoveDocResult, SearchHit, UpdateDocInput } from "./contract";
import { notImplemented } from "./stub";

export function resolveDocRef(ctx: OpsContext, ref: string, opts?: DocRefOptions): DocPage {
  void [ctx, ref, opts];
  throw notImplemented("resolveDocRef");
}

export function listDocs(ctx: OpsContext, opts?: ListDocsOptions): DocSummary[] {
  void [ctx, opts];
  throw notImplemented("listDocs");
}

export function getDoc(ctx: OpsContext, ref: string, opts?: DocRefOptions): DocDetails {
  void [ctx, ref, opts];
  throw notImplemented("getDoc");
}

export function createDoc(ctx: OpsContext, input: CreateDocInput): Promise<DocDetails> {
  void [ctx, input];
  throw notImplemented("createDoc");
}

export function updateDoc(ctx: OpsContext, ref: string, patch: UpdateDocInput, opts?: DocRefOptions): Promise<DocDetails> {
  void [ctx, ref, patch, opts];
  throw notImplemented("updateDoc");
}

export function deleteDoc(ctx: OpsContext, ref: string, opts?: DocRefOptions & { redirectTo?: string }): Promise<{ storeId: string; redirect?: string }> {
  void [ctx, ref, opts];
  throw notImplemented("deleteDoc");
}

export function moveDoc(ctx: OpsContext, ref: string, newPath: string, opts?: DocRefOptions & MoveDocOptions): Promise<MoveDocResult> {
  void [ctx, ref, newPath, opts];
  throw notImplemented("moveDoc");
}

export function reorderDocs(ctx: OpsContext, dir: string, orderedPaths: string[], opts?: DocRefOptions): Promise<{ updated: number }> {
  void [ctx, dir, orderedPaths, opts];
  throw notImplemented("reorderDocs");
}

export function searchDocs(ctx: OpsContext, query: string, opts?: DocRefOptions & { limit?: number }): SearchHit[] {
  void [ctx, query, opts];
  throw notImplemented("searchDocs");
}
