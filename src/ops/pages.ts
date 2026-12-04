// Standalone Markdown pages (src/pages/*.md).

import { patchFrontMatter } from "../core/frontMatter";
import { localizedStoreId } from "../core/routes";
import type { StandalonePage } from "../core/types";
import type { StoredDoc } from "../data/types";
import { assertCan, OpsError, type OpsContext } from "./context";
import { cleanPage, normalizeMarkdownPath, pagesOf, plain, requireLocale } from "./helpers";

export function listPages(ctx: OpsContext, opts: { locale?: string } = {}): StandalonePage[] {
  assertCan(ctx, "docs.read");
  const locale = requireLocale(ctx.store, opts.locale);
  return pagesOf(ctx.store)
    .filter((p) => p.locale === locale)
    .sort((a, b) => a.path.localeCompare(b.path));
}

export function getPage(ctx: OpsContext, ref: string, opts: { locale?: string } = {}): StandalonePage {
  assertCan(ctx, "docs.read");
  const locale = requireLocale(ctx.store, opts.locale);
  const r = (ref ?? "").trim().replace(/^\/+/, "").replace(/^src\/pages\//, "");
  const candidates = [ref, localizedStoreId(locale, r), localizedStoreId(locale, `${r}.md`), localizedStoreId(locale, `${r}.mdx`), localizedStoreId(locale, `${r || "index"}/index.md`), localizedStoreId(locale, r ? `${r}/index.md` : "index.md")];
  for (const id of candidates) {
    const p = ctx.store.get("pages", id);
    if (p) return p as unknown as StandalonePage;
  }
  throw new OpsError("notFound", `Page "${ref}" not found.`);
}

export async function createPage(ctx: OpsContext, input: { path: string; title?: string; body: string; frontMatter?: Record<string, unknown>; locale?: string }): Promise<StandalonePage> {
  assertCan(ctx, "docs.write");
  const locale = requireLocale(ctx.store, input.locale);
  const path = normalizeMarkdownPath((input.path ?? "").replace(/^\/*src\/pages\//, ""));
  const id = localizedStoreId(locale, path);
  if (ctx.store.get("pages", id)) throw new OpsError("conflict", `A page already exists at src/pages/${path}.`);
  const now = ctx.now();
  const page: StandalonePage = { id, locale, path, format: path.endsWith(".mdx") ? "mdx" : "md", frontMatter: { ...(input.title ? { title: input.title } : {}), ...(input.frontMatter ?? {}) }, body: input.body ?? "", createdAt: now, updatedAt: now };
  await ctx.store.write([{ op: "set", collection: "pages", doc: page as unknown as StoredDoc }], { message: `Create page ${path}` });
  return page;
}

export async function updatePage(ctx: OpsContext, ref: string, patch: { frontMatter?: Record<string, unknown>; body?: string; replaceFrontMatter?: boolean }, opts: { locale?: string } = {}): Promise<StandalonePage> {
  assertCan(ctx, "docs.write");
  const before = getPage(ctx, ref, opts);
  const fm = patch.frontMatter ? patch.replaceFrontMatter ? Object.fromEntries(Object.entries(patch.frontMatter).filter(([, v]) => v !== undefined && v !== null)) : patchFrontMatter(plain(before.frontMatter), patch.frontMatter) : plain(before.frontMatter);
  const body = typeof patch.body === "string" ? patch.body : before.body;
  if (JSON.stringify(fm) === JSON.stringify(before.frontMatter) && body === before.body) return before;
  const after: StandalonePage = { ...cleanPage(plain(before)), frontMatter: fm, body, updatedAt: ctx.now() };
  await ctx.store.write([{ op: "set", collection: "pages", doc: after as unknown as StoredDoc }], { message: `Update page ${before.path}` });
  return after;
}

export async function deletePage(ctx: OpsContext, ref: string, opts: { locale?: string } = {}): Promise<void> {
  assertCan(ctx, "docs.write");
  const page = getPage(ctx, ref, opts);
  await ctx.store.write([{ op: "delete", collection: "pages", id: page.id }], { message: `Delete page ${page.path}` });
}
