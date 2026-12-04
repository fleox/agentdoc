// Categories (`_category_.json`): label, position, collapsed state and
// link (doc or generated index) of a docs folder.

import type { CategoryLink, CategoryMeta } from "../core/types";
import { categoryStoreId } from "../core/routes";
import type { StoredDoc } from "../data/types";
import { assertCan, OpsError, type OpsContext } from "./context";
import type { DocRefOptions, SetCategoryInput } from "./contract";
import { categoriesOf, isPlainObject, modelFor, normalizeDir, plain, scope } from "./helpers";

export function listCategories(ctx: OpsContext, opts?: DocRefOptions): CategoryMeta[] {
  assertCan(ctx, "docs.read");
  const { version, locale } = scope(ctx.store, opts);
  return categoriesOf(ctx.store)
    .filter((c) => c.version === version && c.locale === locale)
    .sort((a, b) => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0));
}

function validateLink(link: unknown): CategoryLink | null | undefined {
  if (link === undefined || link === null) return link as null | undefined;
  if (!isPlainObject(link)) throw new OpsError("validation", "link must be { type: \"doc\", id } or { type: \"generated-index\", … } or null.");
  if (link.type === "doc") {
    if (typeof link.id !== "string" || !link.id) throw new OpsError("validation", "A doc link needs an id.");
    return { type: "doc", id: link.id };
  }
  if (link.type === "generated-index") {
    for (const k of ["title", "description", "slug", "image"] as const) {
      if (link[k] !== undefined && typeof link[k] !== "string") throw new OpsError("validation", `link.${k} must be a string.`);
    }
    if (typeof link.slug === "string" && !link.slug.startsWith("/")) throw new OpsError("validation", 'link.slug must start with "/".');
    return link as CategoryLink;
  }
  throw new OpsError("validation", `Unknown category link type "${String(link.type)}".`);
}

export async function setCategory(ctx: OpsContext, input: SetCategoryInput): Promise<CategoryMeta> {
  assertCan(ctx, "docs.write");
  const { version, locale } = scope(ctx.store, input);
  const dir = normalizeDir(input.dir);
  if (!dir) throw new OpsError("validation", "dir is required (a folder inside the docs folder).");
  const id = categoryStoreId(version, locale, dir);
  const existing = ctx.store.get("categories", id) as unknown as CategoryMeta | undefined;
  const next: Record<string, unknown> = existing ? (plain(existing) as unknown as Record<string, unknown>) : { id, version, locale, dir };
  const check = (k: string, v: unknown, type: string) => {
    if (v !== undefined && v !== null && typeof v !== type) throw new OpsError("validation", `${k} must be a ${type}.`);
  };
  check("label", input.label, "string");
  check("position", input.position, "number");
  check("collapsible", input.collapsible, "boolean");
  check("collapsed", input.collapsed, "boolean");
  check("className", input.className, "string");
  check("description", input.description, "string");
  for (const k of ["label", "position", "collapsible", "collapsed", "className", "description", "customProps", "extra"] as const) {
    const v = (input as unknown as Record<string, unknown>)[k];
    if (v === undefined) continue;
    if (v === null) delete next[k];
    else next[k] = v;
  }
  if ("link" in input) {
    const link = validateLink(input.link);
    if (link === undefined) delete next.link;
    else next.link = link;
    if (link && link.type === "doc") {
      const model = modelFor(ctx.store, version, locale);
      const local = [...model.docsById.keys()].some((d) => d === link.id || (d.startsWith(dir + "/") && d.split("/").pop() === link.id));
      if (!local) throw new OpsError("validation", `Doc "${link.id}" not found for the category link.`);
    }
  }
  await ctx.store.write([{ op: "set", collection: "categories", doc: next as StoredDoc }], { message: `${existing ? "Update" : "Create"} category ${dir}` });
  return ctx.store.get("categories", id) as unknown as CategoryMeta;
}

export async function deleteCategory(ctx: OpsContext, dir: string, opts?: DocRefOptions): Promise<void> {
  assertCan(ctx, "docs.write");
  const { version, locale } = scope(ctx.store, opts);
  const id = categoryStoreId(version, locale, normalizeDir(dir));
  if (!ctx.store.get("categories", id)) throw new OpsError("notFound", `No category metadata for "${dir}".`);
  await ctx.store.write([{ op: "delete", collection: "categories", id }], { message: `Delete category ${dir}` });
}
