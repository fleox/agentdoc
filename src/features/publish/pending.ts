// Pending changes: content edited after the last publish.
import { useOpsQuery } from "../../app/DocsDataContext";
import type { OpsContext } from "../../ops/context";
import { listDocs } from "../../ops/docs";
import { listBlogPosts } from "../../ops/blog";
import { listPages } from "../../ops/pages";
import { listLocales } from "../../ops/locales";
import { listVersions } from "../../ops/versions";
import { getStats } from "../../ops/stats";

export function pendingChanges(ctx: OpsContext): { count: number; lastPublishedAt?: number } {
  const { lastPublishedAt } = getStats(ctx);
  const since = lastPublishedAt ?? 0;
  let count = 0;
  const locales = listLocales(ctx).map((l) => l.code);
  for (const v of listVersions(ctx)) for (const locale of locales) count += listDocs(ctx, { version: v.name, locale }).filter((d) => d.updatedAt > since).length;
  for (const locale of locales) {
    count += listBlogPosts(ctx, { locale, includeDrafts: true }).filter((p) => p.updatedAt > since).length;
    count += listPages(ctx, { locale }).filter((p) => p.updatedAt > since).length;
  }
  return { count, lastPublishedAt };
}

export function usePendingChanges() {
  return useOpsQuery((ctx) => pendingChanges(ctx));
}
