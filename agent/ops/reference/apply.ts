import type { OpsContext } from "../../../src/ops/context";
import type { DocRefOptions, DocSummary } from "../../../src/ops/contract";
import { GENERATED_KEY, type GeneratedDoc, type GeneratedReference } from "./types";

// Applies a generated reference to a project — additive and idempotent:
//   - a doc that doesn't exist is created;
//   - a generated doc (front matter agentdoc_generated) whose content
//     changed is updated; an identical one is left untouched;
//   - a hand-written doc at the same path is NEVER overwritten (listed in
//     `kept`), and nothing is ever deleted (stale pages are only listed);
//   - the folder's _category_.json gets a label / position when missing.
// Everything is written in ONE store write (one commit on git).

export interface ReferenceOps {
  listDocs(ctx: OpsContext, opts: DocRefOptions & { dir?: string }): DocSummary[];
  getDoc(ctx: OpsContext, ref: string, opts?: DocRefOptions): { page: { frontMatter: Record<string, unknown>; body: string } };
  createDoc(ctx: OpsContext, input: DocRefOptions & { path: string; title?: string; frontMatter?: Record<string, unknown>; body?: string }): Promise<unknown>;
  updateDoc(ctx: OpsContext, ref: string, patch: { frontMatter?: Record<string, unknown>; body?: string; replaceFrontMatter?: boolean }, opts?: DocRefOptions): Promise<unknown>;
  listCategories(ctx: OpsContext, opts?: DocRefOptions): { dir: string; label?: string }[];
  setCategory(ctx: OpsContext, input: DocRefOptions & { dir: string; label?: string; position?: number; description?: string; link?: unknown }): Promise<unknown>;
  runStaged<T>(ctx: OpsContext, work: (staged: OpsContext) => Promise<T>, message: (r: T) => string): Promise<T>;
}

export interface ReferencePlan {
  kind: string;
  source: string;
  into: string;
  create: string[];
  update: string[];
  unchanged: string[];
  // Hand-written docs at a generated path: kept as they are.
  kept: string[];
  // Generated docs of an earlier run that this run no longer produces (not deleted).
  stale: string[];
  category: "create" | "unchanged";
}

export function frontMatterOf(doc: GeneratedDoc, gen: GeneratedReference): Record<string, unknown> {
  return {
    title: doc.title,
    ...(doc.description ? { description: doc.description } : {}),
    ...(doc.sidebarPosition !== undefined ? { sidebar_position: doc.sidebarPosition } : {}),
    ...(doc.frontMatter ?? {}),
    [GENERATED_KEY]: `${gen.kind}: ${gen.source}`,
  };
}

const norm = (s: string) => s.replace(/\r\n/g, "\n").trim();

function sameFrontMatter(current: Record<string, unknown>, wanted: Record<string, unknown>): boolean {
  return Object.entries(wanted).every(([k, v]) => JSON.stringify(current[k]) === JSON.stringify(v));
}

export function planReference(ctx: OpsContext, ops: ReferenceOps, gen: GeneratedReference, opts: DocRefOptions = {}): ReferencePlan {
  const existing = new Map(ops.listDocs(ctx, { ...opts, ...(gen.into ? { dir: gen.into } : {}) }).map((d) => [d.path, d]));
  const plan: ReferencePlan = { kind: gen.kind, source: gen.source, into: gen.into, create: [], update: [], unchanged: [], kept: [], stale: [], category: "unchanged" };
  const produced = new Set<string>();
  for (const doc of gen.docs) {
    produced.add(doc.path);
    const cur = existing.get(doc.path);
    if (!cur) {
      plan.create.push(doc.path);
      continue;
    }
    const { page } = ops.getDoc(ctx, cur.storeId, opts);
    if (!(GENERATED_KEY in page.frontMatter)) plan.kept.push(doc.path);
    else if (norm(page.body) === norm(doc.body) && sameFrontMatter(page.frontMatter, frontMatterOf(doc, gen))) plan.unchanged.push(doc.path);
    else plan.update.push(doc.path);
  }
  for (const [path, d] of existing) {
    if (produced.has(path)) continue;
    const { page } = ops.getDoc(ctx, d.storeId, opts);
    if (String(page.frontMatter[GENERATED_KEY] ?? "").startsWith(`${gen.kind}:`)) plan.stale.push(path);
  }
  if (gen.into && !ops.listCategories(ctx, opts).some((c) => c.dir === gen.into)) plan.category = "create";
  return plan;
}

export async function applyReference(ctx: OpsContext, ops: ReferenceOps, gen: GeneratedReference, opts: DocRefOptions = {}): Promise<ReferencePlan> {
  const plan = planReference(ctx, ops, gen, opts);
  if (!plan.create.length && !plan.update.length && plan.category === "unchanged") return plan;
  const byPath = new Map(gen.docs.map((d) => [d.path, d]));
  await ops.runStaged(
    ctx,
    async (staged) => {
      if (plan.category === "create") {
        await ops.setCategory(staged, { ...opts, dir: gen.into, label: gen.category.label, ...(gen.category.position !== undefined ? { position: gen.category.position } : {}), ...(gen.category.description ? { description: gen.category.description } : {}) });
      }
      for (const path of plan.create) {
        const doc = byPath.get(path)!;
        await ops.createDoc(staged, { ...opts, path, frontMatter: frontMatterOf(doc, gen), body: doc.body });
      }
      if (plan.update.length) {
        const current = new Map(ops.listDocs(staged, { ...opts, ...(gen.into ? { dir: gen.into } : {}) }).map((d) => [d.path, d.storeId]));
        for (const path of plan.update) {
          const doc = byPath.get(path)!;
          await ops.updateDoc(staged, current.get(path) ?? path, { frontMatter: frontMatterOf(doc, gen), body: doc.body }, opts);
        }
      }
      return plan;
    },
    () => `Reference (${gen.kind}: ${gen.source}): ${plan.create.length} created, ${plan.update.length} updated`,
  );
  return plan;
}

// The real ops (lazy: the engine loads only when a command applies a reference).
export async function engineReferenceOps(): Promise<ReferenceOps> {
  const [docs, categories, staged] = await Promise.all([import("../../../src/ops/docs"), import("../../../src/ops/categories"), import("../../../src/ops/staged")]);
  return {
    listDocs: docs.listDocs,
    getDoc: (ctx, ref, o) => docs.getDoc(ctx, ref, o) as unknown as { page: { frontMatter: Record<string, unknown>; body: string } },
    createDoc: docs.createDoc,
    updateDoc: docs.updateDoc,
    listCategories: categories.listCategories,
    setCategory: (ctx, input) => categories.setCategory(ctx, input as Parameters<typeof categories.setCategory>[1]),
    runStaged: (ctx, work, message) => staged.runStaged(ctx, work, (r) => message(r)),
  };
}
