// Test helpers shared by op / tool / feature tests: a seeded memory store
// and contexts per role. Not imported by production code.

import { createPluginRegistry, type PluginRegistry } from "../core/pluginRegistry";
import type { DocUser, UserRole } from "../core/types";
import { createMemoryStore } from "../data/memory";
import type { DataStore } from "../data/types";
import { createOpsContext, type OpsContext } from "./context";
import type { ImportReport, ProjectFiles } from "./contract";
import { importDocusaurus } from "./importExport";
import { seedProject } from "./seed";

// 2024-06-15 12:00 UTC — every test sees the same "now".
export const TEST_NOW = Date.UTC(2024, 5, 15, 12, 0, 0);

export const TEST_USERS: Record<UserRole, DocUser> = {
  admin: { id: "u-admin", email: "ada@example.com", name: "Ada Admin", role: "admin" },
  editor: { id: "u-editor", email: "eve@example.com", name: "Eve Editor", role: "editor" },
  viewer: { id: "u-viewer", email: "vic@example.com", name: "Vic Viewer", role: "viewer" },
};

export interface TestDocs {
  store: DataStore;
  plugins: PluginRegistry;
  /** System context (every permission). */
  ctx: OpsContext;
  admin: OpsContext;
  as(role: UserRole | DocUser | null): OpsContext;
  clock: { now: number };
  importReport?: ImportReport;
}

let sampleCache: ProjectFiles | null = null;

/** fixtures/docusaurus-sample as ProjectFiles (Node only — tests). */
export async function readSampleFixture(): Promise<ProjectFiles> {
  if (sampleCache) return sampleCache;
  const fs = await import("node:fs");
  const path = await import("node:path");
  const url = await import("node:url");
  const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "../../fixtures/docusaurus-sample");
  const files: ProjectFiles = new Map();
  const walk = (dir: string) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else {
        const rel = path.relative(root, p).split(path.sep).join("/");
        files.set(rel, /\.(mdx?|json|ya?ml|[jt]sx?|css|txt)$/i.test(rel) ? fs.readFileSync(p, "utf8") : new Uint8Array(fs.readFileSync(p)));
      }
    }
  };
  walk(root);
  sampleCache = files;
  return files;
}

export async function setupTestDocs(opts: { fixture?: "starter" | "sample" | "empty"; now?: number } = {}): Promise<TestDocs> {
  const store = createMemoryStore();
  await store.ready();
  const plugins = createPluginRegistry((hook, err) => {
    throw new Error(`plugin ${hook} failed: ${String(err)}`);
  });
  const clock = { now: opts.now ?? TEST_NOW };
  const now = () => clock.now;
  const ctx = createOpsContext(store, null, { now, plugins });
  let importReport: ImportReport | undefined;
  if (opts.fixture === "sample") importReport = await importDocusaurus(ctx, await readSampleFixture());
  else if (opts.fixture === "starter") await seedProject(ctx, { template: "starter", title: "Test Docs" });
  else if (opts.fixture === "empty") await seedProject(ctx, { template: "empty", title: "Test Docs" });
  await store.write(Object.values(TEST_USERS).map((u) => ({ op: "set" as const, collection: "users" as const, doc: { ...u } })));
  const as = (role: UserRole | DocUser | null): OpsContext => {
    if (role === null) return ctx;
    const user = typeof role === "string" ? TEST_USERS[role] : role;
    return createOpsContext(store, user, { now, plugins });
  };
  return { store, plugins, ctx, admin: as("admin"), as, clock, ...(importReport ? { importReport } : {}) };
}
