import { accessSync, constants, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { testStorageConnection } from "../../src/shared/storage/testConnection";
import { createRemoteGitTransport } from "../../src/shared/git";
import { subscribeToToasts } from "../../src/shared/lib/toast";
import { installBrowserEnv } from "../browserEnv";
import { adminOps, applyOps, buildConnector, type Target } from "./hosting";
import type { ResolvedPlan } from "./plan";
import { openStore } from "./session";

// Same steps as the setup wizard, driven from Node: check access → open
// the project on its location → fill it when empty (starter / empty
// template, or a Docusaurus import) → upload the admin (+ config.js) to
// <hosting>/<adminFolder>/. Publishing the site itself is `agentdoc
// publish` (after lint), never part of install.

export interface CheckResult {
  ok: boolean;
  detail: string;
}

export interface CheckReport {
  data: CheckResult & { existing: boolean };
  hosting: CheckResult | null;
}

// Toasts raised by src/ code (connector errors…) become notices.
export function collectToasts(): { notices: { level: string; message: string }[]; stop: () => void } {
  const notices: { level: string; message: string }[] = [];
  const stop = subscribeToToasts((t) => notices.push({ level: t.level, message: t.message }));
  return { notices, stop };
}

function gitTransport(settings: Record<string, unknown>) {
  const s = settings as { provider?: string; owner?: string; repo?: string; project?: string; branch?: string; token?: string; apiBaseUrl?: string };
  return createRemoteGitTransport(
    s.provider === "gitlab"
      ? { provider: "gitlab", project: s.project ?? "", branch: s.branch ?? "main", token: s.token ?? "", apiBaseUrl: s.apiBaseUrl }
      : { provider: "github", owner: s.owner ?? "", repo: s.repo ?? "", branch: s.branch ?? "main", token: s.token ?? "", apiBaseUrl: s.apiBaseUrl },
  );
}

// Write access check (git: permissions only, no commit; files: a probe file).
export async function probeTarget(target: Target, opts: { requireSiteUrl: boolean }): Promise<CheckResult> {
  try {
    installBrowserEnv();
    if (target.connectorId === "git-pages") {
      const transport = gitTransport(target.settings);
      const perms = await transport.permissions();
      if (!perms.canWrite) return { ok: false, detail: `${perms.login}: read-only access to ${transport.label}` };
      return { ok: true, detail: `${perms.login} → ${transport.label}${perms.visibility ? ` (${perms.visibility})` : ""}` };
    }
    if (target.connectorId === "s3") {
      return await testStorageConnection("s3", target.settings, { ignore: opts.requireSiteUrl ? [] : ["siteUrl"] });
    }
    if (target.connectorId === "local-folder") {
      // A folder that doesn't exist yet: check that it can be created, without
      // creating it (a dry run writes nothing).
      const folder = resolve(String(target.settings.path ?? ""));
      if (!existsSync(folder)) {
        let parent = dirname(folder);
        while (!existsSync(parent) && dirname(parent) !== parent) parent = dirname(parent);
        accessSync(parent, constants.W_OK);
        return { ok: true, detail: `${folder} (will be created)` };
      }
    }
    const connector = buildConnector(target);
    const probe = ".agentdoc-probe.txt";
    await connector.put({ path: probe, content: `AgentDoc connection test ${new Date().toISOString()}\n` });
    const back = await connector.getBytes?.(probe);
    await connector.delete(probe);
    if (!back) return { ok: false, detail: "write succeeded but read-back failed" };
    return { ok: true, detail: await connector.publicUrl("") };
  } catch (err) {
    const status = (err as { status?: number }).status;
    return { ok: false, detail: `${(err as Error).message}${status ? ` (${status})` : ""}` };
  }
}

// Does the location already hold a project? (agentdoc.config.json, or a
// Docusaurus config to convert.)
export async function existingProject(plan: ResolvedPlan): Promise<{ agentdoc: boolean; docusaurus: boolean }> {
  try {
    const connector = buildConnector(plan.dataTarget);
    const root = plan.runtime.backend === "docs-fs" && plan.runtime.root ? `${plan.runtime.root}/` : "";
    const has = async (p: string) => !!(await connector.getBytes?.(`${root}${p}`).catch(() => null));
    const agentdoc = await has("agentdoc.config.json");
    const docusaurus = !agentdoc && ((await has("docusaurus.config.ts")) || (await has("docusaurus.config.js")));
    return { agentdoc, docusaurus };
  } catch {
    return { agentdoc: false, docusaurus: false };
  }
}

// Side-effect free (except the probe file of file storages).
export async function checkPlan(plan: ResolvedPlan): Promise<CheckReport> {
  const access = await probeTarget(plan.dataTarget, { requireSiteUrl: false });
  const existing = access.ok ? await existingProject(plan) : { agentdoc: false, docusaurus: false };
  const data = {
    ...access,
    detail: access.ok
      ? `${access.detail} — ${existing.agentdoc ? "existing AgentDoc project: it is kept as is" : existing.docusaurus ? "existing Docusaurus project: it will be converted in place (agentdoc.config.json added, content kept)" : `new project (${plan.template})`}`
      : access.detail,
    existing: existing.agentdoc || existing.docusaurus,
  };
  const hosting = plan.hostingTarget ? await probeTarget(plan.hostingTarget, { requireSiteUrl: plan.hostingTarget.connectorId !== "local-folder" }) : null;
  return { data, hosting };
}

export interface InstallOutcome {
  project: "kept" | "seeded" | "imported" | "converted";
  docs: number;
  adminVersion: string | null;
  files: number;
  notices: { level: string; message: string }[];
  importWarnings: string[];
}

export async function runInstall(plan: ResolvedPlan, onStep: (label: string) => void): Promise<InstallOutcome> {
  const toasts = collectToasts();
  try {
    onStep("Opening the project");
    const existing = await existingProject(plan);
    const { publicSettings, secrets } = (await import("../../src/lib/runtimeConfig")).splitSecretSettings(plan.dataTarget.settings);
    void publicSettings;
    const store = await openStore(plan.runtime, { secrets, dataPath: plan.dataPath });
    let project: InstallOutcome["project"] = "kept";
    let docs = 0;
    const importWarnings: string[] = [];
    try {
      await store.ready();
      const { createOpsContext } = await import("../../src/ops/context");
      const { createPluginRegistry } = await import("../../src/core/pluginRegistry");
      const system = createOpsContext(store, null, { plugins: createPluginRegistry() });
      const empty = !existing.agentdoc && !existing.docusaurus && store.list("docs").length === 0;
      if (existing.docusaurus && !existing.agentdoc) {
        // The repo already is a Docusaurus site: the store read it; writing
        // the site config makes it an AgentDoc project (content untouched).
        onStep("Converting the existing Docusaurus project");
        const { getSiteConfig, updateSiteConfig } = await import("../../src/ops/site");
        await updateSiteConfig(system, { title: getSiteConfig(system).title || plan.name });
        project = "converted";
      } else if (empty && plan.template === "import" && plan.importFrom) {
        onStep(`Importing the Docusaurus site from ${plan.importFrom}`);
        const { readProjectFiles } = await import("./projectFiles");
        const { evaluateDocusaurus } = await import("./evalConfig");
        const { importDocusaurus } = await import("../../src/ops/importExport");
        const { files } = readProjectFiles(plan.importFrom);
        // Executes the site's docusaurus.config / sidebars unless the plan says not to (untrusted repository).
        const { evaluated, warnings } = plan.evalConfig ? await evaluateDocusaurus(files) : { evaluated: {}, warnings: [] as string[] };
        const report = await importDocusaurus(system, files, { evaluated });
        importWarnings.push(...warnings, ...report.warnings);
        project = "imported";
      } else if (empty) {
        onStep(`Creating the ${plan.template} project`);
        const { seedProject } = await import("../../src/ops/seed");
        const seeded = await seedProject(system, { template: plan.template === "empty" ? "empty" : "starter", title: plan.title ?? plan.name, ...(plan.url ? { url: new URL(plan.url).origin } : {}), ...(plan.locale ? { locale: plan.locale } : {}) });
        project = "seeded";
        docs = seeded.docs;
      }
      // The site URL decides url + baseUrl (project pages live under a path).
      if (project !== "kept" && plan.siteUrl) {
        const u = new URL(plan.siteUrl);
        const { updateSiteConfig } = await import("../../src/ops/site");
        await updateSiteConfig(system, { url: u.origin, baseUrl: `${u.pathname.replace(/\/+$/, "")}/` });
      }
      docs = docs || store.list("docs").length;
    } finally {
      const { flushImplicitBatch } = await import("../../src/shared/storage/batch");
      await flushImplicitBatch();
      store.close?.();
    }
    let adminVersion: string | null = null;
    let files = 0;
    if (plan.deployAdmin && plan.hostingTarget && plan.hosting) {
      const { ops, version } = adminOps(plan.hosting.folder, plan.runtime);
      onStep(`Uploading the admin (${ops.length} files) to ${plan.hosting.type}/${plan.hosting.folder}`);
      await applyOps(buildConnector(plan.hostingTarget), ops);
      adminVersion = version;
      files = ops.length;
    }
    return { project, docs, adminVersion, files, notices: toasts.notices, importWarnings };
  } finally {
    toasts.stop();
  }
}
