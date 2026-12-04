// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { AssetMeta } from "../core/types";
import { notImplemented } from "./stub";

export function listAssets(ctx: OpsContext, opts?: { prefix?: string }): AssetMeta[] {
  void [ctx, opts];
  throw notImplemented("listAssets");
}

export function uploadAsset(ctx: OpsContext, input: { path: string; bytes: Uint8Array; mime?: string }): Promise<AssetMeta> {
  void [ctx, input];
  throw notImplemented("uploadAsset");
}

export function getAssetBytes(ctx: OpsContext, ref: string): Promise<Uint8Array> {
  void [ctx, ref];
  throw notImplemented("getAssetBytes");
}

export function deleteAsset(ctx: OpsContext, ref: string, opts?: { force?: boolean }): Promise<void> {
  void [ctx, ref, opts];
  throw notImplemented("deleteAsset");
}

export function assetUsage(ctx: OpsContext, ref: string): { storeId: string; title: string }[] {
  void [ctx, ref];
  throw notImplemented("assetUsage");
}
