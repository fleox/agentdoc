// Blog posts (blog/*.md) and authors (blog/authors.yml).

import { patchFrontMatter, validateBlogFrontMatter } from "../core/frontMatter";
import { blogPathInfo, localizedStoreId } from "../core/routes";
import type { BlogAuthor, BlogFrontMatter, BlogPost } from "../core/types";
import type { StoredDoc } from "../data/types";
import { assertCan, OpsError, type OpsContext } from "./context";
import { authorsOf, blogOf, cleanPage, normalizeMarkdownPath, plain, requireLocale, today } from "./helpers";

function postDate(p: BlogPost): string {
  const fm = p.frontMatter ?? {};
  return typeof fm.date === "string" ? fm.date : (blogPathInfo(p.path).date ?? new Date(p.createdAt || 0).toISOString().slice(0, 10));
}

export function listBlogPosts(ctx: OpsContext, opts: { locale?: string; includeDrafts?: boolean } = {}): BlogPost[] {
  assertCan(ctx, "docs.read");
  const locale = requireLocale(ctx.store, opts.locale);
  return blogOf(ctx.store)
    .filter((p) => p.locale === locale && (opts.includeDrafts !== false || p.frontMatter?.draft !== true))
    .sort((a, b) => (postDate(a) < postDate(b) ? 1 : postDate(a) > postDate(b) ? -1 : a.path.localeCompare(b.path)));
}

export function getBlogPost(ctx: OpsContext, ref: string, opts: { locale?: string } = {}): BlogPost {
  assertCan(ctx, "docs.read");
  const locale = requireLocale(ctx.store, opts.locale);
  const r = (ref ?? "").trim().replace(/^\/+/, "").replace(/^blog\//, "");
  const direct = ctx.store.get("blog", ref) ?? ctx.store.get("blog", localizedStoreId(locale, r)) ?? ctx.store.get("blog", localizedStoreId(locale, `${r}.md`));
  if (direct) return direct as unknown as BlogPost;
  const bySlug = blogOf(ctx.store).find((p) => p.locale === locale && (p.frontMatter?.slug === r || p.frontMatter?.slug === `/${r}` || blogPathInfo(p.path).slug === r || blogPathInfo(p.path).slug.endsWith(`/${r}`)));
  if (bySlug) return bySlug;
  throw new OpsError("notFound", `Blog post "${ref}" not found.`);
}

function assertBlogFrontMatter(fm: Record<string, unknown>): void {
  const issues = validateBlogFrontMatter(fm);
  if (issues.length) throw new OpsError("validation", `Invalid front matter: ${issues.map((i) => i.message).join(" ")}`, { issues });
}

function assertAuthors(ctx: OpsContext, authors: unknown): void {
  const keys = (Array.isArray(authors) ? authors : authors === undefined ? [] : [authors]).filter((a): a is string => typeof a === "string");
  const known = new Set(authorsOf(ctx.store).map((a) => a.id));
  const unknown = keys.filter((k) => !known.has(k));
  if (unknown.length) throw new OpsError("validation", `Unknown author${unknown.length > 1 ? "s" : ""} ${unknown.join(", ")}. Known: ${[...known].join(", ") || "none (add one with setAuthor)"}.`);
}

export async function createBlogPost(ctx: OpsContext, input: { slug: string; title: string; date?: string; authors?: string[]; tags?: string[]; body: string; frontMatter?: BlogFrontMatter; locale?: string }): Promise<BlogPost> {
  assertCan(ctx, "docs.write");
  const locale = requireLocale(ctx.store, input.locale);
  if (!input.title?.trim()) throw new OpsError("validation", "title is required.");
  const slug = (input.slug ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug)) throw new OpsError("validation", `Invalid slug "${input.slug}" (letters, digits, "-", "_", ".").`);
  const date = input.date ?? today(ctx);
  if (!/^\d{4}-\d{2}-\d{2}/.test(date) || Number.isNaN(Date.parse(date))) throw new OpsError("validation", `Invalid date "${input.date}" (YYYY-MM-DD).`);
  const path = normalizeMarkdownPath(`${date.slice(0, 10)}-${slug}.md`);
  const id = localizedStoreId(locale, path);
  if (ctx.store.get("blog", id)) throw new OpsError("conflict", `A blog post already exists at blog/${path}.`);
  const fm: BlogFrontMatter = { title: input.title.trim(), ...(input.authors?.length ? { authors: input.authors } : {}), ...(input.tags?.length ? { tags: input.tags } : {}), ...(input.frontMatter ?? {}) };
  if (input.date && input.date.length > 10) fm.date = input.date;
  assertBlogFrontMatter(fm);
  assertAuthors(ctx, fm.authors);
  const now = ctx.now();
  const post: BlogPost = { id, locale, path, format: "md", frontMatter: fm, body: input.body ?? "", createdAt: now, updatedAt: now };
  await ctx.store.write([{ op: "set", collection: "blog", doc: post as unknown as StoredDoc }], { message: `Create blog post ${path}` });
  return post;
}

export async function updateBlogPost(ctx: OpsContext, ref: string, patch: { frontMatter?: Record<string, unknown>; body?: string; replaceFrontMatter?: boolean }, opts: { locale?: string } = {}): Promise<BlogPost> {
  assertCan(ctx, "docs.write");
  const before = getBlogPost(ctx, ref, opts);
  const fm = patch.frontMatter ? patch.replaceFrontMatter ? Object.fromEntries(Object.entries(patch.frontMatter).filter(([, v]) => v !== undefined && v !== null)) : patchFrontMatter(plain(before.frontMatter), patch.frontMatter) : plain(before.frontMatter);
  assertBlogFrontMatter(fm);
  if (patch.frontMatter && "authors" in patch.frontMatter) assertAuthors(ctx, fm.authors);
  const body = typeof patch.body === "string" ? patch.body : before.body;
  if (JSON.stringify(fm) === JSON.stringify(before.frontMatter) && body === before.body) return before;
  const after: BlogPost = { ...cleanPage(plain(before)), frontMatter: fm, body, updatedAt: ctx.now() };
  await ctx.store.write([{ op: "set", collection: "blog", doc: after as unknown as StoredDoc }], { message: `Update blog post ${before.path}` });
  return after;
}

export async function deleteBlogPost(ctx: OpsContext, ref: string, opts: { locale?: string } = {}): Promise<void> {
  assertCan(ctx, "docs.write");
  const post = getBlogPost(ctx, ref, opts);
  await ctx.store.write([{ op: "delete", collection: "blog", id: post.id }], { message: `Delete blog post ${post.path}` });
}

export function listAuthors(ctx: OpsContext): BlogAuthor[] {
  assertCan(ctx, "docs.read");
  return [...authorsOf(ctx.store)].sort((a, b) => a.id.localeCompare(b.id));
}

export async function setAuthor(ctx: OpsContext, author: BlogAuthor): Promise<BlogAuthor> {
  assertCan(ctx, "docs.write");
  if (!author || !/^[A-Za-z0-9_-]+$/.test(author.id ?? "")) throw new OpsError("validation", "Author id must use letters, digits, '-' or '_'.");
  if (typeof author.name !== "string" || !author.name.trim()) throw new OpsError("validation", "Author name is required.");
  for (const k of ["title", "url", "image_url", "email"] as const) if (author[k] !== undefined && typeof author[k] !== "string") throw new OpsError("validation", `${k} must be a string.`);
  const doc = Object.fromEntries(Object.entries(author).filter(([, v]) => v !== undefined && v !== null)) as unknown as BlogAuthor;
  const exists = !!ctx.store.get("authors", author.id);
  await ctx.store.write([{ op: "set", collection: "authors", doc: doc as unknown as StoredDoc }], { message: `${exists ? "Update" : "Add"} author ${author.id}` });
  return doc;
}

export async function deleteAuthor(ctx: OpsContext, id: string): Promise<void> {
  assertCan(ctx, "docs.write");
  if (!ctx.store.get("authors", id)) throw new OpsError("notFound", `Author "${id}" not found.`);
  const used = blogOf(ctx.store).filter((p) => {
    const a = p.frontMatter?.authors;
    return a === id || (Array.isArray(a) && a.includes(id as never));
  });
  if (used.length) throw new OpsError("conflict", `Author "${id}" is used by ${used.length} post(s): ${used.slice(0, 3).map((p) => p.path).join(", ")}.`);
  await ctx.store.write([{ op: "delete", collection: "authors", id }], { message: `Delete author ${id}` });
}
