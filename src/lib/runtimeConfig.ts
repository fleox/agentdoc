// Runtime configuration resolver (copied from AgentCRM, itself a mirror of
// cms-ia src/lib/runtimeConfig.ts). Picks the data backend + its PUBLIC
// settings from, in order:
//
//   1. window.__AGENTDOC_CONFIG__ — set synchronously by <admin>/config.js
//      before the bundle loads (written by the setup wizard or the CLI
//      next to the admin on its hosting);
//   2. localStorage `agentdoc.runtimeConfig` — admins running locally (or
//      on a host where config.js can't be written).
//
// config.js wins when both exist. It NEVER contains a secret: tokens,
// access keys and passphrases stay in each browser (localStorage keys
// `agentdoc.secrets:<…>`, see the helpers at the bottom) or in the CLI
// credentials file.
//
// Two independent places are described:
//   - the DATA backend (`backend`): where the Docusaurus project lives;
//   - the HOSTING target (`hosting`, optional): where the built static
//     site is published. It may be the same repo / bucket as the data.

declare global {
  interface Window {
    __AGENTDOC_CONFIG__?: RuntimeConfig | null;
  }
}

export type RuntimeBackendKind = "docs-fs" | "local" | "journal";

// Where the built site is published (src/publish/): a storage connector
// ("git-pages" | "s3" | "local-folder" | "browser-mirror" | …) and its
// PUBLIC settings. Its secrets live in getHostingSecrets().
export interface HostingConfig {
  connectorId: string;
  settings: Record<string, unknown>;
}

interface RuntimeConfigBase {
  name?: string;
  hosting?: HostingConfig;
}

// The Docusaurus project (docs/, sidebars.js, docusaurus.config…) lives as
// plain files on a storage connector (src/data/docsFs/): a git repo, a
// local folder, a bucket. The files stay the source of truth.
export interface DocsFsRuntimeConfig extends RuntimeConfigBase {
  backend: "docs-fs";
  // "git-pages" | "local-folder" | "s3" | "browser-mirror" | "memory"
  connector: string;
  // Public connector settings (owner, repo, branch, bucket, handleKey…).
  settings: Record<string, unknown>;
  // Project folder inside the repo / bucket ("" = root).
  root?: string;
}

// Single-user project in this browser (IndexedDB). No login.
export interface LocalRuntimeConfig extends RuntimeConfigBase {
  backend: "local";
}

// Encrypted snapshot + append-only journal on any storage connector
// (src/data/journal/) — private docs. Only the connector's public
// settings live here (bucket, endpoint, repo…); its secrets are per browser.
export interface JournalRuntimeConfig extends RuntimeConfigBase {
  backend: "journal";
  journal: {
    // "s3" | "git-pages" | "local-folder" | "browser-mirror"
    connectorId: string;
    settings: Record<string, unknown>;
    // Folder of the dataset on that connector, e.g. "agentdoc".
    root: string;
    // Files encrypted with a passphrase each browser enters once.
    encrypted: boolean;
  };
}

export type RuntimeConfig = DocsFsRuntimeConfig | LocalRuntimeConfig | JournalRuntimeConfig;

function nonEmpty(s: unknown): s is string {
  return typeof s === "string" && s.trim().length > 0;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function trimSlashes(s: unknown): string {
  return typeof s === "string" ? s.trim().replace(/^\/+|\/+$/g, "") : "";
}

export function parseHostingConfig(raw: unknown): HostingConfig | null {
  if (!isObject(raw) || !nonEmpty(raw.connectorId)) return null;
  return { connectorId: raw.connectorId, settings: isObject(raw.settings) ? raw.settings : {} };
}

// Validates an untrusted value (config.js, localStorage, CLI site file)
// and returns a normalised config, or null.
export function parseRuntimeConfig(raw: unknown): RuntimeConfig | null {
  if (!isObject(raw)) return null;
  const name = nonEmpty(raw.name) ? raw.name : undefined;
  const hosting = parseHostingConfig(raw.hosting);
  const withBase = <T extends object>(c: T): T => ({ ...c, ...(name ? { name } : {}), ...(hosting ? { hosting } : {}) });
  switch (raw.backend) {
    case "docs-fs": {
      if (!nonEmpty(raw.connector)) return null;
      const root = trimSlashes(raw.root);
      return withBase({
        backend: "docs-fs" as const,
        connector: raw.connector,
        settings: isObject(raw.settings) ? raw.settings : {},
        ...(root ? { root } : {}),
      });
    }
    case "local":
      return withBase({ backend: "local" as const });
    case "journal": {
      const j = raw.journal;
      if (!isObject(j) || !nonEmpty(j.connectorId) || !isObject(j.settings)) return null;
      return withBase({
        backend: "journal" as const,
        journal: {
          connectorId: j.connectorId,
          settings: j.settings,
          root: trimSlashes(j.root),
          encrypted: j.encrypted !== false,
        },
      });
    }
    default:
      return null;
  }
}

export const LOCAL_RUNTIME_CONFIG_KEY = "agentdoc.runtimeConfig";

function storage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function readFromLocalStorage(): unknown {
  try {
    const raw = storage()?.getItem(LOCAL_RUNTIME_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let cached: RuntimeConfig | null | undefined;
// Set by the CLI / tests: bypasses window + localStorage entirely.
let override: RuntimeConfig | null | undefined;

export function getRuntimeConfig(): RuntimeConfig | null {
  if (override !== undefined) return override;
  if (cached !== undefined) return cached;
  const fromScript = typeof window !== "undefined" ? window.__AGENTDOC_CONFIG__ : undefined;
  cached = parseRuntimeConfig(fromScript) ?? parseRuntimeConfig(readFromLocalStorage());
  return cached;
}

// The CLI (one process per site) and tests set the config explicitly.
// Pass undefined to go back to window / localStorage resolution.
export function setRuntimeConfigOverride(config: RuntimeConfig | null | undefined): void {
  override = config;
}

export function resetRuntimeConfigCache(): void {
  cached = undefined;
}

export function saveLocalRuntimeConfig(config: RuntimeConfig | null): void {
  try {
    const s = storage();
    if (config) s?.setItem(LOCAL_RUNTIME_CONFIG_KEY, JSON.stringify(stripSecrets(config)));
    else s?.removeItem(LOCAL_RUNTIME_CONFIG_KEY);
  } catch {
    // Storage blocked — the caller falls back to config.js.
  }
  cached = undefined;
}

export function getBackendKind(): RuntimeBackendKind | null {
  return getRuntimeConfig()?.backend ?? null;
}

// Connector id + public settings of the store a config points at (the
// docs-fs project or the journal), null for the local backend.
export function dataConnectorOf(config: RuntimeConfig): { connectorId: string; settings: Record<string, unknown> } | null {
  switch (config.backend) {
    case "docs-fs":
      return { connectorId: config.connector, settings: config.settings };
    case "journal":
      return { connectorId: config.journal.connectorId, settings: config.journal.settings };
    case "local":
      return null;
  }
}

// ─── Secrets ─────────────────────────────────────────────────────────────

// Setting keys that are secret wherever they appear in connector settings.
export const SECRET_SETTING_KEYS: ReadonlySet<string> = new Set([
  "token",
  "secretAccessKey",
  "accessKeyId",
  "password",
  "passphrase",
  "apiToken",
  "clientSecret",
  "refreshToken",
]);

export function splitSecretSettings(settings: Record<string, unknown>): {
  publicSettings: Record<string, unknown>;
  secrets: Record<string, unknown>;
} {
  const publicSettings: Record<string, unknown> = {};
  const secrets: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(settings)) {
    if (SECRET_SETTING_KEYS.has(k)) {
      if (v !== "" && v != null) secrets[k] = v;
    } else {
      publicSettings[k] = v;
    }
  }
  return { publicSettings, secrets };
}

function publicOnly(settings: Record<string, unknown>): Record<string, unknown> {
  return splitSecretSettings(settings).publicSettings;
}

// Defensive: a config about to be serialised never carries secrets, even
// if a caller passed connector settings straight from a form.
function stripSecrets(config: RuntimeConfig): RuntimeConfig {
  const hosting = config.hosting ? { hosting: { ...config.hosting, settings: publicOnly(config.hosting.settings) } } : {};
  switch (config.backend) {
    case "docs-fs":
      return { ...config, settings: publicOnly(config.settings), ...hosting };
    case "journal":
      return { ...config, journal: { ...config.journal, settings: publicOnly(config.journal.settings) }, ...hosting };
    case "local":
      return { ...config, ...hosting };
  }
}

// Serialises a runtime config into the JS source of <admin>/config.js.
// Never contains a secret.
export function buildConfigJsSource(config: RuntimeConfig): string {
  const banner =
    "// Generated by AgentDoc setup. Do not edit by hand — re-run the setup\n" +
    "// (or `agentdoc install`) to update. Contains no secrets.\n";
  const clean = stripSecrets(parseRuntimeConfig(config) ?? config);
  return `${banner}window.__AGENTDOC_CONFIG__ = ${JSON.stringify(clean, null, 2)};\n`;
}

export const SECRET_PREFIX = "agentdoc.secrets:";

function connectorLocation(connectorId: string, s: Record<string, unknown>): string {
  const where = [s.endpoint, s.bucket, s.prefix, s.owner, s.repo, s.project, s.branch, s.dir, s.handleKey]
    .filter((v) => typeof v === "string" && v)
    .join("/");
  return `${connectorId}:${where}`;
}

// Stable id of the dataset a config points at — secrets are scoped to it
// so one browser can hold credentials for several docs sites.
export function datasetId(config: RuntimeConfig): string {
  switch (config.backend) {
    case "local":
      return "local";
    case "docs-fs":
      return `docs-fs:${connectorLocation(config.connector, config.settings)}:${config.root ?? ""}`;
    case "journal":
      return `journal:${connectorLocation(config.journal.connectorId, config.journal.settings)}:${config.journal.root}`;
  }
}

export function gitRepoId(git: { provider?: unknown; owner?: unknown; repo?: unknown; project?: unknown }): string {
  if (git.provider === "github") return `github:${String(git.owner ?? "")}/${String(git.repo ?? "")}`;
  if (git.provider === "gitlab") return `gitlab:${String(git.project ?? "")}`;
  return "local";
}

export function getSecret(key: string): string | null {
  try {
    return storage()?.getItem(SECRET_PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

export function setSecret(key: string, value: string | null): void {
  try {
    const s = storage();
    if (value) s?.setItem(SECRET_PREFIX + key, value);
    else s?.removeItem(SECRET_PREFIX + key);
  } catch {
    // Storage blocked — the secret won't survive a reload.
  }
}

export function getSecretJson<T extends object>(key: string): T | null {
  const raw = getSecret(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setSecretJson(key: string, value: object | null): void {
  setSecret(key, value && Object.keys(value).length ? JSON.stringify(value) : null);
}

// Secret connector settings of the data store (token, keys).
export function getConnectorSecrets(config: RuntimeConfig): Record<string, unknown> {
  return getSecretJson<Record<string, unknown>>(`connector:${datasetId(config)}`) ?? {};
}

export function setConnectorSecrets(config: RuntimeConfig, secrets: Record<string, unknown> | null): void {
  setSecretJson(`connector:${datasetId(config)}`, secrets);
}

// Passphrase of an encrypted (journal) dataset.
export function getPassphrase(config: RuntimeConfig): string | null {
  return getSecret(`passphrase:${datasetId(config)}`);
}

export function setPassphrase(config: RuntimeConfig, passphrase: string | null): void {
  setSecret(`passphrase:${datasetId(config)}`, passphrase);
}

// Secret settings of the hosting target (`config.hosting` holds the
// public part) — used to publish the built site and the admin.
export function getHostingSecrets(config: RuntimeConfig): Record<string, unknown> {
  return getSecretJson<Record<string, unknown>>(`hosting:${datasetId(config)}`) ?? {};
}

export function setHostingSecrets(config: RuntimeConfig, secrets: Record<string, unknown> | null): void {
  setSecretJson(`hosting:${datasetId(config)}`, secrets);
}

// Per-user git token of a repository, shared by every git-pages connector
// pointing at it (docs-fs project, journal, hosting) so each user writes
// with their own identity and nothing secret is shared.
export function getGitToken(git: { provider?: unknown; owner?: unknown; repo?: unknown; project?: unknown }): string | null {
  return getSecret(`gitToken:${gitRepoId(git)}`);
}

export function setGitToken(git: { provider?: unknown; owner?: unknown; repo?: unknown; project?: unknown }, token: string | null): void {
  setSecret(`gitToken:${gitRepoId(git)}`, token?.trim() || null);
}

// Removes every secret this browser holds for a dataset ("sign out").
export function forgetSecrets(config: RuntimeConfig): void {
  setConnectorSecrets(config, null);
  setHostingSecrets(config, null);
  setPassphrase(config, null);
  const data = dataConnectorOf(config);
  if (data?.connectorId === "git-pages") setGitToken(data.settings, null);
}
