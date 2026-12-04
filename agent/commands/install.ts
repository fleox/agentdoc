import { readFileSync } from "node:fs";
import { installBrowserEnv } from "../browserEnv";
import { CliError, printResult } from "../output";
import { localAdminFolder } from "../remote";
import { getSite, lockSite, putSite } from "../sites";
import type { Command } from "./types";
import { strOpt, usage } from "./util";

function readPlan(source: string): unknown {
  let text: string;
  try {
    text = source === "-" ? readFileSync(0, "utf8") : readFileSync(source, "utf8");
  } catch (err) {
    throw new CliError("invalid-plan", `Could not read the plan: ${(err as Error).message}`, undefined, 2);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new CliError("invalid-plan", `The plan is not valid JSON: ${(err as Error).message}`, "Write the plan as one JSON object (`agentdoc options --json` documents every field).", 2);
  }
}

export const installCommand: Command = {
  name: "install",
  usage: "install --plan <file|-> [--dry-run]",
  summary:
    "Create (or adopt) a docs site from a JSON plan (see `options`): checks access, opens the project on its location (git repo, bucket, folder), fills it when empty (starter / empty template, or a Docusaurus import), uploads the admin + config.js to <hosting>/admin/, registers the site. An existing Docusaurus repo is adopted in place. --dry-run only checks. Publishing the site is a separate `publish`.",
  options: [
    { name: "plan", type: "string", description: "Plan file path, or - for stdin." },
    { name: "dry-run", type: "boolean", description: "Validate the plan and test every access without writing anything." },
  ],
  async run({ io, options }) {
    const planPath = strOpt(options, "plan");
    if (!planPath) usage("install needs --plan <file|->.", "Run `agentdoc options` for the format.");
    installBrowserEnv();
    const { resolvePlan } = await import("../ops/plan");
    const plan = resolvePlan(readPlan(planPath) as Parameters<typeof resolvePlan>[0]);
    if (getSite(plan.alias)) throw new CliError("site-exists", `A site named "${plan.alias}" is already registered.`, "Use another alias, or `agentdoc site forget` it first.");
    const { checkPlan, runInstall } = await import("../ops/install");
    io.err("Checking access…");
    const checks = await checkPlan(plan);
    const summary = {
      alias: plan.alias,
      name: plan.name,
      location: plan.dataType,
      template: plan.template,
      hosting: plan.hosting?.type ?? null,
      siteUrl: plan.siteUrl,
      adminUrl: plan.adminUrl,
      credentials: plan.credentials,
      checks,
      warnings: plan.warnings,
    };
    if (!checks.data.ok || (checks.hosting && !checks.hosting.ok)) {
      throw new CliError(
        "check-failed",
        [!checks.data.ok && `Project: ${checks.data.detail}`, checks.hosting && !checks.hosting.ok && `Hosting: ${checks.hosting.detail}`].filter(Boolean).join(" — "),
        "Fix the access (token / key permissions, repo / bucket names, URL) and retry the dry run.",
      );
    }
    if (options["dry-run"] === true) {
      printResult(io, { ...summary, dryRun: true, existingProject: checks.data.existing }, () => `Plan OK for ${plan.alias}: project on ${plan.dataType} → ${plan.hosting?.type ?? "not published yet"}. Nothing was written.`);
      return;
    }
    const unlock = lockSite(plan.alias);
    try {
      const outcome = await runInstall(plan, (label) => io.err(`• ${label}`));
      const now = new Date().toISOString();
      putSite({
        alias: plan.alias,
        name: plan.name,
        runtime: plan.runtime,
        ...(plan.dataPath ? { dataPath: plan.dataPath } : {}),
        hosting: plan.hosting,
        adminUrl: plan.adminUrl,
        credentials: plan.credentials,
        ...(plan.user ? { user: plan.user } : {}),
        ...(outcome.adminVersion ? { adminVersion: outcome.adminVersion } : {}),
        installedAt: now,
        updatedAt: now,
      });
      const nextSteps: string[] = [];
      const adminFolder = plan.deployAdmin ? localAdminFolder(plan.hosting) : null;
      if (plan.adminUrl) nextSteps.push(`The admin will be at ${plan.adminUrl} (Pages hosts take a minute after a commit).`);
      if (adminFolder) nextSteps.push(`The admin is in ${adminFolder}: open it with \`agentdoc serve --dir ${adminFolder}\`.`);
      if (!plan.hosting) nextSteps.push("No hosting yet: preview with `agentdoc serve`, build with `agentdoc build --out <dir>`.");
      nextSteps.push(`Check the content: \`agentdoc lint --site ${plan.alias}\`.`);
      if (plan.hosting) nextSteps.push(`Publish the site: \`agentdoc publish --site ${plan.alias}\` (shows the plan), then with --yes once the user agreed.`);
      if (plan.dataType !== "local-folder") nextSteps.push("Each browser using the admin asks once for its own token / keys (they stay in that browser).");
      for (const w of [...plan.warnings, ...outcome.importWarnings.slice(0, 20)]) nextSteps.push(`Warning: ${w}`);
      nextSteps.push(`Health check: \`agentdoc doctor --site ${plan.alias}\`.`);
      printResult(io, { ...summary, installed: true, project: outcome.project, docs: outcome.docs, adminFiles: outcome.files, adminVersion: outcome.adminVersion, notices: outcome.notices, nextSteps }, () => [`Installed ${plan.alias} (${outcome.project}, ${outcome.docs} docs).`, ...nextSteps.map((s) => `- ${s}`)].join("\n"));
    } finally {
      unlock();
    }
  },
};
