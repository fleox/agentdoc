import { isAbsolute, resolve } from "node:path";
import { splitSecretSettings, type RuntimeConfig } from "../../src/lib/runtimeConfig";
import { findHosting, findLocation, HOSTINGS, LOCATIONS } from "../catalog";
import { parseAccount, requireCredential } from "../credentials";
import { CliError } from "../output";
import type { SiteHosting } from "../sites";
import { validateAlias } from "../sites";
import type { Target } from "./hosting";

// An install plan is what the agent writes after asking the user (where
// the project lives, where the site is published). It never contains
// secrets — only account ids of stored credentials. `agentdoc options
// --json` documents every field.

export interface TargetSpec {
  type: string;
  settings?: Record<string, unknown>;
  credential?: string;
}

export interface InstallPlan {
  alias: string;
  name?: string;
  project: {
    location: TargetSpec;
    // Folder of the project inside the repo / bucket ("" = root).
    root?: string;
    // How to fill an EMPTY project: starter (default), empty, or import.
    template?: "starter" | "empty" | "import";
    // template import: a Docusaurus site folder on this computer.
    importFrom?: string;
    // template import: execute docusaurus.config / sidebars to read them
    // (default true — the user's own site). false = static parse only, no
    // code from the imported repository runs (untrusted repositories).
    evalConfig?: boolean;
    title?: string;
    url?: string;
    locale?: string;
  };
  // Where the built site is published (and the admin, under adminFolder);
  // false = not published yet (`agentdoc build` / `publish --out`).
  hosting?: (TargetSpec & { adminFolder?: string }) | false;
  // Upload the browser admin to <hosting>/<adminFolder>/ (default true when hosted).
  admin?: boolean;
  // Email of the user the CLI acts as (optional; single-user projects need none).
  user?: string;
}

export interface ResolvedPlan {
  alias: string;
  name: string;
  runtime: RuntimeConfig;
  dataTarget: Target;
  dataType: string;
  dataPath?: string;
  hostingTarget: Target | null;
  hosting: SiteHosting | null;
  siteUrl: string | null;
  adminUrl: string | null;
  deployAdmin: boolean;
  credentials: { data?: string; hosting?: string };
  template: "starter" | "empty" | "import";
  importFrom?: string;
  evalConfig: boolean;
  title?: string;
  url?: string;
  locale?: string;
  user?: string;
  warnings: string[];
}

const SECRET_KEYS = ["token", "apiKey", "accessKeyId", "secretAccessKey", "passphrase", "password"];

function fail(message: string, hint?: string): never {
  throw new CliError("invalid-plan", message, hint ?? "Run `agentdoc options --json` for the expected fields.", 2);
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function cleanFolder(folder: string): string {
  return folder.trim().replace(/^\/+|\/+$/g, "");
}

function copySettings(spec: TargetSpec, field: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(spec.settings ?? {})) {
    if (v === undefined || v === null) continue;
    if (SECRET_KEYS.includes(k)) fail(`${field}.settings.${k} must not be in the plan — store it with \`agentdoc credentials set\` and reference the account in ${field}.credential.`);
    out[k] = typeof v === "string" ? v.trim() : v;
  }
  return out;
}

function credentialValues(account: string, allowed: string[], field: string): Record<string, string> {
  const { type } = parseAccount(account);
  if (!allowed.includes(type)) fail(`${field}.credential must be a ${allowed.join(" / ")} account, got ${type}.`);
  return requireCredential(account).values;
}

// Where the project files live.
export function resolveLocation(spec: TargetSpec, field = "project.location"): { target: Target; account?: string; type: string; path?: string } {
  const type = str(spec?.type);
  const loc = findLocation(type);
  if (!loc) fail(`Unknown ${field}.type "${type}" (one of ${LOCATIONS.map((l) => l.id).join(", ")}).`);
  const s = copySettings(spec, field);
  if (type === "local-folder") {
    const path = str(s.path);
    if (!path || !isAbsolute(path)) fail(`${field}.settings.path must be an absolute folder path.`);
    return { target: { connectorId: "local-folder", settings: { handleKey: "project-folder", path: resolve(path) } }, type, path: resolve(path) };
  }
  const account = str(spec.credential);
  if (!account) fail(`${field}.credential is required (${loc.credentialTypes.join(" / ")} account).`);
  const secrets = credentialValues(account, loc.credentialTypes, field);
  if (type === "s3") {
    if (!str(s.bucket)) fail(`${field}.settings.bucket is required.`);
    if (!str(s.region) && !str(s.endpoint)) fail(`${field}.settings.region is required.`);
    return { target: { connectorId: "s3", settings: { region: str(s.region) || "us-east-1", ...s, siteUrl: "", ...secrets } }, account, type };
  }
  if (type === "github" && (!str(s.owner) || !str(s.repo))) fail(`${field}.settings.owner and .repo are required.`);
  if (type === "gitlab" && !str(s.project)) fail(`${field}.settings.project is required.`);
  return { target: { connectorId: "git-pages", settings: { ...s, provider: type, branch: str(s.branch) || "main", host: "other", siteUrl: "", ...secrets } }, account, type };
}

// Where the built site (+ the admin) is published.
export function resolveHosting(
  spec: TargetSpec & { adminFolder?: string },
  reuse?: string,
): { target: Target; hosting: SiteHosting; siteUrl: string | null; account?: string } {
  const type = str(spec?.type);
  const h = findHosting(type);
  if (!h) fail(`Unknown hosting.type "${type}" (one of ${HOSTINGS.map((x) => x.id).join(", ")}).`);
  const s = copySettings(spec, "hosting");
  const folder = cleanFolder(str(spec.adminFolder) || "admin");
  if (!/^[\w.-]+(\/[\w.-]+)*$/.test(folder)) fail("hosting.adminFolder must be a relative folder name, e.g. admin.");
  let settings: Record<string, unknown>;
  let account = str(spec.credential);
  if (type === "local-folder") {
    const path = str(s.path);
    if (!path || !isAbsolute(path)) fail("hosting.settings.path must be an absolute folder path.");
    settings = { path: resolve(path), siteUrl: str(s.siteUrl) };
    account = "";
  } else {
    if (type === "s3") {
      if (!str(s.bucket)) fail("hosting.settings.bucket is required.");
      settings = { region: str(s.region) || "us-east-1", ...s };
    } else {
      const provider = type === "github-pages" ? "github" : type === "gitlab-pages" ? "gitlab" : str(s.provider) || "github";
      if (provider === "github" && (!str(s.owner) || !str(s.repo))) fail("hosting.settings.owner and .repo are required.");
      if (provider === "gitlab" && !str(s.project)) fail("hosting.settings.project is required.");
      const siteUrl = str(s.siteUrl) || (type === "github-pages" ? `https://${str(s.owner).toLowerCase()}.github.io/${str(s.repo)}` : "");
      settings = {
        ...s,
        provider,
        branch: str(s.branch) || "main",
        dir: cleanFolder(str(s.dir) || (type === "gitlab-pages" ? "public" : "")),
        host: type === "cloudflare-pages" ? "cloudflare-pages" : type,
        siteUrl,
      };
      // Same git provider as the project → its token publishes too.
      if (!account && reuse && parseAccount(reuse).type === provider) account = reuse;
    }
    if (!account) fail(`hosting.credential is required (${h.credentialTypes.join(" / ")} account).`);
  }
  const siteUrl = str(settings.siteUrl).replace(/\/+$/, "");
  if (type !== "local-folder" && !/^https?:\/\/[^/]+/.test(siteUrl)) fail("hosting.settings.siteUrl must be an http(s) URL.");
  if (siteUrl) settings.siteUrl = siteUrl;
  const secrets = account ? credentialValues(account, h.credentialTypes, "hosting") : {};
  return {
    target: { connectorId: h.connectorId, settings: { ...settings, ...secrets } },
    hosting: { type, connectorId: h.connectorId, settings: splitSecretSettings(settings).publicSettings, folder },
    siteUrl: siteUrl || null,
    account: account || undefined,
  };
}

function sameGitRepo(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return a.provider === b.provider && str(a.owner) === str(b.owner) && str(a.repo) === str(b.repo) && str(a.project) === str(b.project) && (str(a.branch) || "main") === (str(b.branch) || "main");
}

export function resolvePlan(plan: InstallPlan): ResolvedPlan {
  if (!plan || typeof plan !== "object") fail("The plan must be a JSON object.");
  const alias = validateAlias(str(plan.alias));
  const name = str(plan.name) || str(plan.project?.title) || alias;
  if (!plan.project || typeof plan.project !== "object") fail("project is required: { location: { type, settings, credential }, template? }.");
  const credentials: ResolvedPlan["credentials"] = {};
  const warnings: string[] = [];
  const loc = resolveLocation(plan.project.location);
  if (loc.account) credentials.data = loc.account;
  const root = cleanFolder(str(plan.project.root));
  const template = (str(plan.project.template) || "starter") as ResolvedPlan["template"];
  if (!["starter", "empty", "import"].includes(template)) fail('project.template must be "starter", "empty" or "import".');
  const importFrom = str(plan.project.importFrom);
  if (template === "import" && (!importFrom || !isAbsolute(importFrom))) fail("project.importFrom (absolute folder of the Docusaurus site) is required with template import.");
  if (plan.project.evalConfig !== undefined && typeof plan.project.evalConfig !== "boolean") fail("project.evalConfig must be true or false.");

  let hostingTarget: Target | null = null;
  let hosting: SiteHosting | null = null;
  let siteUrl: string | null = null;
  if (plan.hosting) {
    const h = resolveHosting(plan.hosting, credentials.data);
    hostingTarget = h.target;
    hosting = h.hosting;
    siteUrl = h.siteUrl;
    if (h.account) credentials.hosting = h.account;
    if (siteUrl && !siteUrl.startsWith("https://") && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(siteUrl)) {
      warnings.push(`${siteUrl} is plain HTTP: browsers only allow the admin's request signing on HTTPS pages. Put HTTPS (a CDN) in front.`);
    }
    // The built site must not land on top of the project sources.
    const d = loc.target.settings;
    const t = hostingTarget.settings;
    if (loc.target.connectorId === "git-pages" && hostingTarget.connectorId === "git-pages" && sameGitRepo(d, t)) {
      const dir = cleanFolder(str(t.dir));
      if (!dir || dir === root || (root && dir.startsWith(`${root}/`)) || (!root && ["docs", "blog", "src", "static", "i18n"].includes(dir.split("/")[0]))) {
        fail(`hosting publishes into the project's own branch and folder (${dir || "/"}): the built files would mix with the sources.`, 'Publish to another branch (hosting.settings.branch "gh-pages") or a dedicated folder (hosting.settings.dir "site"), and enable Pages on it.');
      }
    }
    if (loc.target.connectorId === "local-folder" && hostingTarget.connectorId === "local-folder" && resolve(str(t.path)) === resolve(str(d.path))) {
      fail("hosting.settings.path is the project folder itself.", "Publish to another folder (e.g. <project>/../site).");
    }
  }
  const deployAdmin = !!hosting && plan.admin !== false;
  const adminUrl = deployAdmin && siteUrl ? `${siteUrl}/${hosting!.folder}/` : null;
  const dataPublic = splitSecretSettings(loc.target.settings).publicSettings;
  delete dataPublic.siteUrl;
  const runtime: RuntimeConfig = {
    backend: "docs-fs",
    name,
    connector: loc.target.connectorId,
    settings: dataPublic,
    ...(root ? { root } : {}),
    ...(hosting ? { hosting: { connectorId: hosting.connectorId, settings: hosting.settings } } : {}),
  };
  return {
    alias,
    name,
    runtime,
    dataTarget: loc.target,
    dataType: loc.type,
    dataPath: loc.path,
    hostingTarget,
    hosting,
    siteUrl,
    adminUrl,
    deployAdmin,
    credentials,
    template,
    ...(importFrom ? { importFrom: resolve(importFrom) } : {}),
    evalConfig: plan.project.evalConfig !== false,
    ...(str(plan.project.title) ? { title: str(plan.project.title) } : {}),
    ...(str(plan.project.url) || siteUrl ? { url: str(plan.project.url) || siteUrl! } : {}),
    ...(str(plan.project.locale) ? { locale: str(plan.project.locale) } : {}),
    ...(str(plan.user) ? { user: str(plan.user) } : {}),
    warnings,
  };
}

export const PLAN_EXAMPLE: InstallPlan = {
  alias: "acme-docs",
  name: "Acme Docs",
  project: {
    location: { type: "github", settings: { owner: "acme", repo: "docs", branch: "main" }, credential: "github:acme" },
    template: "starter",
    title: "Acme Docs",
  },
  hosting: { type: "github-pages", settings: { owner: "acme", repo: "docs", branch: "gh-pages", siteUrl: "https://acme.github.io/docs" }, credential: "github:acme", adminFolder: "admin" },
  admin: true,
};
