// Project counters for dashboards / `agentdoc status`.

import { countWords } from "../core/markdownScan";
import type { PublishState } from "../core/types";
import { assertCan, type OpsContext } from "./context";
import { blogOf, docsOf, localeCodes, pagesOf, versionNames } from "./helpers";

export function getStats(ctx: OpsContext): { docs: number; words: number; versions: number; locales: number; blog: number; pages: number; assets: number; lastPublishedAt?: number } {
  assertCan(ctx, "docs.read");
  const docs = docsOf(ctx.store).filter((d) => d.version === "current");
  const state = ctx.store.get("config", "publish-state") as unknown as PublishState | undefined;
  return {
    docs: docs.length,
    words: docs.reduce((n, d) => n + countWords(d.body ?? ""), 0),
    versions: versionNames(ctx.store).length,
    locales: localeCodes(ctx.store).length,
    blog: blogOf(ctx.store).length,
    pages: pagesOf(ctx.store).length,
    assets: ctx.store.list("assets").length,
    ...(state?.lastPublishedAt ? { lastPublishedAt: state.lastPublishedAt } : {}),
  };
}
