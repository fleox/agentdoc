// Sidebars (sidebars.json / versioned_sidebars): raw get / set and the
// resolved tree themes render.

import { defaultSidebars, normalizeSidebarItems, resolveSidebars } from "../core/sidebar";
import type { ResolvedSidebarItem, SidebarsDoc } from "../core/types";
import type { StoredDoc } from "../data/types";
import { assertCan, OpsError, type OpsContext } from "./context";
import type { DocRefOptions } from "./contract";
import { isPlainObject, modelFor, requireVersion, scope } from "./helpers";

export function getSidebars(ctx: OpsContext, version?: string): SidebarsDoc {
  assertCan(ctx, "docs.read");
  const v = requireVersion(ctx.store, version);
  const stored = ctx.store.get("sidebars", v) as unknown as SidebarsDoc | undefined;
  return stored ?? { id: v, version: v, sidebars: defaultSidebars() };
}

export async function setSidebars(ctx: OpsContext, version: string, sidebars: SidebarsDoc["sidebars"]): Promise<SidebarsDoc> {
  assertCan(ctx, "docs.write");
  const v = requireVersion(ctx.store, version);
  if (!isPlainObject(sidebars) || !Object.keys(sidebars).length) throw new OpsError("validation", 'sidebars must be an object: { "sidebarId": [items] }.');
  const shape: string[] = [];
  for (const [id, items] of Object.entries(sidebars)) normalizeSidebarItems(items, shape, `sidebar "${id}"`);
  if (shape.length) throw new OpsError("validation", `Invalid sidebars: ${shape.join(" ")}`, { issues: shape });
  // Unknown doc ids are errors (Docusaurus fails the build on them).
  const model = modelFor(ctx.store, v);
  const ctxDocs = model.docs.filter((d) => !d.draft).map((d) => ({ docId: d.docId, path: d.path, permalink: d.permalink, title: d.title, frontMatter: d.frontMatter ?? {}, unlisted: d.unlisted }));
  const check = resolveSidebars(sidebars, { docs: ctxDocs, categories: [], versionBase: model.versionBase ?? "/", draftIds: new Set(model.docs.filter((d) => d.draft).map((d) => d.docId)) });
  const unknown = check.warnings.filter((w) => w.includes("unknown doc id") || w.includes("links to unknown doc"));
  if (unknown.length) throw new OpsError("validation", unknown.join(" "), { issues: unknown });
  const doc: SidebarsDoc = { id: v, version: v, sidebars };
  await ctx.store.write([{ op: "set", collection: "sidebars", doc: doc as unknown as StoredDoc }], { message: `Update sidebars${v === "current" ? "" : ` (version ${v})`}` });
  return doc;
}

export function getResolvedSidebars(ctx: OpsContext, opts?: DocRefOptions): Record<string, ResolvedSidebarItem[]> {
  assertCan(ctx, "docs.read");
  const { version, locale } = scope(ctx.store, opts);
  return modelFor(ctx.store, version, locale).sidebars;
}
