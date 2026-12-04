import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { CliError, printResult, type Io } from "../output";
import type { OptionValue } from "./types";

// Option parsing shared by the commands.

// Writes an --out file (parent folders created) and returns its absolute path.
export function writeOutFile(path: string, data: string | Uint8Array): string {
  const abs = resolve(path);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, data);
  return abs;
}

export function usage(message: string, hint?: string): never {
  throw new CliError("usage", message, hint, 2);
}

export function strOpt(options: Record<string, OptionValue>, name: string): string | undefined {
  const v = options[name];
  if (Array.isArray(v)) return v.at(-1);
  return typeof v === "string" ? v : undefined;
}

export function requireStr(options: Record<string, OptionValue>, name: string, hint?: string): string {
  const v = strOpt(options, name);
  if (!v || !v.trim()) usage(`--${name} is required.`, hint);
  return v.trim();
}

export function listOpt(options: Record<string, OptionValue>, name: string): string[] | undefined {
  const v = options[name];
  if (v === undefined || v === false) return undefined;
  const all = Array.isArray(v) ? v : [String(v)];
  return all.flatMap((s) => s.split(",")).map((s) => s.trim()).filter(Boolean);
}

export function multiOpt(options: Record<string, OptionValue>, name: string): string[] {
  const v = options[name];
  if (v === undefined || v === false) return [];
  return Array.isArray(v) ? v : [String(v)];
}

export function numOpt(options: Record<string, OptionValue>, name: string): number | undefined {
  const v = strOpt(options, name);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) usage(`--${name} must be a number, got "${v}".`);
  return n;
}

export function boolOpt(options: Record<string, OptionValue>, name: string): boolean {
  return options[name] === true;
}

// `--x value`, `--x @file` (file contents) or `--x -` (stdin).
export function readTextValue(value: string, name: string): string {
  if (value === "-") return readFileSync(0, "utf8");
  if (value.startsWith("@")) {
    const file = value.slice(1);
    if (!existsSync(file)) usage(`--${name}: ${file} does not exist.`);
    return readFileSync(file, "utf8");
  }
  return value;
}

export function jsonOpt(options: Record<string, OptionValue>, name: string): unknown {
  const v = strOpt(options, name);
  if (v === undefined) return undefined;
  const text = readTextValue(v, name);
  try {
    return JSON.parse(text);
  } catch (err) {
    usage(`--${name} is not valid JSON: ${(err as Error).message}`, `Example: --${name} '{"name":"Acme"}' or --${name} @file.json`);
  }
}

export function jsonObjectOpt(options: Record<string, OptionValue>, name: string): Record<string, unknown> | undefined {
  const v = jsonOpt(options, name);
  if (v === undefined) return undefined;
  if (!v || typeof v !== "object" || Array.isArray(v)) usage(`--${name} must be a JSON object.`);
  return v as Record<string, unknown>;
}

// "42" → 42, "true" → true, "null" → null, '["a","b"]' → array; anything
// that doesn't round-trip ("00123", "+33…", "2024-01-01") stays a string.
export function parseScalar(raw: string): unknown {
  const t = raw.trim();
  if (t === "") return "";
  try {
    const v = JSON.parse(t) as unknown;
    if (typeof v === "string") return v;
    if (typeof v === "number" && String(v) !== t) return raw;
    return v;
  } catch {
    return raw;
  }
}

// --set key=value (repeated) merged over --fields JSON.
export function fieldsInput(options: Record<string, OptionValue>, jsonName = "fields"): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(jsonObjectOpt(options, jsonName) ?? {}) };
  for (const pair of multiOpt(options, "set")) {
    const i = pair.indexOf("=");
    if (i <= 0) usage(`--set expects key=value, got "${pair}".`, 'e.g. --set title="Getting started" --set sidebar_position=2');
    out[pair.slice(0, i).trim()] = parseScalar(pair.slice(i + 1));
  }
  return out;
}

// Last line of every human plan (the --json answer carries needsConfirmation).
export const PLAN_FOOTER = "Nothing changed. Re-run with --yes to apply.";

// Destructive commands: without --yes, print the plan and write nothing.
export function confirmOrPlan(io: Io, options: Record<string, OptionValue>, plan: unknown, human: () => string): boolean {
  if (options.yes === true) return true;
  printResult(io, { needsConfirmation: true, plan }, () => `${human()}\n${PLAN_FOOTER}`);
  return false;
}

export function positional(positionals: string[], index: number, what: string, usageLine: string): string {
  const v = positionals[index];
  if (!v) usage(`Missing ${what}.`, `Usage: agentdoc ${usageLine}`);
  return v;
}

export interface TableOptions {
  // Columns whose cells are right-aligned (numbers, amounts).
  right?: string[];
  // Maximum line width; the widest columns shrink (with an ellipsis) to fit.
  // Default: the terminal width when stdout is a TTY, else no limit.
  maxWidth?: number;
}

const MIN_COL = 4;

function terminalWidth(): number | undefined {
  return process.stdout.isTTY && process.stdout.columns ? process.stdout.columns : undefined;
}

// Column widths shrunk until the line (columns joined by two spaces) fits
// `maxWidth`: the widest column loses a character at a time (the last one
// on ties), never below MIN_COL. Columns listed in `keep` (ids people copy)
// shrink only once nothing else can.
export function fitWidths(widths: number[], maxWidth: number | undefined, keep: number[] = []): number[] {
  const out = [...widths];
  if (!maxWidth) return out;
  const total = () => out.reduce((a, w) => a + w, 0) + 2 * Math.max(0, out.length - 1);
  const pick = (allowKept: boolean) => {
    let i = -1;
    for (let j = 0; j < out.length; j++) if (out[j] > MIN_COL && (allowKept || !keep.includes(j)) && (i < 0 || out[j] >= out[i])) i = j;
    return i;
  };
  while (total() > maxWidth) {
    const i = pick(false) >= 0 ? pick(false) : pick(true);
    if (i < 0) break;
    out[i]--;
  }
  return out;
}

// Widest a text column gets (with an ellipsis); the first column — the id /
// ref people copy — is never capped.
const MAX_CELL = 60;

export function table(rows: Record<string, unknown>[], columns: string[], opts: TableOptions = {}): string {
  if (!rows.length) return "(none)";
  const cell = (v: unknown) => (v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)).replace(/\s+/g, " ");
  const natural = columns.map((c, i) => Math.min(Math.max(c.length, ...rows.map((r) => cell(r[c]).length)), i === 0 ? Infinity : MAX_CELL));
  const keep = columns.flatMap((c, i) => (i === 0 || c === "id" ? [i] : []));
  const widths = fitWidths(natural, opts.maxWidth ?? terminalWidth(), keep);
  const right = new Set(opts.right ?? []);
  const clip = (v: string, w: number) => (v.length > w ? `${v.slice(0, Math.max(0, w - 1))}…` : v);
  const line = (vals: string[], align = true) =>
    vals
      .map((v, i) => {
        const t = clip(v, widths[i]);
        return align && right.has(columns[i]) ? t.padStart(widths[i]) : t.padEnd(widths[i]);
      })
      .join("  ")
      .trimEnd();
  return [line(columns), line(widths.map((w) => "-".repeat(w)), false), ...rows.map((r) => line(columns.map((c) => cell(r[c]))))].join("\n");
}

/** A value pasted into a suggested command line (quoted when needed). */
export function shellArg(value: string): string {
  return /^[\w@%+=:,./~-]+$/.test(value) ? value : `'${value.replace(/'/g, "'\\''")}'`;
}

export interface LintIssueLike {
  severity: string;
  rule: string;
  file?: string;
  line?: number;
  message: string;
  fix?: { description: string };
}

/** Lint issues grouped by file (eslint style), errors first within a file. */
export function formatLintIssues(issues: LintIssueLike[]): string[] {
  const order: Record<string, number> = { error: 0, warning: 1, info: 2 };
  const byFile = new Map<string, LintIssueLike[]>();
  for (const i of issues) {
    const key = i.file ?? "(project)";
    byFile.set(key, [...(byFile.get(key) ?? []), i]);
  }
  const out: string[] = [];
  for (const [file, list] of byFile) {
    out.push(file);
    const sorted = [...list].sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3) || (a.line ?? 0) - (b.line ?? 0));
    const loc = (i: LintIssueLike) => (i.line ? String(i.line) : "");
    const locW = Math.max(0, ...sorted.map((i) => loc(i).length));
    const ruleW = Math.max(...sorted.map((i) => i.rule.length));
    for (const i of sorted) {
      const lead = `  ${locW ? `${loc(i).padStart(locW)}  ` : ""}${i.severity.padEnd(7)}  `;
      out.push(`${lead}${i.rule.padEnd(ruleW)}  ${i.message}`);
      if (i.fix) out.push(`${" ".repeat(lead.length + ruleW + 2)}fix: ${i.fix.description}`);
    }
    out.push("");
  }
  return out;
}

export const SITE_OPTION = { name: "site", type: "string" as const, description: "Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`)." };
export const DIR_OPTION = { name: "dir", type: "string" as const, description: "Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site." };
export const VERSION_OPTION = { name: "version", type: "string" as const, description: 'Docs version ("current" = the working copy, default).' };
export const LOCALE_OPTION = { name: "locale", type: "string" as const, description: "Locale code (default: the site's default locale)." };
// Options every project command takes.
export const PROJECT_OPTIONS = [SITE_OPTION, DIR_OPTION, { name: "as", type: "string" as const, description: "Act as this user (email or id) instead of the site's user." }];
export const AS_OPTION = { name: "as", type: "string" as const, description: "Act as this user (email or id) instead of the site's user." };
export const YES_OPTION = { name: "yes", type: "boolean" as const, description: "Apply — only after the user confirmed the plan." };

// --version / --locale → DocRefOptions.
export function refOpts(options: Record<string, OptionValue>): { version?: string; locale?: string } {
  const version = strOpt(options, "version");
  const locale = strOpt(options, "locale");
  return { ...(version ? { version } : {}), ...(locale ? { locale } : {}) };
}

// --body <text|@file|-> (undefined when absent).
export function bodyOpt(options: Record<string, OptionValue>, name = "body"): string | undefined {
  const v = strOpt(options, name);
  return v === undefined ? undefined : readTextValue(v, name);
}

// --front-matter <json|@file> merged with --set key=value.
export function frontMatterOpt(options: Record<string, OptionValue>): Record<string, unknown> | undefined {
  const fm = fieldsInput(options, "front-matter");
  return Object.keys(fm).length ? fm : undefined;
}

// "a.b.c" = v → { a: { b: { c: v } } }
export function dotPatch(entries: [string, unknown][]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [path, value] of entries) {
    const keys = path.split(".").filter(Boolean);
    let cur = out;
    keys.forEach((k, i) => {
      if (i === keys.length - 1) cur[k] = value;
      else cur = (cur[k] && typeof cur[k] === "object" ? cur[k] : (cur[k] = {})) as Record<string, unknown>;
    });
  }
  return out;
}

export const FRONT_MATTER_OPTIONS = [
  { name: "front-matter", type: "string" as const, description: "Front matter as JSON or @file.json (patch on update; null removes a key)." },
  { name: "set", type: "string" as const, multiple: true, description: "One front matter key: --set title=\"Install\" --set sidebar_position=2 (repeatable)." },
  { name: "body", type: "string" as const, description: "Markdown body: text, @file.md or - (stdin). Without the front matter block." },
];
