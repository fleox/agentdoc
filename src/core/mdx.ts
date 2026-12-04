// Safe MDX subset (CLAUDE.md hard rule 6): the components the publisher
// renders (src/publish/components/) and a scanner for everything else —
// `import` / `export` lines, unknown JSX components, `{expressions}` and
// HTML expression attributes (`style={{…}}`) are left inert (or dropped) by
// the renderer and reported by lint (`unsupported-mdx`). Pure.

import { lineStarts, lineOfOffset, maskCode, fencedLines } from "./markdownScan";

/** JSX components rendered by the publisher. Anything else is inert. */
export const SAFE_MDX_COMPONENTS = ["Tabs", "TabItem", "Details", "details", "summary", "Admonition", "DocCardList", "CodeBlock", "Highlight", "Mermaid"] as const;

export type SafeMdxComponent = (typeof SAFE_MDX_COMPONENTS)[number];

const SAFE = new Set<string>(SAFE_MDX_COMPONENTS);

export function isSafeMdxComponent(name: string): boolean {
  return SAFE.has(name);
}

export interface MdxIssue {
  kind: "import" | "export" | "component" | "expression";
  name?: string;
  line: number; // 1-based within the body
  message: string;
}

/** Imports of the safe components themselves ("@theme/Tabs") are harmless and not reported. */
function isSafeImport(line: string): boolean {
  const m = /from\s+["']@theme\/([\w-]+)["']/.exec(line);
  return !!m && SAFE.has(m[1]);
}

/**
 * Whether a file is parsed as MDX by Docusaurus (`markdown.format`: "mdx" —
 * the default — for every file, "detect" for .mdx only, "md" never): only
 * there are `{…}` expressions JSX rather than text.
 */
export function isMdxParsed(file: string, markdownFormat: unknown): boolean {
  return /\.mdx$/i.test(file) || (markdownFormat !== "md" && markdownFormat !== "detect");
}

const depthOf = (line: string) => [...line].reduce((d, c) => d + ("{([".includes(c) ? 1 : "})]".includes(c) ? -1 : 0), 0);

export function scanUnsupportedMdx(body: string, opts: { expressions?: boolean } = {}): MdxIssue[] {
  const issues: MdxIssue[] = [];
  const lines = body.split("\n");
  const fenced = fencedLines(lines);
  const esm = new Array<boolean>(lines.length).fill(false);
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const line = lines[i];
    const m = /^(import|export)\s/.exec(line);
    if (!m) continue;
    // The statement's continuation lines (a multi-line `export const X = (…)`).
    esm[i] = true;
    for (let depth = depthOf(line), j = i + 1; depth > 0 && j < lines.length; j++) {
      esm[j] = true;
      depth += depthOf(lines[j]);
    }
    if (m[1] === "import" && isSafeImport(line)) continue;
    issues.push({
      kind: m[1] as "import" | "export",
      line: i + 1,
      message: `MDX ${m[1]} is not executed by AgentDoc: "${line.trim().slice(0, 80)}".`,
    });
  }
  const masked = maskCode(body);
  const starts = lineStarts(body);
  const seen = new Set<string>();
  for (const tag of masked.matchAll(/<\/?([A-Z][\w]*(?:\.[\w]+)*)\b/g)) {
    if (tag[0].startsWith("</")) continue;
    const name = tag[1];
    if (SAFE.has(name)) continue;
    const line = lineOfOffset(starts, tag.index ?? 0);
    const key = `${name}:${line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ kind: "component", name, line, message: `<${name}> is not a supported component; it is rendered as inert text.` });
  }
  if (opts.expressions !== false) {
    const maskedLines = masked.split("\n");
    for (let i = 0; i < maskedLines.length; i++) {
      if (esm[i] || fenced[i]) continue;
      let text = maskedLines[i].replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
      if (/^\s*#{1,6}\s/.test(text)) text = text.replace(/\s*\{#[^}\s]+\}\s*$/, "");
      for (const a of text.matchAll(/<([a-z][\w-]*)\b[^<>]*?\s([\w:-]+)=\{(?!\s*(?:"[^"]*"|'[^']*'|\d+(?:\.\d+)?)\s*\})/g)) {
        issues.push({ kind: "expression", name: a[1], line: i + 1, message: `<${a[1]} ${a[2]}={…}>: JSX expression attributes are not evaluated; the attribute is dropped.` });
      }
      const outsideTags = text.replace(/<\/?[A-Za-z][^<>]*>/g, (t) => " ".repeat(t.length));
      for (const e of outsideTags.matchAll(/\{(?:[^{}]|\{[^{}]*\})*\}/g)) {
        // Same offsets in the original line (the mask keeps lengths).
        const original = lines[i].slice(e.index ?? 0, (e.index ?? 0) + e[0].length);
        if (original.startsWith("{`")) continue; // <CodeBlock>{`…`}</CodeBlock>
        issues.push({ kind: "expression", line: i + 1, message: `MDX expression ${original.slice(0, 40)} is not evaluated; it is rendered as text.` });
      }
    }
  }
  return issues.sort((a, b) => a.line - b.line);
}
