// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { VersionDef } from "../core/types";
import { notImplemented } from "./stub";

export function listVersions(ctx: OpsContext): VersionDef[] {
  void [ctx];
  throw notImplemented("listVersions");
}

export function createVersion(ctx: OpsContext, name: string, opts?: { label?: string }): Promise<{ version: VersionDef; docs: number }> {
  void [ctx, name, opts];
  throw notImplemented("createVersion");
}

export function updateVersion(ctx: OpsContext, name: string, patch: Partial<Omit<VersionDef, "id" | "name">>): Promise<VersionDef> {
  void [ctx, name, patch];
  throw notImplemented("updateVersion");
}

export function deleteVersion(ctx: OpsContext, name: string): Promise<{ deletedDocs: number }> {
  void [ctx, name];
  throw notImplemented("deleteVersion");
}
