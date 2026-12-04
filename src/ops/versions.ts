// Docs versions (versions.json + versioned_docs/ + versioned_sidebars/).
// createVersion snapshots the current docs, categories and sidebars of
// every locale into the new version — one write.

import { projectVersions } from "../core/project";
import { defaultSidebars } from "../core/sidebar";
import { categoryStoreId, docStoreId, orderVersions } from "../core/routes";
import { CURRENT_VERSION, type VersionDef } from "../core/types";
import type { DocMutation, StoredDoc } from "../data/types";
import { assertCan, emit, OpsError, type OpsContext } from "./context";
import { categoriesOf, docsOf, plain, siteOf, sidebarsOf, versionsOf, withNavbarDropdown } from "./helpers";

type StoredVersion = VersionDef & { position?: number };

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const BANNERS = ["none", "unreleased", "unmaintained"];

export function listVersions(ctx: OpsContext): VersionDef[] {
  assertCan(ctx, "docs.read");
  return projectVersions(siteOf(ctx.store), versionsOf(ctx.store));
}

function validatePatch(patch: Record<string, unknown>): void {
  if (patch.label !== undefined && patch.label !== null && typeof patch.label !== "string") throw new OpsError("validation", "label must be a string.");
  if (patch.path !== undefined && patch.path !== null && (typeof patch.path !== "string" || /[?#\s]/.test(patch.path))) throw new OpsError("validation", "path must be a URL segment.");
  if (patch.banner !== undefined && patch.banner !== null && !BANNERS.includes(String(patch.banner))) throw new OpsError("validation", `banner must be one of ${BANNERS.join(", ")}.`);
  for (const k of ["badge", "noIndex"]) if (patch[k] !== undefined && patch[k] !== null && typeof patch[k] !== "boolean") throw new OpsError("validation", `${k} must be true or false.`);
}

export async function createVersion(ctx: OpsContext, name: string, opts: { label?: string; /** Add a version dropdown to the navbar when it has none (default true). */ navbarDropdown?: boolean } = {}): Promise<{ version: VersionDef; docs: number }> {
  assertCan(ctx, "versions.write");
  const n = (name ?? "").trim();
  if (!NAME_RE.test(n) || n === CURRENT_VERSION) throw new OpsError("validation", `Invalid version name "${name}" (letters, digits, ".", "-", "_"; not "current").`);
  if (ctx.store.get("versions", n)) throw new OpsError("conflict", `Version "${n}" already exists.`);
  validatePatch({ label: opts.label });
  const now = ctx.now();
  const released = orderVersions(versionsOf(ctx.store)) as StoredVersion[];
  const minPos = released.reduce((m, v) => Math.min(m, v.position ?? 0), 0);
  // Existing versions get explicit positions so the new one is the newest.
  const mutations: DocMutation[] = released.map((v, i) => ({ op: "set" as const, collection: "versions" as const, doc: { ...plain(v), position: v.position ?? i } as unknown as StoredDoc }));
  const version: StoredVersion = { id: n, name: n, position: Math.min(minPos, 0) - 1, createdAt: now, ...(opts.label ? { label: opts.label } : {}) };
  mutations.push({ op: "set", collection: "versions", doc: version as unknown as StoredDoc });
  let count = 0;
  for (const d of docsOf(ctx.store)) {
    if (d.version !== CURRENT_VERSION) continue;
    const { frontMatterError: _e, ...rest } = plain(d) as typeof d & { frontMatterError?: unknown };
    mutations.push({ op: "set", collection: "docs", doc: { ...rest, id: docStoreId(n, d.locale, d.path), version: n, createdAt: now, updatedAt: now } as unknown as StoredDoc });
    count++;
  }
  for (const c of categoriesOf(ctx.store)) {
    if (c.version !== CURRENT_VERSION) continue;
    mutations.push({ op: "set", collection: "categories", doc: { ...plain(c), id: categoryStoreId(n, c.locale, c.dir), version: n } as unknown as StoredDoc });
  }
  const current = sidebarsOf(ctx.store).find((s) => s.version === CURRENT_VERSION);
  mutations.push({ op: "set", collection: "sidebars", doc: { id: n, version: n, sidebars: current ? plain(current.sidebars) : defaultSidebars() } as unknown as StoredDoc });
  // First release: readers need the version dropdown (unless the navbar has one).
  const withDropdown = opts.navbarDropdown === false ? null : withNavbarDropdown(ctx.store, "docsVersionDropdown");
  if (withDropdown) mutations.push({ op: "set", collection: "config", doc: { ...withDropdown, id: "site", updatedAt: now } as StoredDoc });
  await ctx.store.write(mutations, { message: `Create version ${n} (${count} docs)` });
  await emit(ctx, "config.updated", { id: `version:${n}` });
  return { version: listVersions(ctx).find((v) => v.name === n)!, docs: count };
}

export async function updateVersion(ctx: OpsContext, name: string, patch: Partial<Omit<VersionDef, "id" | "name">>): Promise<VersionDef> {
  assertCan(ctx, "versions.write");
  const existing = ctx.store.get("versions", name) as unknown as StoredVersion | undefined;
  if (!existing && name !== CURRENT_VERSION) throw new OpsError("notFound", `Version "${name}" not found.`);
  validatePatch(patch as Record<string, unknown>);
  const next: Record<string, unknown> = existing ? (plain(existing) as unknown as Record<string, unknown>) : { id: CURRENT_VERSION, name: CURRENT_VERSION };
  for (const [k, v] of Object.entries(patch)) {
    if (k === "id" || k === "name" || v === undefined) continue;
    if (v === null) delete next[k];
    else next[k] = v;
  }
  await ctx.store.write([{ op: "set", collection: "versions", doc: next as StoredDoc }], { message: `Update version ${name}` });
  await emit(ctx, "config.updated", { id: `version:${name}` });
  return listVersions(ctx).find((v) => v.name === name)!;
}

export async function deleteVersion(ctx: OpsContext, name: string): Promise<{ deletedDocs: number }> {
  assertCan(ctx, "versions.write");
  if (name === CURRENT_VERSION) throw new OpsError("validation", "The current version can't be deleted.");
  if (!ctx.store.get("versions", name)) throw new OpsError("notFound", `Version "${name}" not found.`);
  const mutations: DocMutation[] = [{ op: "delete", collection: "versions", id: name }];
  let deletedDocs = 0;
  for (const d of docsOf(ctx.store)) {
    if (d.version !== name) continue;
    mutations.push({ op: "delete", collection: "docs", id: d.id });
    deletedDocs++;
  }
  for (const c of categoriesOf(ctx.store)) if (c.version === name) mutations.push({ op: "delete", collection: "categories", id: c.id });
  if (ctx.store.get("sidebars", name)) mutations.push({ op: "delete", collection: "sidebars", id: name });
  await ctx.store.write(mutations, { message: `Delete version ${name} (${deletedDocs} docs)` });
  await emit(ctx, "config.updated", { id: `version:${name}` });
  return { deletedDocs };
}
