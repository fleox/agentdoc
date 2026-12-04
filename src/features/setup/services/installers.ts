// Setup logic without UI (mirror of AgentCRM / cms-ia installers): test
// the content location, build the runtime config, store this browser's
// secrets, open the store, then seed a starter project — or import the
// Docusaurus project already in that location — and optionally deploy
// the admin to /admin/ on the hosting target.

import { createDataStore, setDataStore, type DataStore } from "../../../data";
import {
  saveLocalRuntimeConfig,
  setConnectorSecrets,
  setGitToken,
  setHostingSecrets,
  splitSecretSettings,
  type HostingConfig,
  type RuntimeConfig,
} from "../../../lib/runtimeConfig";
import { createOpsContext } from "../../../ops/context";
import { seedNewProject } from "../../../app/seed";
import { importDocusaurus } from "../../../ops/importExport";
import { instantiateStorageConnector } from "../../../shared/storage/registry";
import { testStorageConnection } from "../../../shared/storage/testConnection";
import { DOCUSAURUS_CONFIG_FILES, listConnectorFiles, readConnectorProject } from "../../../app/projectFiles";
import { isEmptyProject } from "../../../app/App";
import { buildAdminZip, DEFAULT_ADMIN_FOLDER, deployAdmin } from "./adminDeploy";
import { CONTENT_FIELDS, CONTENT_PRESETS, HOSTING_FIELDS, hostingOption, missingRequired, type ContentLocationId, type HostingOptionId } from "./locations";

export type SetupErrorKind = "missingFields" | "connection" | "badToken" | "notFound" | "readOnly" | "folderRequired" | "noManifest" | "generic";

export class SetupError extends Error {
  constructor(
    public readonly kind: SetupErrorKind,
    public readonly detail?: string,
  ) {
    super(detail ?? kind);
    this.name = "SetupError";
  }
}

export interface ContentInput {
  locationId: ContentLocationId;
  // Connector settings incl. secrets (token), split before saving; `root`
  // is the project folder inside the repo.
  settings: Record<string, unknown>;
}

export interface HostingInput {
  optionId: HostingOptionId;
  settings: Record<string, unknown>;
  deployAdmin: boolean;
  folder: string;
}

export interface ProjectInput {
  title: string;
  /** "import": leave the project empty — the admin then offers the Docusaurus import (folder / ZIP). */
  template: "starter" | "empty" | "import";
  locale: string;
}

export interface InstallInput {
  content: ContentInput;
  hosting: HostingInput;
  project: ProjectInput;
}

export interface InstallResult {
  runtime: RuntimeConfig;
  mode: "seeded" | "imported" | "joined" | "empty";
  adminUrl?: string | null;
  adminZip?: Blob;
  // The project is installed; only publishing the admin failed (e.g. under
  // `npm run dev`, which has no admin-files.json).
  adminError?: string;
}

export interface Progress {
  step(id: string, detail?: string): void;
  done(id: string): void;
}

const noop: Progress = { step: () => undefined, done: () => undefined };

// ─── Runtime config ──────────────────────────────────────────────────────

export function contentConnector(content: ContentInput): { connectorId: string; settings: Record<string, unknown>; root: string } | null {
  if (content.locationId === "browser") return null;
  const { root, ...rest } = { ...CONTENT_PRESETS[content.locationId], ...content.settings };
  const connectorId = content.locationId === "local-folder" ? "local-folder" : "git-pages";
  return { connectorId, settings: rest, root: typeof root === "string" ? root.replace(/^\/+|\/+$/g, "") : "" };
}

export function hostingConfigOf(hosting: HostingInput): { publicPart: HostingConfig; secrets: Record<string, unknown> } | null {
  const option = hostingOption(hosting.optionId);
  if (!option.connectorId) return null;
  const { publicSettings, secrets } = splitSecretSettings({ ...option.preset, ...hosting.settings });
  return { publicPart: { connectorId: option.connectorId, settings: publicSettings }, secrets };
}

export function buildRuntimeConfig(input: InstallInput): { config: RuntimeConfig; secrets: Record<string, unknown> } {
  const hosting = hostingConfigOf(input.hosting);
  const name = input.project.title.trim() || undefined;
  const base = { ...(name ? { name } : {}), ...(hosting ? { hosting: hosting.publicPart } : {}) };
  const conn = contentConnector(input.content);
  if (!conn) return { config: { backend: "local", ...base }, secrets: {} };
  const { publicSettings, secrets } = splitSecretSettings(conn.settings);
  return {
    config: { backend: "docs-fs", connector: conn.connectorId, settings: publicSettings, ...(conn.root ? { root: conn.root } : {}), ...base },
    secrets,
  };
}

// ─── Checks ──────────────────────────────────────────────────────────────

export function validateInput(input: InstallInput): void {
  const missing = [
    ...missingRequired(CONTENT_FIELDS[input.content.locationId], input.content.settings),
    ...(input.hosting.optionId === "none" ? [] : missingRequired(HOSTING_FIELDS[input.hosting.optionId], input.hosting.settings)),
  ];
  if (missing.length) throw new SetupError("missingFields", missing.join(", "));
}

export async function testContent(content: ContentInput): Promise<string> {
  const conn = contentConnector(content);
  if (!conn) return "browser";
  if (conn.connectorId === "git-pages") {
    const res = await testStorageConnection("git-pages", conn.settings, { ignore: ["siteUrl"] });
    if (!res.ok) throw new SetupError(/read-only/.test(res.detail) ? "readOnly" : /\((401|403)\)|authentication failed/i.test(res.detail) ? "badToken" : /\(404\)|not found/i.test(res.detail) ? "notFound" : "connection", res.detail);
    return res.detail;
  }
  // Local folder: the handle must have been picked (saved in IndexedDB).
  try {
    const connector = instantiateStorageConnector(conn.connectorId, conn.settings);
    await listConnectorFiles(connector, conn.root);
    return "folder";
  } catch (err) {
    throw new SetupError("folderRequired", (err as Error).message);
  }
}

// Does the location already hold a Docusaurus project?
export async function detectDocusaurus(content: ContentInput): Promise<boolean> {
  const conn = contentConnector(content);
  if (!conn) return false;
  const connector = instantiateStorageConnector(conn.connectorId, conn.settings);
  const prefix = conn.root ? `${conn.root}/` : "";
  const files = await listConnectorFiles(connector, conn.root).catch(() => [] as string[]);
  return files.some((f) => DOCUSAURUS_CONFIG_FILES.includes(f.slice(prefix.length)));
}

// ─── Install ─────────────────────────────────────────────────────────────

export async function install(input: InstallInput, progress: Progress = noop): Promise<InstallResult> {
  validateInput(input);
  progress.step("connect");
  await testContent(input.content);
  progress.done("connect");

  const { config, secrets } = buildRuntimeConfig(input);
  const conn = contentConnector(input.content);
  if (conn?.connectorId === "git-pages" && typeof secrets.token === "string") setGitToken(conn.settings, secrets.token);
  setConnectorSecrets(config, secrets);
  const hosting = hostingConfigOf(input.hosting);
  if (hosting) setHostingSecrets(config, hosting.secrets);

  progress.step("open");
  const store: DataStore = await createDataStore(config, { secrets, passphrase: null });
  await store.ready();
  progress.done("open");

  const ctx = createOpsContext(store, null);
  let mode: InstallResult["mode"] = "joined";
  const hasSite = !!store.get("config", "site");
  if (!hasSite && conn && (await detectDocusaurus(input.content))) {
    progress.step("import");
    const connector = instantiateStorageConnector(conn.connectorId, conn.settings);
    const files = await readConnectorProject(connector, conn.root, (done, total) => progress.step("import", `${done}/${total}`));
    await importDocusaurus(ctx, files, { overwrite: true });
    mode = "imported";
    progress.done("import");
  } else if (isEmptyProject(store) && input.project.template !== "import") {
    progress.step("seed");
    await seedNewProject(ctx, { template: input.project.template, title: input.project.title.trim() || undefined, url: typeof input.hosting.settings.siteUrl === "string" ? input.hosting.settings.siteUrl : undefined, locale: input.project.locale });
    mode = "seeded";
    progress.done("seed");
  } else if (isEmptyProject(store)) mode = "empty";

  progress.step("save");
  saveLocalRuntimeConfig(config);
  setDataStore(store, config);
  progress.done("save");

  const result: InstallResult = { runtime: config, mode };
  if (input.hosting.deployAdmin && hosting) {
    progress.step("admin");
    try {
      if (hosting.publicPart.connectorId === "browser-mirror") result.adminZip = await buildAdminZip(config);
      else {
        const res = await deployAdmin({ connectorId: hosting.publicPart.connectorId, settings: { ...hosting.publicPart.settings, ...hosting.secrets } }, input.hosting.folder || DEFAULT_ADMIN_FOLDER, config, (d, t) => progress.step("admin", `${d}/${t}`));
        result.adminUrl = res.url;
      }
    } catch (err) {
      result.adminError = (err as Error).message;
    }
    progress.done("admin");
  }
  return result;
}
