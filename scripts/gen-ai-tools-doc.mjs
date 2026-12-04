#!/usr/bin/env node
// Regenerates the "## Tools" section of website/docs/reference/ai-tools.md
// from the AI tool catalog (`agentdoc tools list --json` of the built CLI,
// i.e. src/ai/tools.ts). The text above "## Tools" is hand-written and kept.
//
//   node scripts/gen-ai-tools-doc.mjs           write the page
//   node scripts/gen-ai-tools-doc.mjs --check   exit 1 when the page is stale (CI)

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const page = resolve(root, "website/docs/reference/ai-tools.md");
const check = process.argv.includes("--check");

// The catalog of the core only: extensions are never loaded here (no project).
const out = execFileSync(process.execPath, [resolve(root, "dist/agent/agentdoc.mjs"), "tools", "list", "--json"], { encoding: "utf8", env: { ...process.env, AGENTDOC_SAFE: "1" } });
const tools = JSON.parse(out.trim().split("\n").at(-1)).data.tools;

// Prose safe for Markdown / the linter: JSX-like tags and JSON examples
// become inline code, table pipes are escaped.
function prose(text, inTable = false) {
  let s = "";
  for (let i = 0; i < text.length; ) {
    if (text.startsWith('{ "', i)) {
      let depth = 0;
      let j = i;
      for (; j < text.length; j++) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}" && --depth === 0) break;
      }
      s += "`" + text.slice(i, j + 1) + "`";
      i = j + 1;
      continue;
    }
    const tag = /^(?:<!--[\s\S]*?-->|<\/?[A-Za-z][^<>]*>)/.exec(text.slice(i));
    if (tag) {
      s += "`" + tag[0] + "`";
      i += tag[0].length;
      continue;
    }
    if (text.startsWith("```mermaid", i)) {
      s += "`mermaid` code";
      i += "```mermaid".length;
      continue;
    }
    s += text[i++];
  }
  return inTable ? s.replace(/\|/g, "\\|").replace(/\n/g, " ") : s;
}

function typeOf(p) {
  if (Array.isArray(p.enum)) return p.enum.map((v) => JSON.stringify(v)).join(" \\| ");
  if (p.type === "array") return `${p.items?.type ?? "any"}[]`;
  return Array.isArray(p.type) ? p.type.join(" \\| ") : p.type ?? "any";
}

const sections = tools.map((t) => {
  const props = Object.entries(t.inputSchema?.properties ?? {});
  const required = new Set(t.inputSchema?.required ?? []);
  const lines = [`### ${t.name}`, "", `${t.mutating ? "**Writes.** " : ""}${prose(t.description)}`, ""];
  if (!props.length) lines.push("No input.");
  else {
    lines.push("| Input | Type | Required | Description |", "| --- | --- | --- | --- |");
    for (const [name, p] of props) lines.push(`| \`${name}\` | ${typeOf(p)} | ${required.has(name) ? "yes" : ""} | ${prose(p.description ?? "", true)} |`);
  }
  return lines.join("\n");
});

const current = readFileSync(page, "utf8");
const head = current.slice(0, current.indexOf("## Tools"));
const next = `${head}## Tools\n\n${sections.join("\n\n")}\n`;
if (check) {
  if (next !== current) {
    console.error("[ai-tools] website/docs/reference/ai-tools.md is stale: run `node scripts/gen-ai-tools-doc.mjs` (after `npm run build`).");
    process.exit(1);
  }
  console.log(`[ai-tools] ${tools.length} tools, page up to date`);
} else {
  writeFileSync(page, next);
  console.log(`[ai-tools] wrote ${tools.length} tools to website/docs/reference/ai-tools.md`);
}
