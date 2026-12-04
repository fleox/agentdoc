import { HOSTINGS, LOCATIONS, TEMPLATES } from "../catalog";
import { CREDENTIAL_TYPES } from "../credentials";
import { printResult } from "../output";
import { isBundled, PACKAGE_NAME, readVersionInfo } from "../paths";
import { changesBetween, fetchLatestVersion, localAdminFolder, readChangelog, siteAdminVersion } from "../remote";
import { compareVersions } from "../semver";
import { listSites, putSite, resolveSite, type SiteRecord } from "../sites";
import type { Command } from "./types";
import { strOpt } from "./util";


export const versionCommand: Command = {
  name: "version",
  usage: "version",
  summary: "Print the AgentDoc version (CLI, minimum skills version, data schema).",
  options: [],
  async run({ io }) {
    const info = readVersionInfo();
    printResult(io, { ...info, bundled: isBundled(), node: process.versions.node }, () => info.version);
  },
};

export interface SiteStatus {
  alias: string;
  adminUrl: string | null;
  // local-folder hosting without a public URL: where the admin is.
  adminFolder?: string;
  adminVersion: string | null;
  // current | update (admin redeploy proposed) | newer (update the tool first) | not-hosted | unreachable
  state: "current" | "update" | "newer" | "not-hosted" | "unreachable";
  error?: string;
  update?: ReturnType<typeof changesBetween>;
  blockedByDataSchema?: boolean;
}

export async function siteStatus(site: SiteRecord, version: string, dataSchema: number): Promise<SiteStatus> {
  const folder = site.adminUrl ? null : localAdminFolder(site.hosting);
  const base = { alias: site.alias, adminUrl: site.adminUrl, ...(folder ? { adminFolder: folder } : {}) };
  // An admin in a local folder (no public URL) is checked on disk.
  const hosted = await siteAdminVersion(site);
  if (hosted.source === "none") return { ...base, adminVersion: null, state: "not-hosted" };
  if (!hosted.version) return { ...base, adminVersion: null, state: "unreachable", error: hosted.error };
  if (hosted.version !== site.adminVersion) putSite({ ...site, adminVersion: hosted.version });
  const cmp = compareVersions(hosted.version, version);
  if (cmp === 0) return { ...base, adminVersion: hosted.version, state: "current" };
  if (cmp > 0) return { ...base, adminVersion: hosted.version, state: "newer" };
  return {
    ...base,
    adminVersion: hosted.version,
    state: "update",
    update: changesBetween(readChangelog(), hosted.version, version),
    blockedByDataSchema: hosted.dataSchema !== null && hosted.dataSchema > dataSchema,
  };
}

export const statusCommand: Command = {
  name: "status",
  usage: "status [--site <alias>]",
  summary: "Versions overview — run it first: this tool (= the skills) vs the latest npm release, and every registered docs site's hosted admin vs this release.",
  options: [{ name: "site", type: "string", description: "Only this site (default: every registered site)." }],
  async run({ io, options }) {
    const info = readVersionInfo();
    const alias = strOpt(options, "site");
    const sites = alias ? [resolveSite(alias)] : listSites().sites;
    const [latest, statuses] = await Promise.all([fetchLatestVersion(PACKAGE_NAME), Promise.all(sites.map((s) => siteStatus(s, info.version, info.dataSchema)))]);
    const updateAvailable = latest ? compareVersions(latest, info.version) > 0 : null;
    const data = {
      tool: { version: info.version, latest, updateAvailable, minSkillsVersion: info.minSkillsVersion, dataSchema: info.dataSchema },
      sites: statuses,
      advice: [
        ...(updateAvailable ? [`agentdoc ${latest} is available (this is ${info.version}): offer to update the skills first (Claude Code: /plugin marketplace update agentdoc, then /reload-plugins).`] : []),
        ...statuses.filter((s) => s.state === "update").map((s) =>
          s.blockedByDataSchema
            ? `${s.alias}: the hosted admin stores data in a newer format than this tool — update the tool, never downgrade.`
            : `${s.alias}: admin ${s.adminVersion} → ${info.version} available${s.update?.breaking ? " (BREAKING — read the changes)" : ""}: offer \`agentdoc deploy-admin --site ${s.alias}\` (plan first).`,
        ),
        ...statuses.filter((s) => s.state === "newer").map((s) => `${s.alias}: hosted admin ${s.adminVersion} is newer than this tool — update the tool before deploying.`),
        ...statuses.filter((s) => s.state === "unreachable").map((s) => `${s.alias}: admin not reachable (${s.error}) — check its URL (\`agentdoc site show ${s.alias}\`).`),
      ],
    };
    printResult(io, data, () =>
      [
        `agentdoc ${info.version}${updateAvailable ? ` — ${latest} available` : latest ? " (latest)" : " (could not check npm for a newer release)"}`,
        ...(statuses.length
          ? statuses.map((s) => `  ${s.alias.padEnd(20)} admin ${s.adminVersion ?? "-"}  ${s.state}${s.error ? ` (${s.error})` : ""}`)
          : [
              alias
                ? ""
                : "No registered docs site. Commands work on the project folder you are in (or --dir <folder>); `agentdoc install --plan` registers a site with its hosted admin.",
            ].filter(Boolean)),
        ...(data.advice.length ? ["", ...data.advice.map((a) => `- ${a}`)] : []),
      ].join("\n"),
    );
  },
};

export const optionsCommand: Command = {
  name: "options",
  usage: "options",
  summary: "Machine-readable install choices: where a docs project can live (git repo, bucket, folder), where the site is published (Pages, bucket, folder), templates, credential types and the install plan format with an example. Ask the user where the content lives first, then where to publish.",
  options: [],
  async run({ io }) {
    const { PLAN_EXAMPLE } = await import("../ops/plan");
    const data = {
      locations: LOCATIONS,
      hostings: HOSTINGS,
      templates: TEMPLATES,
      credentialTypes: Object.entries(CREDENTIAL_TYPES).filter(([id]) => id !== "passphrase").map(([id, c]) => ({ id, label: c.label, fields: c.fields, howTo: c.howTo })),
      plan: {
        fields: [
          { key: "alias", required: true, description: "Site alias on this computer (lower-case, dashes)." },
          { key: "name", required: false, description: "Display name." },
          { key: "project.location", required: true, description: "{ type, settings, credential } — see locations." },
          { key: "project.root", required: false, description: "Folder of the project inside the repo / bucket (\"\" = root)." },
          { key: "project.template", required: false, description: "starter (default) | empty | import — only used when the location holds no project yet." },
          { key: "project.importFrom", required: false, description: "template import: absolute folder of a Docusaurus site on this computer." },
          { key: "project.evalConfig", required: false, description: "template import: execute docusaurus.config / sidebars to read them (default true). false = static parse, no code from the imported repository runs — use it for a repository the user did not write." },
          { key: "project.title", required: false, description: "Site title (new projects)." },
          { key: "project.url", required: false, description: "Production URL (default: the hosting siteUrl)." },
          { key: "project.locale", required: false, description: "Default locale (default en)." },
          { key: "hosting", required: false, description: "{ type, settings, credential, adminFolder } — see hostings; false = not published yet." },
          { key: "admin", required: false, description: "Upload the browser admin to <hosting>/<adminFolder>/ (default true when hosted)." },
          { key: "user", required: false, description: "Email of the user the CLI acts as (multi-user projects)." },
        ],
        example: PLAN_EXAMPLE,
      },
      notes: [
        "Plans never contain secrets: store them with `agentdoc credentials set <type>:<name>` (the user types them in their own terminal, or --from-env / --from-gh / --from-aws-profile) and reference the account id.",
        "Validate with `agentdoc install --plan plan.json --dry-run` before installing.",
        "A local project needs no plan: `agentdoc init <dir>` (or `import docusaurus <src> --into <dir>`).",
      ],
    };
    printResult(io, data, () =>
      [
        "Project locations:",
        ...LOCATIONS.map((l) => `  ${l.id.padEnd(14)} ${l.summary}`),
        "Hostings (the built site; the admin goes to <hosting>/admin/):",
        ...HOSTINGS.map((h) => `  ${h.id.padEnd(16)} ${h.summary}`),
        "Templates:",
        ...TEMPLATES.map((t) => `  ${t.id.padEnd(8)} ${t.summary}`),
        "",
        "Example plan (--json for every field):",
        JSON.stringify(PLAN_EXAMPLE, null, 2),
      ].join("\n"),
    );
  },
};
