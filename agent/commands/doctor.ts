import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getCredential } from "../credentials";
import { installBrowserEnv } from "../browserEnv";
import { printResult, toCliError } from "../output";
import { readVersionInfo } from "../paths";
import { fetchHostedAdmin, fetchText, findSecretKeys, localAdminFolder, parseConfigJs, readLocalAdmin } from "../remote";
import { compareVersions } from "../semver";
import type { SiteRecord } from "../sites";
import type { Command } from "./types";
import { PROJECT_OPTIONS, strOpt } from "./util";

// Health check of a docs site (or a local project): config, credentials on
// this computer, project access, the project loads, lint errors, the hosted
// admin (version, config.js without secrets) and the published site.
// Every problem carries a `fix` the agent can propose.

export interface Check {
  id: string;
  status: "ok" | "warn" | "fail" | "skip";
  message: string;
  fix?: string;
}

export function corsRule(origin: string) {
  return [{ AllowedOrigins: [origin], AllowedMethods: ["GET", "PUT", "DELETE", "HEAD"], AllowedHeaders: ["authorization", "content-type", "cache-control", "x-amz-*"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 }];
}

export async function runDoctor(alias: string | undefined, dir: string | undefined): Promise<{ label: string; checks: Check[] }> {
  const checks: Check[] = [];
  const add = (c: Check) => checks.push(c);
  const info = readVersionInfo();
  installBrowserEnv();
  const { resolveSource, openSession } = await import("../ops/session");
  let site: SiteRecord | null = null;
  let label = dir ?? alias ?? "?";
  try {
    const source = resolveSource(alias, dir);
    site = source.kind === "site" ? source.site : null;
    label = source.kind === "site" ? source.site.alias : source.dir;
    add({ id: "config", status: "ok", message: site ? `Registered site ${site.alias}: ${site.runtime.backend}${site.runtime.backend === "docs-fs" ? ` on ${site.runtime.connector}` : ""}.` : `Local project folder ${label}.` });
  } catch (err) {
    const e = toCliError(err);
    add({ id: "config", status: "fail", message: e.message, fix: e.hint });
    return { label, checks };
  }

  // ── Credentials on this computer ──────────────────────────────────────
  if (site) {
    for (const role of ["data", "hosting", "passphrase"] as const) {
      const account = site.credentials[role];
      if (!account) continue;
      add(
        getCredential(account)
          ? { id: `credential-${role}`, status: "ok", message: `${role} credential ${account} stored.` }
          : { id: `credential-${role}`, status: "fail", message: `${role} credential ${account} is not stored on this computer.`, fix: `The user runs \`agentdoc credentials set ${account}\` in their own terminal (hidden input) or with --from-env.` },
      );
    }
  }

  // ── Project access, content, lint ─────────────────────────────────────
  try {
    const session = await openSession(site ? site.alias : null, site ? {} : { dir: label });
    try {
      add({ id: "project-access", status: "ok", message: `Project opened (${session.store.kind}${session.user ? `, acting as ${session.user.email} (${session.user.role})` : ""}).` });
      const o = await import("../../src/ops");
      try {
        const config = o.getSiteConfig(session.ctx);
        const docs = o.listDocs(session.ctx, {}).length;
        const versions = o.listVersions(session.ctx).length;
        const locales = o.listLocales(session.ctx).length;
        add(docs ? { id: "project", status: "ok", message: `"${config.title}": ${docs} doc(s), ${versions} version(s), ${locales} locale(s).` } : { id: "project", status: "warn", message: "The project has no docs.", fix: "Create one (`agentdoc docs create intro.md --title Introduction --body …`)." });
        if (!/^https?:\/\//.test(config.url ?? "")) add({ id: "site-url", status: "warn", message: "The site config has no production url: sitemap and canonical links will be wrong.", fix: "`agentdoc config set --set url=https://docs.example.com --yes`." });
      } catch (err) {
        const e = toCliError(err);
        add({ id: "project", status: "fail", message: `The project does not load: ${e.message}`, fix: e.hint });
      }
      try {
        const lint = o.lintProject(session.ctx, { all: true, minSeverity: "warning" });
        add(
          lint.stats.errors
            ? { id: "lint", status: "fail", message: `Lint: ${lint.stats.errors} error(s), ${lint.stats.warnings} warning(s).`, fix: "`agentdoc lint` lists each issue with a fix; publishing is refused until errors are fixed." }
            : { id: "lint", status: lint.stats.warnings ? "warn" : "ok", message: `Lint: no errors, ${lint.stats.warnings} warning(s).`, ...(lint.stats.warnings ? { fix: "`agentdoc lint --min-severity warning`." } : {}) },
        );
      } catch (err) {
        const e = toCliError(err);
        add({ id: "lint", status: "fail", message: `Lint could not run: ${e.message}`, fix: e.hint });
      }
    } finally {
      await session.close();
    }
  } catch (err) {
    const e = toCliError(err);
    add({ id: "project-access", status: "fail", message: e.message, fix: e.hint });
  }
  if (!site) return { label, checks };

  // ── Hosting: the published site ───────────────────────────────────────
  const siteUrl = typeof site.hosting?.settings.siteUrl === "string" ? site.hosting.settings.siteUrl : "";
  if (!site.hosting) add({ id: "hosting", status: "skip", message: "No hosting: the site is built locally (`agentdoc build`) or published with --out." });
  else if (siteUrl) {
    const res = await fetchText(siteUrl.replace(/\/?$/, "/"));
    add(res.ok ? { id: "hosting", status: "ok", message: `${siteUrl} answers (HTTP ${res.status}).` } : { id: "hosting", status: "warn", message: `${siteUrl} is not reachable (${res.error ?? `HTTP ${res.status}`}).`, fix: `Publish it (\`agentdoc publish --site ${site.alias}\`), and check the Pages / bucket website settings.` });
  } else add({ id: "hosting", status: "skip", message: `Hosting ${site.hosting.type} has no public URL recorded.` });

  // ── Hosted admin ──────────────────────────────────────────────────────
  const adminUrl = site.adminUrl;
  const adminFolder = adminUrl ? null : localAdminFolder(site.hosting);
  if (!adminUrl && !adminFolder) {
    add({ id: "admin", status: "skip", message: "Admin not hosted (use `agentdoc serve`)." });
    return { label, checks };
  }
  const read = async (name: string): Promise<{ ok: boolean; text: string; error?: string }> => {
    if (adminUrl) {
      const res = await fetchText(`${adminUrl}${name}`);
      return { ok: res.ok, text: res.text, error: res.error ?? (res.ok ? undefined : `HTTP ${res.status}`) };
    }
    const file = join(adminFolder!, name);
    if (!existsSync(file)) return { ok: false, text: "", error: `${file} not found` };
    return { ok: true, text: readFileSync(file, "utf8") };
  };
  const index = await read("index.html");
  if (!index.ok) {
    add({ id: "admin", status: "fail", message: `Admin page not ${adminUrl ? "served" : "found"} (${index.error}).`, fix: `\`agentdoc deploy-admin --site ${site.alias} --yes\`${adminUrl ? " (Pages hosts take a minute after a commit)" : ""}.` });
    return { label, checks };
  }
  add({ id: "admin", status: "ok", message: adminUrl ? `Admin served at ${adminUrl}.` : `Admin in ${adminFolder} (open it with \`agentdoc serve --dir ${adminFolder}\`).` });
  if (adminUrl && !adminUrl.startsWith("https://") && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(adminUrl)) {
    add({ id: "https", status: "fail", message: `${adminUrl} is plain HTTP: browsers refuse WebCrypto (request signing) there.`, fix: "Serve the site over HTTPS (CDN / custom domain with TLS, GitHub Pages)." });
  }
  const hosted = adminUrl ? await fetchHostedAdmin(adminUrl) : readLocalAdmin(adminFolder!);
  add(
    !hosted.version
      ? { id: "admin-version", status: "warn", message: "version.json missing next to the admin.", fix: `\`agentdoc deploy-admin --site ${site.alias} --yes\`.` }
      : compareVersions(hosted.version, info.version) >= 0
        ? { id: "admin-version", status: "ok", message: `Admin ${hosted.version} is up to date.` }
        : { id: "admin-version", status: "warn", message: `Admin ${hosted.version} is older than ${info.version}.`, fix: `Offer \`agentdoc deploy-admin --site ${site.alias}\`.` },
  );
  const cfg = await read("config.js");
  try {
    if (!cfg.ok) throw new Error(cfg.error);
    const runtime = parseConfigJs(cfg.text);
    const secrets = findSecretKeys(runtime);
    if (secrets.length) add({ id: "config-js", status: "fail", message: `config.js publishes secrets: ${secrets.join(", ")}.`, fix: "Revoke those keys NOW, then redeploy the admin (config.js is regenerated without secrets)." });
    else if (!runtime || runtime.backend !== site.runtime.backend) add({ id: "config-js", status: "fail", message: `config.js backend is ${String(runtime?.backend ?? "empty")}, expected ${site.runtime.backend}.`, fix: `\`agentdoc deploy-admin --site ${site.alias} --yes\`.` });
    else add({ id: "config-js", status: "ok", message: `config.js: ${site.runtime.backend}, no secrets.` });
  } catch (err) {
    add({ id: "config-js", status: "fail", message: `config.js unreadable: ${(err as Error).message}.`, fix: `\`agentdoc deploy-admin --site ${site.alias} --yes\`.` });
  }
  // The browser admin edits an S3 project directly: the bucket needs CORS.
  if (site.runtime.backend === "docs-fs" && site.runtime.connector === "s3" && adminUrl) {
    add({ id: "cors", status: "warn", message: "The admin edits the project bucket from the browser: it needs a CORS rule for the admin's origin.", fix: `Bucket "${String(site.runtime.settings.bucket)}" CORS: ${JSON.stringify(corsRule(new URL(adminUrl).origin))}` });
  }
  return { label, checks };
}

export const doctorCommand: Command = {
  name: "doctor",
  usage: "doctor [--site <alias> | --dir <project>]",
  summary: "Health check of a docs site or local project: config, credentials, project access, the project loads, lint errors, the published site, the hosted admin (version, config.js without secrets). Every problem has a `fix`. Exit 1 when a check fails.",
  options: PROJECT_OPTIONS.filter((o) => o.name !== "as"),
  async run({ io, options }) {
    const { label, checks } = await runDoctor(strOpt(options, "site"), strOpt(options, "dir"));
    const failed = checks.filter((c) => c.status === "fail").length;
    const warned = checks.filter((c) => c.status === "warn").length;
    printResult(io, { site: label, ok: failed === 0, failed, warnings: warned, checks }, () =>
      [`${label}: ${failed ? `${failed} problem(s)` : "healthy"}${warned ? `, ${warned} warning(s)` : ""}`, ...checks.map((c) => `  [${c.status}] ${c.id}: ${c.message}${c.fix ? `\n         fix: ${c.fix}` : ""}`)].join("\n"),
    );
    return failed ? 1 : 0;
  },
};
