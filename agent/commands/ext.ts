import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { CliError, printResult } from "../output";
import { dryRun } from "../ops/dryRun";
import { extensionNotes, installCliExtensionSync, safeModeFromEnv, syncStoreExtensions } from "../ops/extensions";
import { withSession } from "../ops/session";
import type { Command, CommandContext } from "./types";
import { boolOpt, multiOpt, positional, PROJECT_OPTIONS, strOpt, table, usage, YES_OPTION } from "./util";

// `agentdoc ext …` — create, test and ship AgentDoc extensions (themes, MDX
// components, modules), and manage the ones installed on a project.
// Adapted from AgentCRM agent/commands/ext.ts. Local actions (new, check,
// preview, pack) need no project; install / list / enable / disable /
// uninstall / export act on one. Installing = running third-party code
// whenever the site is built or the admin opened: always a plan first,
// --yes to apply.

// Every build of this process (build, publish, serve, MCP) loads the
// project's enabled extensions first — the CLI renders what the admin renders.
installCliExtensionSync();

const TRUST_NOTE = "Installing runs this extension's code whenever the site is built (admin, CLI, CI) and in the admin of every user who opens it — admins included. Only install code from an author you trust.";
const KINDS = ["theme", "component", "module"] as const;
type Kind = (typeof KINDS)[number];

function nextLines(step: string): string[] {
  const m = /^(.*?)\s{2,}\((.*)\)$/.exec(step);
  return m ? [`  ${m[1]}`, `    (${m[2]})`] : [`  ${step}`];
}

function kb(n: number): string {
  return `${(n / 1024).toFixed(1)} KB`;
}

function kindOpt(value: string | undefined): Kind | undefined {
  if (value === undefined) return undefined;
  if (!(KINDS as readonly string[]).includes(value)) usage("--kind is theme, component or module.");
  return value as Kind;
}

async function scaffold({ io, options, positionals }: CommandContext) {
  const [, kind, id] = positionals;
  if (!(KINDS as readonly string[]).includes(kind ?? "")) usage("ext new needs theme, component or module, then an id.", "e.g. agentdoc ext new theme my-theme");
  if (!id) usage(`ext new ${kind} needs an id (lowercase, dashes), e.g. ext new ${kind} my-${kind}.`);
  const dir = resolve(strOpt(options, "into") ?? id);
  if (existsSync(dir) && readdirSync(dir).length > 0 && !boolOpt(options, "force")) {
    throw new CliError("dir-not-empty", `${dir} already exists and is not empty.`, "Pick another --into folder (or --force to write into it).", 2);
  }
  const { scaffoldExtension } = await import("../ops/extScaffold");
  const res = scaffoldExtension({ kind: kind as Kind, id, dir, name: strOpt(options, "name"), description: strOpt(options, "description"), author: strOpt(options, "author") });
  printResult(io, res, () => [`Created ${kind} "${id}" in ${dir}:`, ...res.files.map((f) => `  ${f}`), "", "Next:", ...res.next.flatMap(nextLines)].join("\n"));
}

async function check({ io, options, positionals }: CommandContext) {
  const target = positionals[1] ?? ".";
  const kind = kindOpt(strOpt(options, "kind"));
  const { readRawPackage } = await import("../ops/extPackage");
  const { checkExtension } = await import("../ops/extCheck");
  const raw = await readRawPackage(target);
  const report = await checkExtension(raw, { kind, callTools: !boolOpt(options, "no-call") });
  printResult(io, report, () => {
    const lines = [
      `${report.valid ? "PASS" : "FAIL"}  ${report.kind ?? "?"} ${report.id ?? "?"} ${report.version ?? ""} (apiVersion ${report.apiVersion ?? "?"}, host API ${report.hostApi.min} – ${report.hostApi.version}) — bundle ${kb(report.size.bundle)}${report.size.style ? `, style ${kb(report.size.style)}` : ""}${report.size.client ? `, client ${kb(report.size.client)}` : ""}`,
      ...report.errors.map((e) => `  error  [${e.code}] ${e.message}${e.hint ? `\n         → ${e.hint}` : ""}`),
      ...report.warnings.map((w) => `  warn   [${w.code}] ${w.message}${w.hint ? `\n         → ${w.hint}` : ""}`),
    ];
    const r = report.registered;
    if (r) {
      if (r.theme) lines.push(`  theme: ${r.theme}`);
      if (r.components.length) lines.push(`  MDX components: ${r.components.map((c) => `<${c}>`).join(", ")}`);
      if (r.filters.length || r.actions.length) lines.push(`  hooks: ${[...new Set([...r.filters, ...r.actions])].join(", ")}`);
      if (r.aiTools.length) lines.push(`  AI tools: ${r.aiTools.join(", ")}`);
      if (r.routes?.length) lines.push(`  admin routes: ${r.routes.join(", ")}`);
      if (r.settingsPage) lines.push(`  settings page: Settings → Extensions → ${report.name}`);
      for (const c of report.toolCalls ?? []) lines.push(`  call ${c.name}({}): ${c.ok ? "ok" : `failed — ${c.error}`}`);
    }
    if (report.demo) lines.push(`  demo site: ${report.demo.pages} page(s), ${report.demo.files} file(s), ${report.demo.warnings.length} warning(s)`);
    return lines.join("\n");
  });
  return report.valid ? 0 : 1;
}

async function preview({ io, options, positionals }: CommandContext) {
  const targets = positionals.slice(1);
  if (!targets.length) targets.push(".");
  const out = resolve(strOpt(options, "out") ?? "extension-preview");
  const { readPackage } = await import("../ops/extPackage");
  const packages: import("../../src/extensions/types").ExtensionPackage[] = [];
  for (const t of targets) packages.push((await readPackage(t)).pkg);
  const themes = packages.filter((p) => p.manifest.kind === "theme");
  if (themes.length > 1) usage("ext preview takes at most one theme (plus components and modules).");
  const { previewExtensions } = await import("../ops/extPreview");
  const res = await previewExtensions(packages, { out, screenshots: boolOpt(options, "screenshots"), colorScheme: strOpt(options, "color-scheme"), pages: multiOpt(options, "page") });
  printResult(io, res, () =>
    [
      `Rendered the demo site with ${packages.map((p) => p.manifest.id).join(", ")} into ${res.out} (${res.files} files, ${res.pages.length} pages).`,
      ...res.failed.map((f) => `  error: ${f.id} failed to load — ${f.error}`),
      ...res.warnings.map((w) => `  warning: ${w}`),
      ...(res.demoPage ? [`  components demo: ${res.demoPage}`] : []),
      ...(res.screenshots ? (res.screenshots.browser ? [...res.screenshots.shots.map((s) => `  screenshot ${s.page} (${s.viewport}): ${s.file}`), ...res.screenshots.errors.map((e) => `  screenshot error: ${e}`)] : ["  screenshots: no local Chrome / Chromium / Edge found (set CHROME_PATH)."]) : []),
      `Serve it: npx -y serve ${res.out}   (or open the HTML files)`,
    ].join("\n"),
  );
  return res.failed.length ? 1 : 0;
}

async function pack({ io, options, positionals }: CommandContext) {
  const target = positionals[1] ?? ".";
  const { readPackage } = await import("../ops/extPackage");
  const { raw, pkg } = await readPackage(target);
  if (raw.sourceType === "zip") usage("ext pack takes a project or an unpacked folder, not a .zip.");
  const { packExtension } = await import("../../src/extensions/package");
  const bytes = await packExtension(pkg);
  const out = resolve(strOpt(options, "out") ?? join(raw.source, `${pkg.manifest.id}-${pkg.manifest.version}.zip`));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
  const files = ["manifest.json", ...Object.keys(pkg.files)];
  printResult(io, { zip: out, bytes: bytes.length, id: pkg.manifest.id, kind: pkg.manifest.kind, version: pkg.manifest.version, files }, () => `Packed ${basename(out)} (${files.join(", ")}, ${kb(bytes.length)})`);
}

async function install({ io, options, positionals }: CommandContext) {
  const target = positional(positionals, 1, "ZIP or folder", "ext install <zip|dir> [--dir <project>] [--yes]");
  const { readPackage } = await import("../ops/extPackage");
  const { pkg, raw } = await readPackage(target);
  const apply = options.yes === true;
  const disabled = boolOpt(options, "disabled");
  // Load it in a throw-away project first (like `ext check`): a bundle that
  // doesn't load must not replace a working version on the real project.
  if (!boolOpt(options, "force")) {
    const { checkExtension } = await import("../ops/extCheck");
    const report = await checkExtension(raw, { callTools: false, demo: false });
    if (!report.valid) {
      throw new CliError("invalid-package", `The extension doesn't pass the check: ${report.errors.map((e) => e.message).join(" ")}`, `Nothing was installed. Run \`agentdoc ext check ${target}\` for the full report (--force installs it anyway).`);
    }
  }
  return withSession(io, options, { write: apply }, async (s) => {
    const ext = await import("../../src/ops/extensions");
    const existing = s.store.get("extensions", pkg.manifest.id) as { manifest?: { version: string }; enabled?: boolean } | undefined;
    const m = pkg.manifest;
    const size = (f?: string) => (f ? new TextEncoder().encode(f).length : 0);
    const plan = {
      id: m.id,
      kind: m.kind,
      name: m.name,
      version: m.version,
      apiVersion: m.apiVersion,
      description: m.description,
      author: m.author ?? null,
      homepage: m.homepage ?? null,
      mode: existing ? ("upgrade" as const) : ("install" as const),
      ...(existing?.manifest ? { from: existing.manifest.version, currentlyEnabled: !!existing.enabled } : {}),
      size: { bundle: size(pkg.files["bundle.js"]), style: size(pkg.files["style.css"]), client: size(pkg.files["client.js"]), ...(raw.zipBytes ? { zip: raw.zipBytes } : {}) },
      source: raw.source,
      warning: TRUST_NOTE,
    };
    if (!apply) {
      // Surfaces conflicts (kind change, permissions) before the user says yes.
      const { result } = await dryRun(s.ctx, (copy) => ext.installExtension(copy, pkg, disabled ? { enabled: false } : {}));
      const selectTheme = boolOpt(options, "select") && m.kind === "theme";
      return { needsConfirmation: true as const, plan: { ...plan, enabled: result.enabled, ...(selectTheme ? { selectTheme: true } : {}), warnings: selectTheme ? result.warnings.filter((w) => !w.startsWith("Theme installed but not selected")) : result.warnings } };
    }
    const result = await ext.installExtension({ ...s.ctx, log: undefined }, pkg, disabled ? { enabled: false } : {});
    let select: { theme: string; previous: string } | undefined;
    if (boolOpt(options, "select")) {
      if (m.kind !== "theme") usage("--select is for themes.");
      select = await ext.selectTheme(s.ctx, m.id);
      result.warnings = result.warnings.filter((w) => !w.startsWith("Theme installed but not selected"));
    }
    // Load it in this process: proves the bundle runs with the project.
    const report = await syncStoreExtensions(s.store, { force: true });
    const { getLoadedExtension } = await import("../../src/extensions/registry");
    const loaded = getLoadedExtension(m.id);
    for (const note of extensionNotes(report)) io.err(`note: ${note}`);
    return { ...result, author: m.author ?? null, ...(select ? { selected: true } : {}), load: loaded ? { status: loaded.status, ...(loaded.error ? { error: loaded.error } : {}) } : { status: result.enabled ? (safeModeFromEnv() ? "skipped" : "unknown") : "disabled" } };
  }, (r) =>
    r.needsConfirmation
      ? [
          `Would ${r.plan.mode} ${r.plan.kind} "${r.plan.name}" (${r.plan.id}) ${r.plan.mode === "upgrade" ? `${r.plan.from} → ` : ""}${r.plan.version}${r.plan.author ? ` by ${r.plan.author}` : ""}${r.plan.enabled ? "" : " (disabled)"}`,
          `  apiVersion ${r.plan.apiVersion}, bundle ${kb(r.plan.size.bundle)}${r.plan.size.client ? `, client.js ${kb(r.plan.size.client)} (runs on every page of the site)` : ""}`,
          ...r.plan.warnings.map((w) => `  note: ${w}`),
          `  ${r.plan.warning}`,
          "Nothing changed. Re-run with --yes to apply.",
        ].join("\n")
      : `${r.mode === "upgrade" ? `Upgraded ${r.id} ${r.previousVersion} → ${r.version}` : `Installed ${r.id} ${r.version}`} (${r.enabled ? "enabled" : "disabled"}${"selected" in r ? ", selected as the site theme" : ""}; load: ${r.load.status}${"error" in r.load ? ` — ${r.load.error}` : ""})${r.warnings.length ? `\n  ${r.warnings.join("\n  ")}` : ""}`);
}

export const extCommand: Command = {
  name: "ext",
  usage: "ext <new|check|preview|pack|install|list|enable|disable|uninstall|export> …",
  summary:
    "Extensions — themes (the published site's templates + CSS), MDX components (rendered at build time) and modules (publish hooks, admin settings page, AI tools), loaded at build time and in the admin, no rebuild of AgentDoc: new theme|component|module <id> scaffolds a project (Vite, typings), check <dir|zip> validates, loads it in a throw-away project and renders the demo site (exit 1 on errors), preview renders the demo site with it to a folder (+ screenshots with a local Chrome), pack builds the ZIP, install adds it to a project (plan first; installing runs code), list, enable / disable (--select a theme), uninstall, export.",
  subcommands: [
    { name: "new", usage: "ext new <theme|component|module> <id> [--into <path>] [--name <name>] [--description <text>] [--author <name>] [--force]", summary: "Scaffold a standalone extension project (package.json pinned to this CLI, vite.config.ts, tsconfig + runtime typings, src/index.tsx, src/style.css, README).", writes: true },
    { name: "check", usage: "ext check [<dir|zip>] [--kind theme|component|module] [--no-call]", summary: "Validate manifest, ids, apiVersion, sizes, imports; load the bundle in a throw-away project, report the theme / MDX components / hooks / AI tools / settings page it registers, smoke-call its AI tools and render the demo site." },
    { name: "preview", usage: "ext preview [<dir|zip>…] [--out <folder>] [--screenshots] [--color-scheme light|dark] [--page <path>]", summary: "Render the starter demo site with one theme and any components / modules into a folder (default ./extension-preview); --screenshots captures desktop + mobile PNGs with a local Chrome.", writes: true },
    { name: "pack", usage: "ext pack [<dir>] [--out <file.zip>]", summary: "ZIP manifest.json + bundle.js (+ style.css, client.js) for Settings → Extensions or `ext install`.", writes: true },
    { name: "install", usage: "ext install <zip|dir> [--dir <project> | --site <alias>] [--disabled] [--select] [--force] [--yes]", summary: "Install or upgrade an extension on a project (the bundle is first loaded in a throw-away project; --force skips it). Prints the plan (id, version, author, upgrade, size) unless --yes. --select makes a theme the site theme.", writes: true, destructive: true },
    { name: "list", usage: "ext list [--kind theme|component|module]", summary: "Installed extensions with version, enabled state, selected theme and load status in this process." },
    { name: "enable", usage: "ext enable <id> [--select] [--yes]", summary: "Enable an installed extension; --select also makes a theme the site theme (plan unless --yes).", writes: true },
    { name: "disable", usage: "ext disable <id> [--yes]", summary: "Disable it without uninstalling (plan unless --yes).", writes: true },
    { name: "uninstall", usage: "ext uninstall <id> [--yes]", summary: "Remove an extension (a module's configuration is kept). Plan unless --yes.", writes: true, destructive: true },
    { name: "export", usage: "ext export <id> [--out <file.zip>]", summary: "Download an installed extension as its ZIP." },
  ],
  options: [
    ...PROJECT_OPTIONS,
    YES_OPTION,
    { name: "into", type: "string", description: "new: target folder (default: ./<id>)." },
    { name: "name", type: "string", description: "new: display name." },
    { name: "description", type: "string", description: "new: one-sentence description." },
    { name: "author", type: "string", description: "new: author shown in the install plan and Settings → Extensions." },
    { name: "force", type: "boolean", description: "new: write into a non-empty folder. install: skip the trial load (ext check)." },
    { name: "kind", type: "string", description: "check: expected kind. list: only themes, components or modules." },
    { name: "no-call", type: "boolean", description: "check: don't smoke-call the AI tools on the demo project." },
    { name: "out", type: "string", description: "preview: output folder (default ./extension-preview). pack / export: ZIP path (default: <dir>/<id>-<version>.zip, ./<id>-<version>.zip)." },
    { name: "screenshots", type: "boolean", description: "preview: capture desktop and mobile screenshots with a local Chrome / Chromium / Edge (CHROME_PATH) into <out>/.screenshots." },
    { name: "color-scheme", type: "string", description: "preview: light (default) or dark for the screenshots." },
    { name: "page", type: "string", multiple: true, description: "preview: site path(s) to screenshot (default: the docs home and the components demo page)." },
    { name: "disabled", type: "boolean", description: "install: install it disabled." },
    { name: "select", type: "boolean", description: "install / enable: make this theme the site theme (site config theme.id)." },
  ],
  async run(ctx) {
    const { io, options, positionals } = ctx;
    const [action] = positionals;
    const apply = options.yes === true;
    switch (action) {
      case "new":
        return scaffold(ctx);
      case "check":
        return check(ctx);
      case "preview":
        return preview(ctx);
      case "pack":
        return pack(ctx);
      case "install":
        return install(ctx);
      case "list": {
        const kind = kindOpt(strOpt(options, "kind"));
        return withSession(io, options, {}, async (s) => {
          const { listExtensions } = await import("../../src/ops/extensions");
          const report = await syncStoreExtensions(s.store);
          for (const note of extensionNotes(report)) io.err(`note: ${note}`);
          const { getLoadedExtension } = await import("../../src/extensions/registry");
          return listExtensions(s.ctx, kind ? { kind } : {}).map((e) => {
            const st = getLoadedExtension(e.id);
            return { ...e, load: safeModeFromEnv() ? "skipped" : (st?.status ?? (e.enabled ? "not loaded" : "disabled")), ...(st?.error ? { loadError: st.error } : {}) };
          });
        }, (rows) => (rows.length ? table(rows.map((r) => ({ ...r, enabled: r.enabled ? "yes" : "no", selected: r.selected ? "yes" : "" })), ["id", "kind", "name", "version", "enabled", "selected", "load", "author"]) : "No extension installed. Create one with `agentdoc ext new theme|component|module <id>`."));
      }
      case "enable":
      case "disable": {
        const id = positional(positionals, 1, "extension id", `ext ${action} <id> [--yes]`);
        const enabled = action === "enable";
        const select = boolOpt(options, "select");
        if (select && !enabled) usage("--select goes with ext enable.");
        return withSession(io, options, { write: apply }, async (s) => {
          const ext = await import("../../src/ops/extensions");
          const before = ext.getExtension(s.ctx, id);
          if (select && before.kind !== "theme") usage(`--select is for themes; ${id} is a ${before.kind}.`);
          if (!apply) {
            await dryRun(s.ctx, async (copy) => {
              await ext.setExtensionEnabled(copy, id, enabled);
              if (select) await ext.selectTheme(copy, id);
            });
            return { needsConfirmation: true as const, plan: { id, kind: before.kind, from: before.enabled, to: enabled, ...(select ? { selectTheme: true } : {}), ...(before.selected && !enabled ? { note: "This is the site theme: builds fall back to the default theme until you enable it again or select another." } : {}) } };
          }
          const summary = await ext.setExtensionEnabled(s.ctx, id, enabled);
          if (select) await ext.selectTheme(s.ctx, id);
          return select ? ext.getExtension(s.ctx, id) : summary;
        }, (r) => ("needsConfirmation" in r ? [`Would ${action} ${id}${r.plan.selectTheme ? " and make it the site theme" : ""}.`, ...("note" in r.plan && r.plan.note ? [`  note: ${r.plan.note}`] : []), "Nothing changed. Re-run with --yes to apply."].join("\n") : `${r.id} is now ${r.enabled ? "enabled" : "disabled"}${r.selected ? " (site theme)" : ""}.`));
      }
      case "uninstall": {
        const id = positional(positionals, 1, "extension id", "ext uninstall <id> [--yes]");
        return withSession(io, options, { write: apply }, async (s) => {
          const ext = await import("../../src/ops/extensions");
          const summary = ext.getExtension(s.ctx, id);
          if (!apply) {
            await dryRun(s.ctx, (copy) => ext.uninstallExtension(copy, id));
            return { needsConfirmation: true as const, plan: { id, kind: summary.kind, name: summary.name, version: summary.version, enabled: summary.enabled, note: summary.selected ? "This is the site theme: builds fall back to the default theme (select another with `ext enable <id> --select`)." : summary.kind === "module" ? "The module configuration is kept; re-installing restores it." : null } };
          }
          const res = await ext.uninstallExtension(s.ctx, id);
          await syncStoreExtensions(s.store);
          return { ...res, name: summary.name, version: summary.version };
        }, (r) => (r.needsConfirmation ? [`Would uninstall ${r.plan.kind} "${r.plan.name}" ${r.plan.version}.`, ...(r.plan.note ? [`  note: ${r.plan.note}`] : []), "Nothing changed. Re-run with --yes to apply."].join("\n") : `Uninstalled ${r.id} ${r.version}.`));
      }
      case "export": {
        const id = positional(positionals, 1, "extension id", "ext export <id> [--out <file.zip>]");
        return withSession(io, options, {}, async (s) => {
          const { getExtensionPackage } = await import("../../src/ops/extensions");
          const { packExtension } = await import("../../src/extensions/package");
          const pkg = getExtensionPackage(s.ctx, id);
          const bytes = await packExtension(pkg);
          const out = resolve(strOpt(options, "out") ?? `${id}-${pkg.manifest.version}.zip`);
          mkdirSync(dirname(out), { recursive: true });
          writeFileSync(out, bytes);
          return { id, version: pkg.manifest.version, zip: out, bytes: bytes.length };
        }, (r) => `Wrote ${r.zip} (${kb(r.bytes)})`);
      }
      default:
        usage(action ? `Unknown ext action "${action}".` : "ext needs an action.", "Actions: new, check, preview, pack, install, list, enable, disable, uninstall, export.");
    }
  },
};
