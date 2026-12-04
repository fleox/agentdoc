import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { DocUser } from "../../src/core/types";
import type { DataStore } from "../../src/data/types";
import type { RuntimeConfig } from "../../src/lib/runtimeConfig";
import type { OpsContext } from "../../src/ops/context";
import type { PublishTarget } from "../../src/ops/contract";
import { installBrowserEnv } from "../browserEnv";
import { requireCredential } from "../credentials";
import { CliError, printResult, type Io } from "../output";
import { findProjectSite, lockSite, resolveSite, type SiteRecord } from "../sites";
import type { Target } from "./hosting";

// A headless docs project for one command (mirror of AgentCRM
// agent/ops/session.ts): the project's DataStore opened with the CLI's
// credentials, an OpsContext acting as the site's user, closed at the end.
// Writes take the site lock.
//
// Where the project is:
//   1. --site <alias>            a registered site (~/.agentdoc/sites.json)
//   2. --dir <path>              a local project folder (agentdoc.config.json)
//   3. $AGENTDOC_SITE / ./agentdoc.site.json  a registered site
//   4. the current folder (or a parent) holds agentdoc.config.json → that folder
//   5. the only registered site, else the default (`site use`)
// A local folder is opened as docs-fs over the Node folder connector: the
// zero-config path (`agentdoc init docs && cd docs && agentdoc docs list`).

export const PROJECT_CONFIG_FILE = "agentdoc.config.json";

export interface DocSession {
  // The registered site, or null for a local project folder.
  site: SiteRecord | null;
  // The local project folder (local projects and local-folder sites).
  dir: string | null;
  // Alias or folder, for messages.
  label: string;
  runtime: RuntimeConfig;
  store: DataStore;
  // Acting as the site's user (roles enforced); null user = system.
  ctx: OpsContext;
  user: DocUser | null;
  warnings: string[];
  // Where the built site is published (connector settings WITH secrets), or null.
  hostingTarget(): Target | null;
  close(): Promise<void>;
}

export interface OpenOptions {
  // The command writes (implies lock unless lock: false).
  write?: boolean;
  // Take the site lock for the duration.
  lock?: boolean;
  // Local project folder (overrides site resolution).
  dir?: string;
  // Act as this user (email or id) instead of the site's user.
  as?: string;
  // dir may be a new / empty folder (init, import --into).
  create?: boolean;
}

// agentdoc.config.json in this folder or a parent: the project root.
export function findProjectDir(cwd = process.cwd()): string | null {
  let dir = resolve(cwd);
  for (;;) {
    if (existsSync(join(dir, PROJECT_CONFIG_FILE))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function isProjectDir(dir: string): boolean {
  return existsSync(join(resolve(dir), PROJECT_CONFIG_FILE));
}

export function localRuntime(dir: string): RuntimeConfig {
  const abs = resolve(dir);
  return { backend: "docs-fs", name: basename(abs), connector: "local-folder", settings: { path: abs } };
}

// Lock name of a local project folder (path-safe, stable).
export function dirLockName(dir: string): string {
  return `dir-${createHash("sha1").update(resolve(dir)).digest("hex").slice(0, 12)}`;
}

export type SessionSource = { kind: "site"; site: SiteRecord } | { kind: "dir"; dir: string };

// Which project a command works on (see the header).
export function resolveSource(alias: string | null | undefined, dir?: string, create = false): SessionSource {
  if (alias) return { kind: "site", site: resolveSite(alias) };
  if (dir) {
    const abs = resolve(dir);
    if (!create && !isProjectDir(abs)) {
      throw new CliError("not-a-project", `${abs} is not an AgentDoc project (no ${PROJECT_CONFIG_FILE}).`, "Create one with `agentdoc init <dir>` or import a Docusaurus site with `agentdoc import docusaurus <src> --into <dir>`.", 2);
    }
    return { kind: "dir", dir: abs };
  }
  const pinned = process.env.AGENTDOC_SITE?.trim() || findProjectSite()?.alias;
  if (pinned) return { kind: "site", site: resolveSite(pinned) };
  const local = findProjectDir();
  if (local) return { kind: "dir", dir: local };
  return { kind: "site", site: resolveSite() };
}

export function cliClientId(): string {
  return `cli${randomBytes(4).toString("hex")}`;
}

// The data location of a registered site, with the credential's secrets.
export function dataTargetOf(site: SiteRecord): Target {
  const rt = site.runtime;
  const secrets = site.credentials.data ? requireCredential(site.credentials.data).values : {};
  if (rt.backend === "docs-fs") return { connectorId: rt.connector, settings: { ...rt.settings, ...(site.dataPath ? { path: site.dataPath } : {}), ...secrets } };
  if (rt.backend === "journal") return { connectorId: rt.journal.connectorId, settings: { ...rt.journal.settings, ...(site.dataPath ? { path: site.dataPath } : {}), ...secrets } };
  throw new CliError("unsupported-backend", `${site.alias} keeps its project in one browser (local mode): the CLI can't reach it.`, "Use the admin in that browser, or move the project to a git repository / folder / bucket.");
}

// Where a registered site publishes, with secrets; null when not hosted.
export function hostingTargetOf(site: SiteRecord): Target | null {
  const hosting = site.hosting ?? (site.runtime.hosting ? { ...site.runtime.hosting, type: site.runtime.hosting.connectorId, folder: "admin" } : null);
  if (!hosting) return null;
  if (!site.credentials.hosting && hosting.connectorId !== "local-folder") {
    // Same git account as the data: its token usually publishes too.
    if (site.credentials.data && hosting.connectorId === "git-pages" && /^(github|gitlab):/.test(site.credentials.data)) {
      return { connectorId: hosting.connectorId, settings: { ...hosting.settings, ...requireCredential(site.credentials.data).values } };
    }
    throw new CliError("credential-required", `No hosting credential recorded for ${site.alias}.`, `Attach one: \`agentdoc site credentials ${site.alias} --hosting-credential <account>\`.`);
  }
  const secrets = site.credentials.hosting ? requireCredential(site.credentials.hosting).values : {};
  return { connectorId: hosting.connectorId, settings: { ...hosting.settings, ...secrets } };
}

let fsConnectorRegistered = false;

// The browser "local-folder" connector works on a File System Access
// handle; in Node the same id maps to the node:fs connector.
export async function registerNodeConnectors(): Promise<void> {
  if (fsConnectorRegistered) return;
  fsConnectorRegistered = true;
  installBrowserEnv();
  const [{ registerStorageConnector }, { createFsConnector }] = await Promise.all([import("../../src/shared/storage/registry"), import("./fsConnector")]);
  registerStorageConnector({ id: "local-folder", create: (s: Record<string, unknown>) => createFsConnector({ path: s.path }) });
}

// Opens the DataStore of a runtime config with CLI-held secrets.
export async function openStore(runtime: RuntimeConfig, opts: { secrets?: Record<string, unknown>; passphrase?: string | null; dataPath?: string } = {}): Promise<DataStore> {
  installBrowserEnv();
  await registerNodeConnectors();
  const rc = await import("../../src/lib/runtimeConfig");
  rc.setRuntimeConfigOverride(runtime);
  if (runtime.backend === "local") {
    throw new CliError("unsupported-backend", "This project lives in one browser (local mode): the CLI can't reach it.", "Use the admin in that browser, or move the project to a git repository / folder / bucket.");
  }
  if (opts.passphrase) rc.setPassphrase(runtime, opts.passphrase);
  // A local-folder project: the folder of this computer.
  const effective: RuntimeConfig =
    runtime.backend === "docs-fs" && runtime.connector === "local-folder" && opts.dataPath ? { ...runtime, settings: { ...runtime.settings, path: opts.dataPath } } : runtime.backend === "journal" && runtime.journal.connectorId === "local-folder" && opts.dataPath ? { ...runtime, journal: { ...runtime.journal, settings: { ...runtime.journal.settings, path: opts.dataPath } } } : runtime;
  const { createDataStore } = await import("../../src/data");
  return createDataStore(effective, { secrets: opts.secrets ?? {}, passphrase: opts.passphrase ?? null, clientId: cliClientId() });
}

function siteSecrets(site: SiteRecord): { secrets: Record<string, unknown>; passphrase: string | null; dataPath?: string } {
  const passphrase = site.credentials.passphrase ? requireCredential(site.credentials.passphrase).values.passphrase : null;
  const connector = site.runtime.backend === "docs-fs" ? site.runtime.connector : site.runtime.backend === "journal" ? site.runtime.journal.connectorId : null;
  if (connector && connector !== "local-folder" && !site.credentials.data) {
    throw new CliError(
      "credential-required",
      `No credential recorded to open ${site.alias}'s project (${connector}).`,
      `Store it (\`agentdoc credentials set <github|gitlab|s3>:<name>\` in the user's own terminal), then \`agentdoc site credentials ${site.alias} --data-credential <account>\`.`,
    );
  }
  if (connector === "local-folder" && !site.dataPath && !(site.runtime.backend === "docs-fs" && typeof site.runtime.settings.path === "string")) {
    throw new CliError("data-path-missing", `The project folder of ${site.alias} on this computer is unknown.`, `Re-register it with \`agentdoc site add ${site.alias} … --data-path <folder>\`, or use --dir <folder>.`);
  }
  return { secrets: site.credentials.data ? requireCredential(site.credentials.data).values : {}, passphrase, ...(site.dataPath ? { dataPath: site.dataPath } : {}) };
}

// The docs user the CLI acts as: --as, the site's recorded user, the
// store identity, else the system (all permissions — single-user projects).
async function actingUser(store: DataStore, site: SiteRecord | null, as?: string): Promise<{ user: DocUser | null; warnings: string[] }> {
  const users = store.list("users") as unknown as DocUser[];
  const find = (ref: string) => users.find((u) => u.id === ref || (u.email ?? "").toLowerCase() === ref.toLowerCase());
  if (as) {
    const u = find(as);
    if (!u) throw new CliError("user-not-found", `No user "${as}" in this project.`, "Users are listed in the admin (Settings → Users); without users the CLI acts with every permission.", 2);
    return { user: u, warnings: [] };
  }
  if (site?.user) {
    const u = find(site.user);
    if (u) return { user: u, warnings: u.disabled ? [`The site's CLI user ${u.email} is disabled.`] : [] };
  }
  if (!users.length) return { user: null, warnings: [] };
  const identity = await store.identity().catch(() => null);
  const byIdentity = identity ? find(identity.uid) ?? (identity.email ? find(identity.email) : undefined) : undefined;
  if (byIdentity) return { user: byIdentity, warnings: [] };
  const admin = users.find((u) => u.role === "admin" && !u.disabled);
  if (admin) return { user: admin, warnings: site?.user ? [`User ${site.user} not found: acting as ${admin.email}.`] : [] };
  return { user: null, warnings: [] };
}

export async function openSession(alias: string | null | undefined, opts: OpenOptions = {}): Promise<DocSession> {
  installBrowserEnv();
  const source = resolveSource(alias, opts.dir, opts.create);
  const site = source.kind === "site" ? source.site : null;
  const dir = source.kind === "dir" ? source.dir : site?.dataPath ?? null;
  const label = site ? site.alias : source.kind === "dir" ? source.dir : "?";
  const runtime = site ? site.runtime : localRuntime(source.kind === "dir" ? source.dir : ".");
  const wantsLock = opts.lock ?? opts.write ?? false;
  const unlock = wantsLock ? lockSite(site ? site.alias : dirLockName(dir!)) : null;
  let store: DataStore | null = null;
  try {
    store = await openStore(runtime, site ? siteSecrets(site) : {});
    await store.ready();
    const { createOpsContext } = await import("../../src/ops/context");
    const { createPluginRegistry } = await import("../../src/core/pluginRegistry");
    const plugins = createPluginRegistry((hook, err) => process.stderr.write(`[agentdoc] ${hook} handler failed: ${String((err as Error)?.message ?? err)}\n`));
    const { user, warnings } = await actingUser(store, site, opts.as);
    const log = (msg: string) => process.stderr.write(`${msg}\n`);
    const ctx = createOpsContext(store, user, { plugins, log });
    // Enabled extensions (themes, components, modules) are loaded in this
    // process like the admin does: their AI tools then appear in `tools
    // list|call` and the MCP server. A no-op without enabled extensions.
    const { syncStoreExtensions, extensionNotes } = await import("./extensions");
    for (const note of extensionNotes(await syncStoreExtensions(store))) log(`[agentdoc] ${note}`);
    const opened = store;
    let closed = false;
    return {
      site,
      dir,
      label,
      runtime,
      store: opened,
      ctx,
      user,
      warnings,
      hostingTarget: () => (site ? hostingTargetOf(site) : localHostingTarget(opened)),
      async close() {
        if (closed) return;
        closed = true;
        try {
          await (await import("../../src/shared/storage/batch")).flushImplicitBatch();
          opened.close?.();
        } finally {
          unlock?.();
        }
      },
    };
  } catch (err) {
    store?.close?.();
    unlock?.();
    throw err;
  }
}

// A local project may record a hosting in .agentdoc/config/hosting.json
// (public settings only). Only local-folder hostings work without a
// credential; others go through a registered site.
function localHostingTarget(store: DataStore): Target | null {
  const doc = store.get("config", "hosting") as { connectorId?: unknown; settings?: unknown } | undefined;
  if (!doc || typeof doc.connectorId !== "string") return null;
  const settings = doc.settings && typeof doc.settings === "object" ? (doc.settings as Record<string, unknown>) : {};
  if (doc.connectorId !== "local-folder") {
    throw new CliError("credential-required", `This local project publishes to ${doc.connectorId}, which needs a credential.`, "Register it as a site (`agentdoc install --plan …` or `agentdoc site add`) or publish with --out <folder>.");
  }
  return { connectorId: doc.connectorId, settings };
}

// The publish target of a session: --out folder, else the hosting.
export async function sessionPublishTarget(session: DocSession, out?: string): Promise<PublishTarget | null> {
  const { connectorPublishTarget, dirPublishTarget } = await import("./publishTarget");
  if (out) return dirPublishTarget(resolve(out));
  const target = session.hostingTarget();
  if (!target) return null;
  const { buildConnector } = await import("./hosting");
  const siteUrl = typeof target.settings.siteUrl === "string" && target.settings.siteUrl ? target.settings.siteUrl : undefined;
  return connectorPublishTarget(buildConnector(target), { id: target.connectorId, siteUrl });
}

export function sessionOptions(options: Record<string, unknown>): { alias: string | undefined; open: Pick<OpenOptions, "dir" | "as"> } {
  return {
    alias: typeof options.site === "string" && options.site ? options.site : undefined,
    open: {
      ...(typeof options.dir === "string" && options.dir ? { dir: options.dir } : {}),
      ...(typeof options.as === "string" && options.as ? { as: options.as } : {}),
    },
  };
}

// Shared plumbing of the data commands: open a session, run the work,
// print its result (data = the work's return value) and close. Warnings
// go to stderr so `data` stays the plain result. The work may return
// `undefined` when it printed itself (plans).
export async function withSession<T>(
  io: Io,
  options: Record<string, unknown>,
  open: OpenOptions,
  work: (s: DocSession) => Promise<T> | T,
  human: (r: T) => string = (r) => JSON.stringify(r, null, 2),
): Promise<number> {
  const { alias, open: fromOptions } = sessionOptions(options);
  const session = await openSession(alias, { ...fromOptions, ...open });
  try {
    const result = await work(session);
    for (const w of session.warnings) io.err(`note: ${w}`);
    if (result !== undefined) printResult(io, result, () => human(result));
    return 0;
  } finally {
    await session.close();
  }
}

