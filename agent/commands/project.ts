import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { installBrowserEnv } from "../browserEnv";
import { CliError, printResult } from "../output";
import { isProjectDir, openSession, PROJECT_CONFIG_FILE, withSession, type DocSession } from "../ops/session";
import type { Command } from "./types";
import { boolOpt, confirmOrPlan, formatLintIssues, listOpt, LOCALE_OPTION, numOpt, positional, PROJECT_OPTIONS, refOpts, shellArg, SITE_OPTION, strOpt, usage, VERSION_OPTION, YES_OPTION } from "./util";

// Project-level commands: init, import / export Docusaurus, build, publish,
// lint, reference generation. Everything goes through src/ops.

const ops = () => import("../../src/ops");

export const initCommand: Command = {
  name: "init",
  usage: "init <dir> [--template starter|empty] [--title <t>] [--url <https://…>] [--locale <code>]",
  summary: "Create a new AgentDoc project in a local folder (Docusaurus layout + agentdoc.config.json) — the zero-config start: then `cd <dir>` and every command works on it (docs, lint, build, serve, publish --out).",
  options: [
    { name: "template", type: "string", description: "starter (a small working site, default) or empty." },
    { name: "title", type: "string", description: "Site title." },
    { name: "url", type: "string", description: "Production URL (https://docs.example.com)." },
    { name: "locale", type: "string", description: "Default locale (default en)." },
  ],
  async run({ io, options, positionals }) {
    const dir = resolve(positional(positionals, 0, "folder", "init <dir>"));
    const template = strOpt(options, "template") ?? "starter";
    if (template !== "starter" && template !== "empty") usage("--template must be starter or empty.");
    if (isProjectDir(dir)) throw new CliError("project-exists", `${dir} already holds an AgentDoc project (${PROJECT_CONFIG_FILE}).`, "Work on it directly (`agentdoc docs list --project <dir>`), or pick another folder.");
    const { isEmptyDir } = await import("../ops/projectFiles");
    if (!isEmptyDir(dir) && (existsSync(join(dir, "docusaurus.config.ts")) || existsSync(join(dir, "docusaurus.config.js")))) {
      throw new CliError("docusaurus-project", `${dir} is a Docusaurus site.`, `Import it instead: \`agentdoc import docusaurus ${dir} --into <new folder>\`.`);
    }
    mkdirSync(dir, { recursive: true });
    const url = strOpt(options, "url");
    if (url && !/^https?:\/\/[^/]+/.test(url)) usage("--url must be an http(s) URL.");
    // A brand-new folder has no config yet: open it explicitly as a project.
    const session = await openLocal(dir, true);
    try {
      const { seedProject } = await ops();
      const seeded = await seedProject(session.ctx, { template, ...(strOpt(options, "title") ? { title: strOpt(options, "title") } : {}), ...(url ? { url } : {}), ...(strOpt(options, "locale") ? { locale: strOpt(options, "locale") } : {}) });
      const data = {
        dir,
        template,
        docs: seeded.docs,
        nextSteps: [`cd ${dir}`, "agentdoc docs list", "agentdoc serve   (admin + live preview)", "agentdoc lint", "agentdoc build --out build   (or publish --out <folder>)"],
      };
      printResult(io, data, () => [`Created an AgentDoc project in ${dir} (${seeded.docs} doc(s)).`, "Next:", ...data.nextSteps.map((s) => `  ${s}`)].join("\n"));
    } finally {
      await session.close();
    }
  },
};

// A local folder opened as a project even before agentdoc.config.json exists.
async function openLocal(dir: string, write: boolean): Promise<DocSession> {
  mkdirSync(dir, { recursive: true });
  return openSession(null, { dir, write, create: true });
}

export const importCommand: Command = {
  name: "import",
  usage: "import docusaurus <src-dir> (--into <dir> | --site <alias>) [--dry-run] [--overwrite --yes] [--no-eval]",
  summary:
    "Import an existing Docusaurus site (docs, _category_ files, sidebars, versions, i18n, blog, pages, static files, docusaurus.config) into a local AgentDoc project folder or a registered site. Unknown config / front matter keys are kept verbatim; the report lists what is not modeled. docusaurus.config / sidebars are EXECUTED in Node (their imports stubbed) to read the real values — only on a repository you trust; --no-eval reads them with a static parser and runs no code from the repository (use it for anything you did not write).",
  subcommands: [{ name: "docusaurus", usage: "import docusaurus <src-dir> --into <dir> [--dry-run]", summary: "Import a Docusaurus project folder.", writes: true }],
  options: [
    SITE_OPTION,
    { name: "into", type: "string", description: "Local folder of the new AgentDoc project (created)." },
    { name: "dry-run", type: "boolean", description: "Report what would be imported; write nothing." },
    { name: "overwrite", type: "boolean", description: "Replace the content of a non-empty target (needs --yes)." },
    { name: "no-eval", type: "boolean", description: "Don't execute docusaurus.config / sidebars: static parse only, no code from the repository runs (the safe choice for untrusted repositories)." },
    YES_OPTION,
  ],
  async run({ io, options, positionals }) {
    const [kind, src] = positionals;
    if (kind !== "docusaurus") usage(`Unknown import source "${kind ?? ""}".`, "Use: import docusaurus <src-dir> --into <dir>.");
    if (!src) usage("import docusaurus needs the Docusaurus site folder.");
    const srcDir = resolve(src);
    if (!existsSync(srcDir)) usage(`${srcDir} does not exist.`);
    const into = strOpt(options, "into");
    const alias = strOpt(options, "site");
    if (!into && !alias) usage("import needs --into <dir> (a new local project) or --site <alias>.");
    const overwrite = boolOpt(options, "overwrite");
    if (overwrite && options.yes !== true && options["dry-run"] !== true) {
      printResult(io, { needsConfirmation: true, plan: { from: srcDir, into: into ? resolve(into) : alias, overwrite: true } }, () => `Import ${srcDir} and REPLACE the existing content of ${into ?? alias}.\nNothing changed. Re-run with --yes to apply.`);
      return;
    }
    installBrowserEnv();
    const { readProjectFiles } = await import("../ops/projectFiles");
    const { evaluateDocusaurus } = await import("../ops/evalConfig");
    const { files, skipped } = readProjectFiles(srcDir);
    if (![...files.keys()].some((f) => /^docusaurus\.config\.(ts|js|mjs|cjs|mts)$/.test(f) || f.startsWith("docs/"))) {
      throw new CliError("not-docusaurus", `${srcDir} doesn't look like a Docusaurus site (no docusaurus.config.* and no docs/).`, "Point at the folder holding docusaurus.config.ts.", 2);
    }
    const ev = boolOpt(options, "no-eval") ? { evaluated: {}, warnings: [] as string[] } : await evaluateDocusaurus(files);
    const session = into ? await openLocal(resolve(into), true) : await openSession(alias, { write: true });
    try {
      const { importDocusaurus } = await ops();
      const report = await importDocusaurus(session.ctx, files, { evaluated: ev.evaluated, overwrite, dryRun: boolOpt(options, "dry-run") });
      const data = { from: srcDir, into: into ? resolve(into) : session.label, ...report, warnings: [...ev.warnings, ...report.warnings, ...skipped.map((s) => `skipped (too large): ${s}`)], evaluated: { config: ev.evaluated.config !== undefined, sidebars: ev.evaluated.sidebars !== undefined } };
      printResult(io, data, () =>
        [
          `${report.dryRun ? "Would import" : "Imported"} ${report.docs} doc(s), ${report.categories} categories, ${report.blog} post(s), ${report.pages} page(s), ${report.assets} asset(s); versions: ${report.versions.join(", ") || "none"}; locales: ${report.locales.join(", ")}.`,
          ...(report.unmodeledConfig.length ? [`Config kept verbatim but not modeled: ${report.unmodeledConfig.join(", ")}.`] : []),
          ...data.warnings.map((w) => `warning: ${w}`),
          ...(report.dryRun ? [] : ["Next: `agentdoc lint` in the project, then `agentdoc serve` to preview."]),
        ].join("\n"),
      );
    } finally {
      await session.close();
      // A dry run into a new folder leaves nothing behind.
      if (into && boolOpt(options, "dry-run")) {
        const { isEmptyDir } = await import("../ops/projectFiles");
        if (isEmptyDir(resolve(into))) (await import("node:fs")).rmSync(resolve(into), { recursive: true, force: true });
      }
    }
  },
};

export const exportCommand: Command = {
  name: "export",
  usage: "export docusaurus <out-dir> [--overwrite]",
  summary: "Export the project as a plain Docusaurus site (docusaurus.config.ts + sidebars + docs, versions, i18n, blog, pages, static) — the way out, or to build it with real Docusaurus.",
  subcommands: [{ name: "docusaurus", usage: "export docusaurus <out-dir>", summary: "Write a Docusaurus project to a folder." }],
  options: [...PROJECT_OPTIONS, { name: "overwrite", type: "boolean", description: "Write into a non-empty folder." }],
  async run({ io, options, positionals }) {
    const [kind, out] = positionals;
    if (kind !== "docusaurus") usage(`Unknown export format "${kind ?? ""}".`, "Use: export docusaurus <out-dir>.");
    if (!out) usage("export docusaurus needs an output folder.");
    const outDir = resolve(out);
    const { isEmptyDir, writeProjectFiles } = await import("../ops/projectFiles");
    if (!isEmptyDir(outDir) && !boolOpt(options, "overwrite")) throw new CliError("not-empty", `${outDir} is not empty.`, "Pick an empty folder or pass --overwrite.", 2);
    return withSession(io, options, {}, async ({ ctx }) => {
      const files = await (await ops()).exportDocusaurus(ctx, { format: "docusaurus" });
      return { out: outDir, files: writeProjectFiles(outDir, files) };
    }, (r) => `Exported ${r.files} file(s) to ${r.out}. To build it with Docusaurus: \`npm i @docusaurus/core @docusaurus/preset-classic && npx docusaurus build\` in that folder.`);
  },
};

export const buildCommand: Command = {
  name: "build",
  usage: "build [--out <dir>] [--versions a,b] [--locales x,y] [--clean]",
  summary: "Render the whole static site (HTML per route, search index, sitemap, llms.txt, redirects, assets) into a folder of this computer. Nothing is uploaded.",
  options: [
    ...PROJECT_OPTIONS,
    { name: "out", type: "string", description: "Output folder (default: <project>/build, or ./build)." },
    { name: "versions", type: "string", description: "Only these versions (comma separated)." },
    { name: "locales", type: "string", description: "Only these locales (comma separated)." },
    { name: "clean", type: "boolean", description: "Empty the output folder first." },
  ],
  async run({ io, options }) {
    return withSession(io, options, {}, async (session) => {
      const out = resolve(strOpt(options, "out") ?? (session.dir ? join(session.dir, "build") : "build"));
      const { buildSite } = await ops();
      const started = Date.now();
      const build = await buildSite(session.ctx, { ...(listOpt(options, "versions") ? { versions: listOpt(options, "versions") } : {}), ...(listOpt(options, "locales") ? { locales: listOpt(options, "locales") } : {}) });
      const { writeProjectFiles } = await import("../ops/projectFiles");
      if (boolOpt(options, "clean")) (await import("node:fs")).rmSync(out, { recursive: true, force: true });
      const files = writeProjectFiles(out, build.files);
      return { out, files, routes: build.routes.length, warnings: build.warnings, ms: Date.now() - started };
    }, (r) => {
      // `serve` takes the project folder as --project (its --dir is the admin folder).
      const site = strOpt(options, "site");
      const dir = strOpt(options, "dir");
      const where = site ? ` --site ${shellArg(site)}` : dir ? ` --project ${shellArg(dir)}` : "";
      return [
        `Built ${r.routes} route(s), ${r.files} file(s) into ${r.out} in ${(r.ms / 1000).toFixed(1)} s.`,
        ...r.warnings.map((w) => `warning: ${w}`),
        `Preview with live reload: agentdoc serve --no-admin${where}`,
      ].join("\n");
    });
  },
};

export const lintCommand: Command = {
  name: "lint",
  usage: "lint [--all] [--min-severity error|warning|info] [--rule <r>]… [--version <v>] [--locale <l>]",
  summary: "Check the docs: broken links / anchors, missing images, front matter, duplicate titles / routes, orphan pages, unsupported MDX, stale / missing translations, style guide. Exit 1 when there is an error — run it before every publish.",
  options: [
    ...PROJECT_OPTIONS,
    VERSION_OPTION,
    LOCALE_OPTION,
    { name: "all", type: "boolean", description: "Every version and locale." },
    { name: "min-severity", type: "string", description: "error | warning | info (default info)." },
    { name: "rule", type: "string", multiple: true, description: "Only this rule (repeatable)." },
  ],
  async run({ io, options }) {
    const min = strOpt(options, "min-severity");
    if (min && !["error", "warning", "info"].includes(min)) usage("--min-severity must be error, warning or info.");
    let errors = 0;
    const code = await withSession(io, options, {}, async ({ ctx }) => {
      const report = (await ops()).lintProject(ctx, { ...refOpts(options), ...(boolOpt(options, "all") ? { all: true } : {}), ...(min ? { minSeverity: min as "error" | "warning" | "info" } : {}), ...(listOpt(options, "rule") ? { rules: listOpt(options, "rule") } : {}) });
      errors = report.stats.errors;
      return { ok: errors === 0, ...report };
    }, (r) =>
      [
        ...formatLintIssues(r.issues),
        `${r.stats.docs} doc(s): ${r.stats.errors} error(s), ${r.stats.warnings} warning(s), ${r.stats.infos} info(s).`,
      ].join("\n"),
    );
    return code || (errors ? 1 : 0);
  },
};

export const publishCommand: Command = {
  name: "publish",
  usage: "publish [--yes] [--force] [--out <dir>] [--allow-lint-errors]",
  summary:
    "Build the site and upload it to the site's hosting (or to a local --out folder): only changed files are uploaded, files of the previous publish that no longer exist are deleted. Without --yes prints the plan (files to upload / delete, lint errors). Refused while lint reports errors unless --allow-lint-errors.",
  options: [
    ...PROJECT_OPTIONS,
    { name: "out", type: "string", description: "Publish into this local folder instead of the hosting." },
    { name: "force", type: "boolean", description: "Re-upload every file (ignore the unchanged-file cache)." },
    { name: "allow-lint-errors", type: "boolean", description: "Publish even when lint reports errors." },
    YES_OPTION,
  ],
  async run({ io, options }) {
    let failed = false;
    const code = await withSession(io, options, { write: true }, async (session) => {
      const { sessionPublishTarget } = await import("../ops/session");
      const out = strOpt(options, "out");
      const target = await sessionPublishTarget(session, out);
      if (!target) {
        throw new CliError("no-hosting", `${session.label} has no hosting to publish to.`, "Publish into a folder with --out <dir> (then copy it to any static host), or register the site with a hosting (`agentdoc install --plan …`).", 2);
      }
      const o = await ops();
      const lint = o.lintProject(session.ctx, { minSeverity: "error" });
      const force = boolOpt(options, "force");
      if (options.yes !== true) {
        const report = await o.publishSite(session.ctx, target, { dryRun: true, ...(force ? { force } : {}) });
        const plan = { target: target.id, siteUrl: report.siteUrl ?? target.siteUrl ?? null, upload: report.plan.upload.length, uploadSample: report.plan.upload.slice(0, 40), unchanged: report.plan.skip, delete: report.plan.delete, lintErrors: lint.stats.errors, lintIssues: lint.issues.slice(0, 20), warnings: report.warnings };
        confirmOrPlan(io, options, plan, () =>
          [
            `Publish ${session.label} to ${out ? `the folder ${resolve(out)}` : target.id}${plan.siteUrl ? ` (${plan.siteUrl})` : ""}: ${plan.upload} file(s) to upload, ${plan.unchanged} unchanged, ${plan.delete.length} to delete.`,
            ...(plan.delete.length ? [`  delete: ${plan.delete.slice(0, 10).join(", ")}${plan.delete.length > 10 ? `, … (+${plan.delete.length - 10})` : ""}`] : []),
            ...report.warnings.map((w) => `warning: ${w}`),
            ...(lint.stats.errors ? [`Lint: ${lint.stats.errors} error(s) — fix them first (\`agentdoc lint\`) or pass --allow-lint-errors.`] : ["Lint: no errors."]),
          ].join("\n"),
        );
        return undefined;
      }
      if (lint.stats.errors && !boolOpt(options, "allow-lint-errors")) {
        throw new CliError("lint-errors", `Lint reports ${lint.stats.errors} error(s): nothing was published.`, "Fix them (`agentdoc lint` lists each with a fix), or pass --allow-lint-errors after the user agreed.");
      }
      const report = await o.publishSite(session.ctx, target, { ...(force ? { force } : {}) });
      failed = report.failedDeletes.length > 0;
      return { ...report, plan: { upload: report.plan.upload.length, delete: report.plan.delete.length, unchanged: report.plan.skip }, siteUrl: report.siteUrl ?? target.siteUrl ?? null };
    }, (r) => [`Published: ${r!.uploaded} uploaded, ${r!.skipped} unchanged, ${r!.deleted} deleted${r!.siteUrl ? ` — ${r!.siteUrl}` : ""}.`, ...r!.failedDeletes.map((f) => `could not delete ${f} (retried next time)`), ...r!.warnings.map((w) => `warning: ${w}`)].join("\n"));
    return code || (failed ? 1 : 0);
  },
};

// `reference from-cli-help <file|command>`: a JSON file, or a command line
// run with --json appended (e.g. "npx -y @fleox-agent-doc/agentdoc@0.1.0 help").
function readCliHelp(source: string): unknown {
  if (existsSync(source)) return JSON.parse(readFileSync(source, "utf8"));
  const argv = source.match(/"[^"]*"|'[^']*'|\S+/g)?.map((s) => s.replace(/^["']|["']$/g, "")) ?? [];
  if (!argv.length) usage("from-cli-help needs a JSON file or a command.");
  if (!argv.includes("--json")) argv.push("--json");
  let out: string;
  try {
    out = execFileSync(argv[0], argv.slice(1), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
  } catch (err) {
    const e = err as { stdout?: string; message: string };
    if (!e.stdout) throw new CliError("command-failed", `\`${argv.join(" ")}\` failed: ${e.message.split("\n")[0]}`, "Pass a file with the CLI's `help --json` output instead.");
    out = e.stdout;
  }
  const line = out.trim().split("\n").reverse().find((l) => l.trim().startsWith("{"));
  if (!line) throw new CliError("command-failed", `\`${argv.join(" ")}\` printed no JSON.`, "The command must print its help as JSON (e.g. `<cli> help --json`).");
  return JSON.parse(line);
}

function readOpenApi(file: string): Promise<unknown> | unknown {
  if (!existsSync(file)) usage(`${file} does not exist.`);
  const text = readFileSync(file, "utf8");
  if (/\.ya?ml$/i.test(file)) return import("yaml").then((y) => y.parse(text) as unknown);
  return JSON.parse(text);
}

export const referenceCommand: Command = {
  name: "reference",
  usage: "reference <from-openapi|from-cli-help> <source> --into <docs-folder> [--label <l>] [--position <n>] [--yes]",
  summary:
    "Generate reference docs from a machine-readable source — an OpenAPI 3 / Swagger 2 file (JSON or YAML), or a CLI's `help --json` (a file, or a command to run). Idempotent and additive: creates missing pages, updates generated ones that changed, never touches hand-written pages, never deletes. One write. Plan unless --yes.",
  subcommands: [
    { name: "from-openapi", usage: "reference from-openapi <openapi.json|yaml> --into reference/api [--yes]", summary: "Overview + one page per tag + schemas.", writes: true, destructive: true },
    { name: "from-cli-help", usage: "reference from-cli-help <help.json|\"<cli> help\"> --into reference/cli [--yes]", summary: "Index + one page per command.", writes: true, destructive: true },
  ],
  options: [
    ...PROJECT_OPTIONS,
    VERSION_OPTION,
    LOCALE_OPTION,
    { name: "into", type: "string", description: "Docs folder to generate into (relative to the docs folder)." },
    { name: "label", type: "string", description: "Sidebar label of the folder." },
    { name: "position", type: "string", description: "Sidebar position of the folder." },
    YES_OPTION,
  ],
  async run({ io, options, positionals }) {
    const [action, source] = positionals;
    if (action !== "from-openapi" && action !== "from-cli-help") usage(`Unknown reference source "${action ?? ""}".`, "Use from-openapi or from-cli-help.");
    if (!source) usage(`reference ${action} needs a source.`);
    const into = strOpt(options, "into") ?? usage("reference needs --into <docs folder>.", "e.g. --into reference/api");
    const genOpts = { into, ...(strOpt(options, "label") ? { label: strOpt(options, "label") } : {}), ...(numOpt(options, "position") !== undefined ? { position: numOpt(options, "position") } : {}) };
    let gen;
    try {
      if (action === "from-openapi") gen = (await import("../ops/reference/openapi")).openApiToReference(await readOpenApi(resolve(source)), genOpts);
      else gen = (await import("../ops/reference/cliHelp")).cliHelpToReference(readCliHelp(source), genOpts);
    } catch (err) {
      if (err instanceof CliError) throw err;
      throw new CliError("invalid-source", (err as Error).message, action === "from-openapi" ? "Pass an OpenAPI 3.x or Swagger 2.0 document (JSON or YAML)." : "Pass the JSON printed by `<cli> help --json`.", 2);
    }
    const generated = gen;
    return withSession(io, options, { write: true }, async ({ ctx }) => {
      const { planReference, applyReference, engineReferenceOps } = await import("../ops/reference/apply");
      const refOps = await engineReferenceOps();
      const ro = refOpts(options);
      if (options.yes !== true) {
        const plan = planReference(ctx, refOps, generated, ro);
        confirmOrPlan(io, options, plan, () => [`Reference ${generated.kind} (${generated.source}) into ${generated.into}/: ${plan.create.length} to create, ${plan.update.length} to update, ${plan.unchanged.length} unchanged.`, ...(plan.kept.length ? [`Hand-written, kept: ${plan.kept.join(", ")}`] : []), ...(plan.stale.length ? [`No longer generated (not deleted): ${plan.stale.join(", ")}`] : [])].join("\n"));
        return undefined;
      }
      return applyReference(ctx, refOps, generated, ro);
    }, (r) => `Reference ${r!.into}/: ${r!.create.length} created, ${r!.update.length} updated, ${r!.unchanged.length} unchanged.`);
  },
};
