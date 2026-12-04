// Safe MDX subset (CLAUDE.md hard rule 6): the components the publisher
// renders (src/publish/components/) and a scanner for everything else —
// `import` / `export` lines and unknown JSX components are left inert by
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
  kind: "import" | "export" | "component";
  name?: string;
  line: number; // 1-based within the body
  message: string;
}

/** Imports of the safe components themselves ("@theme/Tabs") are harmless and not reported. */
function isSafeImport(line: string): boolean {
  const m = /from\s+["']@theme\/([\w-]+)["']/.exec(line);
  return !!m && SAFE.has(m[1]);
}

export function scanUnsupportedMdx(body: string): MdxIssue[] {
  const issues: MdxIssue[] = [];
  const lines = body.split("\n");
  const fenced = fencedLines(lines);
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const line = lines[i];
    const m = /^(import|export)\s/.exec(line);
    if (!m) continue;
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
  return issues.sort((a, b) => a.line - b.line);
}
