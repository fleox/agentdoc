// Every command the CLI exposes. `help --json` lists them (with their
// subcommands and options), and scripts/check-skills.mjs fails the build
// when a skill mentions a command or subcommand that is not here — keep
// skills and commands in sync.
//
// TODO(contract): install, doctor, deploy-admin, docs / publish / lint
// commands, tools and mcp come back once src/ops/ and src/ai/tools.ts land
// (AgentCRM originals: agent/commands/{install,doctor,deployAdmin,tools}.ts,
// agent/mcp/server.ts, agent/ops/{session,install,plan,dryRun}.ts).
import { printResult } from "../output";
import { readVersionInfo } from "../paths";
import { credentialsCommand } from "./credentials";
import { statusCommand, versionCommand } from "./meta";
import { serveCommand } from "./serve";
import { siteCommand } from "./site";
import type { Command, CommandOption } from "./types";

export const GLOBAL_OPTIONS: CommandOption[] = [
  { name: "json", type: "boolean", description: "Print one JSON object on stdout: { ok, data } or { ok: false, error: { code, message, hint } }." },
  { name: "help", type: "boolean", description: "Show the command's usage and options instead of running it." },
  { name: "safe", type: "boolean", description: "Safe mode: don't load the site's extensions (plugins / themes) in this run (also AGENTDOC_SAFE=1)." },
];

const helpCommand: Command = {
  name: "help",
  usage: "help [<command>]",
  summary: "List commands with their subcommands and options (--json gives a machine-readable list).",
  options: [],
  async run({ io, positionals }) {
    const wanted = positionals[0];
    const list = wanted ? COMMANDS.filter((c) => c.name === wanted) : COMMANDS;
    if (wanted && !list.length) {
      const { CliError } = await import("../output");
      throw new CliError("unknown-command", `Unknown command "${wanted}".`, `Available: ${COMMANDS.map((c) => c.name).join(", ")}.`, 2);
    }
    const { version } = readVersionInfo();
    const data = {
      name: "agentdoc",
      version,
      globalOptions: GLOBAL_OPTIONS,
      commands: list.map(({ name, summary, usage, options, subcommands }) => ({ name, summary, usage, options, ...(subcommands ? { subcommands } : {}) })),
    };
    printResult(io, data, () =>
      [
        `agentdoc ${version} — the static documentation platform your AI agent can write and maintain (Docusaurus-compatible).`,
        "",
        "Usage: agentdoc <command> [options] [--json]",
        "",
        ...list.flatMap((c) => [
          `  ${c.usage}`,
          `      ${c.summary}`,
          ...(wanted ? (c.subcommands ?? []).map((s) => `      · ${s.usage}\n          ${s.summary}`) : []),
          ...(wanted ? c.options.map((o) => `      --${o.name}${o.type === "string" ? " <value>" : ""}  ${o.description}`) : []),
        ]),
        "",
        "Global options:",
        ...GLOBAL_OPTIONS.map((o) => `  --${o.name}  ${o.description}`),
        ...(wanted ? [] : ["", "`agentdoc help <command>` shows a command's actions and options."]),
      ].join("\n"),
    );
  },
};

export const COMMANDS: Command[] = [
  helpCommand,
  versionCommand,
  statusCommand,
  credentialsCommand,
  siteCommand,
  serveCommand,
];

export function findCommand(name: string): Command | undefined {
  return COMMANDS.find((c) => c.name === name);
}
