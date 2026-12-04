import { printResult } from "../output";
import { isBundled, PACKAGE_NAME, readVersionInfo } from "../paths";
import { changesBetween, fetchLatestVersion, localAdminFolder, readChangelog, siteAdminVersion } from "../remote";
import { compareVersions } from "../semver";
import { listSites, putSite, resolveSite, type SiteRecord } from "../sites";
import type { Command } from "./types";
import { strOpt } from "./util";

// TODO(contract): `options` (backends, locations, hostings, install plan
// format) comes back with the docs install command.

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
            : `${s.alias}: admin ${s.adminVersion} → ${info.version} available${s.update?.breaking ? " (BREAKING — read the changes)" : ""}: offer to redeploy the admin.`,
        ),
        ...statuses.filter((s) => s.state === "newer").map((s) => `${s.alias}: hosted admin ${s.adminVersion} is newer than this tool — update the tool before deploying.`),
        ...statuses.filter((s) => s.state === "unreachable").map((s) => `${s.alias}: admin not reachable (${s.error}) — check its URL (\`agentdoc site show ${s.alias}\`).`),
      ],
    };
    printResult(io, data, () =>
      [
        `agentdoc ${info.version}${updateAvailable ? ` — ${latest} available` : latest ? " (latest)" : ""}`,
        ...statuses.map((s) => `  ${s.alias.padEnd(20)} admin ${s.adminVersion ?? "-"}  ${s.state}${s.error ? ` (${s.error})` : ""}`),
        ...(data.advice.length ? ["", ...data.advice.map((a) => `- ${a}`)] : []),
      ].join("\n"),
    );
  },
};
