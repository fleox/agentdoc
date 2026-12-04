// Redirects (.agentdoc/redirects.json). `from` / `to` are site paths
// relative to the baseUrl ("/old/page"); `to` may also be an absolute URL.

import { canonicalPath } from "../core/routes";
import type { Redirect } from "../core/types";
import type { StoredDoc } from "../data/types";
import { assertCan, OpsError, type OpsContext } from "./context";
import { modelFor, redirectsOf, siteOf } from "./helpers";
import { joinUrl } from "../core/routes";

export function listRedirects(ctx: OpsContext): Redirect[] {
  assertCan(ctx, "docs.read");
  return [...redirectsOf(ctx.store)].sort((a, b) => a.from.localeCompare(b.from));
}

function normalizeFrom(from: string): string {
  const f = (from ?? "").trim();
  if (!f.startsWith("/") || /\s/.test(f)) throw new OpsError("validation", `from must be a site path starting with "/" (got "${from}").`);
  return canonicalPath(f);
}

export async function addRedirect(ctx: OpsContext, input: { from: string; to: string; reason?: string }): Promise<Redirect> {
  assertCan(ctx, "docs.write");
  const from = normalizeFrom(input.from);
  const to = (input.to ?? "").trim();
  if (!to || (!to.startsWith("/") && !/^https?:\/\//i.test(to))) throw new OpsError("validation", 'to must be a site path ("/new/page") or an absolute URL.');
  if (!/^https?:\/\//i.test(to) && canonicalPath(to) === from) throw new OpsError("validation", "A redirect can't point to itself.");
  const site = siteOf(ctx.store);
  const page = modelFor(ctx.store).routes.find((r) => r.kind !== "redirect" && canonicalPath(r.path) === canonicalPath(joinUrl(site.baseUrl, from)));
  if (page) throw new OpsError("conflict", `${from} is an existing page (${page.kind}); a redirect would hide it.`);
  const existing = ctx.store.get("redirects", from) as unknown as Redirect | undefined;
  if (existing && existing.to !== to) throw new OpsError("conflict", `${from} already redirects to ${existing.to}; remove it first.`);
  const redirect: Redirect = { id: from, from, to, createdAt: existing?.createdAt ?? ctx.now(), reason: input.reason ?? "manual" };
  await ctx.store.write([{ op: "set", collection: "redirects", doc: redirect as unknown as StoredDoc }], { message: `Add redirect ${from} → ${to}` });
  return redirect;
}

export async function removeRedirect(ctx: OpsContext, from: string): Promise<void> {
  assertCan(ctx, "docs.write");
  const id = ctx.store.get("redirects", from) ? from : normalizeFrom(from);
  if (!ctx.store.get("redirects", id)) throw new OpsError("notFound", `No redirect from ${from}.`);
  await ctx.store.write([{ op: "delete", collection: "redirects", id }], { message: `Remove redirect ${from}` });
}
