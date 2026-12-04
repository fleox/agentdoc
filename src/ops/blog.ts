// CONTRACT STUB (see CLAUDE.md "Ops contract") — owned by agent A.
// Signatures are stable; implement the bodies, add optional params / new exports freely.

import type { OpsContext } from "./context";
import type { BlogAuthor, BlogFrontMatter, BlogPost } from "../core/types";
import { notImplemented } from "./stub";

export function listBlogPosts(ctx: OpsContext, opts?: { locale?: string; includeDrafts?: boolean }): BlogPost[] {
  void [ctx, opts];
  throw notImplemented("listBlogPosts");
}

export function getBlogPost(ctx: OpsContext, ref: string, opts?: { locale?: string }): BlogPost {
  void [ctx, ref, opts];
  throw notImplemented("getBlogPost");
}

export function createBlogPost(ctx: OpsContext, input: { slug: string; title: string; date?: string; authors?: string[]; tags?: string[]; body: string; frontMatter?: BlogFrontMatter; locale?: string }): Promise<BlogPost> {
  void [ctx, input];
  throw notImplemented("createBlogPost");
}

export function updateBlogPost(ctx: OpsContext, ref: string, patch: { frontMatter?: Record<string, unknown>; body?: string }, opts?: { locale?: string }): Promise<BlogPost> {
  void [ctx, ref, patch, opts];
  throw notImplemented("updateBlogPost");
}

export function deleteBlogPost(ctx: OpsContext, ref: string, opts?: { locale?: string }): Promise<void> {
  void [ctx, ref, opts];
  throw notImplemented("deleteBlogPost");
}

export function listAuthors(ctx: OpsContext): BlogAuthor[] {
  void [ctx];
  throw notImplemented("listAuthors");
}

export function setAuthor(ctx: OpsContext, author: BlogAuthor): Promise<BlogAuthor> {
  void [ctx, author];
  throw notImplemented("setAuthor");
}

export function deleteAuthor(ctx: OpsContext, id: string): Promise<void> {
  void [ctx, id];
  throw notImplemented("deleteAuthor");
}
