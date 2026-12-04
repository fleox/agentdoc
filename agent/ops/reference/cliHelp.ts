import { cleanDir, prose, slugify, table, type GeneratedDoc, type GeneratedReference } from "./types";

// A CLI's machine-readable help (the `help --json` shape of agentdoc /
// agentcrm / agentcms: { name, version, commands: [{ name, summary,
// usage, options, subcommands }], globalOptions }) → one page per command
// plus an index. Accepts the CLI's whole JSON answer ({ ok, data }) too.

interface HelpOption {
  name: string;
  type?: string;
  description?: string;
  default?: unknown;
  multiple?: boolean;
}

interface HelpCommand {
  name: string;
  summary?: string;
  usage?: string;
  options?: HelpOption[];
  subcommands?: { name: string; usage?: string; summary?: string; writes?: boolean; destructive?: boolean }[];
}

export interface CliHelp {
  name: string;
  version?: string;
  commands: HelpCommand[];
  globalOptions?: HelpOption[];
}

export function parseCliHelp(input: unknown): CliHelp {
  let v = input as Record<string, unknown>;
  if (v && typeof v === "object" && "ok" in v && "data" in v) v = v.data as Record<string, unknown>;
  if (!v || typeof v !== "object" || !Array.isArray(v.commands)) throw new Error('Not a CLI help document: expected { name, commands: [...] } (the output of `<cli> help --json`).');
  const commands = (v.commands as unknown[]).filter((c): c is HelpCommand => !!c && typeof c === "object" && typeof (c as HelpCommand).name === "string");
  return { name: typeof v.name === "string" && v.name ? v.name : "cli", version: typeof v.version === "string" ? v.version : undefined, commands, globalOptions: Array.isArray(v.globalOptions) ? (v.globalOptions as HelpOption[]) : [] };
}

function optionsTable(options: HelpOption[] | undefined): string {
  return table(
    ["Option", "Value", "Description"],
    (options ?? []).map((o) => [`\`--${o.name}\``, o.type === "boolean" ? "" : `${o.type ?? "string"}${o.multiple ? " (repeatable)" : ""}${o.default !== undefined ? `, default \`${String(o.default)}\`` : ""}`, prose(o.description)]),
  );
}

// One short sentence for the front matter description (search snippets).
export function shortDescription(summary: string, max = 160): string {
  const first = summary.split(/(?<=\.)\s/)[0].trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const at = Math.max(cut.lastIndexOf(": "), cut.lastIndexOf(" — "), cut.lastIndexOf("; "));
  if (at > 40) return `${cut.slice(0, at).trim()}.`;
  return `${cut.slice(0, cut.lastIndexOf(" ")).trim()}…`;
}

export interface CliHelpOptions {
  into: string;
  label?: string;
  position?: number;
}

export function cliHelpToReference(input: unknown, opts: CliHelpOptions): GeneratedReference {
  const help = parseCliHelp(input);
  const into = cleanDir(opts.into);
  const prefix = into ? `${into}/` : "";
  const name = help.name;
  const fileOf = (c: HelpCommand) => `${slugify(c.name)}.md`;
  const docs: GeneratedDoc[] = [];
  docs.push({
    path: `${prefix}index.md`,
    title: `${name} CLI`,
    description: `Every command of the ${name} command line${help.version ? ` (${help.version})` : ""}.`,
    sidebarPosition: 0,
    body: [
      `Run \`${name} help <command>\` for the same information in a terminal, and add \`--json\` to any command for one machine-readable JSON object.`,
      "",
      "## Commands",
      "",
      table(["Command", "Summary"], help.commands.map((c) => [`[\`${c.name}\`](./${fileOf(c)})`, prose(c.summary)])),
      "",
      ...(help.globalOptions?.length ? ["## Global options", "", optionsTable(help.globalOptions), ""] : []),
    ].join("\n"),
  });
  help.commands.forEach((c, i) => {
    const subs = c.subcommands ?? [];
    docs.push({
      path: `${prefix}${fileOf(c)}`,
      title: `${name} ${c.name}`,
      description: shortDescription(prose(c.summary)) || `The ${c.name} command.`,
      sidebarPosition: i + 1,
      frontMatter: { sidebar_label: c.name },
      body: [
        prose(c.summary),
        "",
        "```bash",
        `${name} ${c.usage ?? c.name}`,
        "```",
        "",
        ...(subs.length
          ? [
              "## Actions",
              "",
              table(["Action", "Summary", "Writes"], subs.map((s) => [`[\`${s.name}\`](#${slugify(`${c.name}-${s.name}`)})`, prose(s.summary), s.destructive ? "yes (plan unless --yes)" : s.writes ? "yes" : ""])),
              "",
              ...subs.flatMap((s) => [`### ${c.name} ${s.name} {#${slugify(`${c.name}-${s.name}`)}}`, "", prose(s.summary), "", "```bash", `${name} ${s.usage ?? `${c.name} ${s.name}`}`, "```", ""]),
            ]
          : []),
        ...(c.options?.length ? ["## Options", "", optionsTable(c.options), ""] : []),
      ].join("\n"),
    });
  });
  return { kind: "cli-help", source: name, into, category: { label: opts.label ?? `${name} CLI`, position: opts.position, description: `Generated from \`${name} help --json\`.` }, docs };
}
