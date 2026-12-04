// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import { notImplemented } from "./stub";

export function getStats(ctx: OpsContext): { docs: number; words: number; versions: number; locales: number; blog: number; pages: number; assets: number; lastPublishedAt?: number } {
  void [ctx];
  throw notImplemented("getStats");
}
