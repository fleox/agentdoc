// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { ImportOptions, ImportReport, ProjectFiles } from "./contract";
import { notImplemented } from "./stub";

export function importDocusaurus(ctx: OpsContext, files: ProjectFiles, opts?: ImportOptions): Promise<ImportReport> {
  void [ctx, files, opts];
  throw notImplemented("importDocusaurus");
}

export function exportDocusaurus(ctx: OpsContext, opts?: { format?: "agentdoc" | "docusaurus" }): Promise<ProjectFiles> {
  void [ctx, opts];
  throw notImplemented("exportDocusaurus");
}

export function parseDocusaurusConfig(source: string): { config: Record<string, unknown>; warnings: string[] } {
  void [source];
  throw notImplemented("parseDocusaurusConfig");
}
