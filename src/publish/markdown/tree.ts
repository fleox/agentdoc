// Block structure of a safe-MDX document.
//
// The source is split into a tree of Markdown runs, admonition
// directives (`:::note Title` … `:::`, nested with longer fences) and
// JSX components (`<Tabs>` … `</Tabs>`, `<details>`). Markdown runs are
// rendered by marked later; directives and components by the registry.
// Fenced code is never looked into. `import` / `export` statements and
// `{/* MDX comments */}` are removed (imports reported), and
// `<!-- truncate -->` becomes a marker node.

import { readJsxTag } from "./jsx";
import type { MarkdownIssue, MdxComponentNode, MdxNode } from "./types";

export const ADMONITION_TYPES = ["note", "tip", "info", "warning", "caution", "danger", "important", "success", "secondary"] as const;

export interface ParseMdxOptions {
  /** Whether `name` (as written) is handled as a block element. Default: capitalised names, details, summary. */
  isBlockComponent?: (name: string) => boolean;
  /** Admonition keywords (default ADMONITION_TYPES). */
  admonitions?: readonly string[];
}

const FENCE_OPEN = /^(\s*)(`{3,}|~{3,})(.*)$/;
const DIRECTIVE_OPEN = /^\s*(:{3,})([A-Za-z][\w-]*)(?:\[([^\]]*)\])?(?:\{[^}]*\})?(?:[ \t]+(.*?))?\s*$/;
const DIRECTIVE_CLOSE = /^\s*(:{3,})\s*$/;

export function stripFrontMatter(source: string): string {
  const m = /^﻿?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
  return m ? source.slice(m[0].length) : source;
}

function defaultIsBlock(name: string): boolean {
  return /^[A-Z]/.test(name) || name === "details" || name === "summary";
}

interface Frame {
  node: { children: MdxNode[] } & ({ type: "root" } | { type: "directive"; fence: number } | (MdxComponentNode & { startLine: number }));
  buffer: string[];
  bufferLine: number;
}

export function parseMdx(source: string, opts: ParseMdxOptions = {}): { nodes: MdxNode[]; issues: MarkdownIssue[] } {
  const isBlock = opts.isBlockComponent ?? defaultIsBlock;
  const admonitions = new Set(opts.admonitions ?? ADMONITION_TYPES);
  const issues: MarkdownIssue[] = [];
  const lines = stripFrontMatter(source).replace(/\r\n?/g, "\n").split("\n");
  // Line numbers of lines pushed back (remainder after a tag) are the line of origin.
  const lineNo: number[] = lines.map((_, i) => i + 1);

  const root: Frame = { node: { type: "root", children: [] }, buffer: [], bufferLine: 1 };
  const stack: Frame[] = [root];
  const top = () => stack[stack.length - 1];

  const flush = (f: Frame) => {
    if (f.buffer.length === 0) return;
    const text = dedent(f.buffer.join("\n"));
    if (text.trim()) f.node.children.push({ type: "markdown", text: removeMdxComments(text), line: f.bufferLine });
    f.buffer = [];
  };
  const pushLine = (line: string, n: number) => {
    const f = top();
    if (f.buffer.length === 0) f.bufferLine = n;
    f.buffer.push(line);
  };
  // Nodes are attached to their parent when opened; closing only flushes the text buffer.
  const closeFrame = () => flush(stack.pop()!);

  let fence: { char: string; len: number } | null = null;
  let i = 0;
  let inComment = false;
  while (i < lines.length) {
    const line = lines[i];
    const n = lineNo[i];
    i++;

    if (fence) {
      pushLine(line, n);
      const close = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
      if (close && close[1][0] === fence.char && close[1].length >= fence.len) fence = null;
      continue;
    }
    if (inComment) {
      if (line.includes("*/}")) {
        inComment = false;
        const rest = line.slice(line.indexOf("*/}") + 3);
        if (rest.trim()) pushLine(rest, n);
      }
      continue;
    }
    const fo = FENCE_OPEN.exec(line);
    if (fo && !(fo[2][0] === "`" && fo[3].includes("`"))) {
      fence = { char: fo[2][0], len: fo[2].length };
      pushLine(line, n);
      continue;
    }
    const trimmed = line.trim();

    // MDX ESM: import / export statements (only at the top level, column 0).
    if (stack.length === 1 && /^(import|export)\s/.test(line) && !/^export\s+default\s*$/.test(line)) {
      let statement = line;
      if (/^import\s/.test(line)) {
        let guard = 0;
        while (!/(\bfrom\s*['"][^'"]*['"]|^import\s*['"][^'"]*['"])\s*;?\s*$/.test(statement) && i < lines.length && guard++ < 50) {
          statement += "\n" + lines[i++];
        }
      } else {
        let depth = countDepth(statement);
        while (depth > 0 && i < lines.length) {
          const next = lines[i++];
          statement += "\n" + next;
          depth += countDepth(next);
        }
      }
      if (!/^import\s+\w+\s+from\s+['"]@theme\/(Tabs|TabItem|Details|Admonition|DocCardList|CodeBlock|Mermaid)['"]/.test(statement) &&
          !/^import\s+\{[^}]*\}\s+from\s+['"]@docusaurus\/plugin-content-docs\/client['"]/.test(statement)) {
        issues.push({ rule: "mdx-import", message: `MDX ${statement.split(/\s/)[0]} removed: ${statement.split("\n")[0].slice(0, 120)}`, line: n });
      }
      continue;
    }

    // Multi-line MDX comment.
    if (/^\{\/\*/.test(trimmed) && !trimmed.includes("*/}")) {
      inComment = true;
      continue;
    }

    if (/^<!--\s*truncate\s*-->$/.test(trimmed)) {
      flush(top());
      top().node.children.push({ type: "truncate", line: n });
      continue;
    }

    // Directives.
    const dc = DIRECTIVE_CLOSE.exec(line);
    if (dc && stack.some((f) => f.node.type === "directive")) {
      const len = dc[1].length;
      let idx = -1;
      for (let s = stack.length - 1; s > 0; s--) {
        const node = stack[s].node;
        if (node.type === "directive" && node.fence === len) {
          idx = s;
          break;
        }
      }
      if (idx < 0) {
        for (let s = stack.length - 1; s > 0; s--) {
          const node = stack[s].node;
          if (node.type === "directive" && node.fence <= len) {
            idx = s;
            break;
          }
        }
      }
      if (idx > 0) {
        while (stack.length > idx) {
          const f = stack[stack.length - 1];
          if (f.node.type === "component") issues.push({ rule: "unsupported-mdx", message: `<${f.node.name}> is not closed before the end of its admonition`, line: f.node.line });
          closeFrame();
        }
        continue;
      }
    }
    const dm = DIRECTIVE_OPEN.exec(line);
    if (dm && admonitions.has(dm[2].toLowerCase())) {
      flush(top());
      const title = (dm[3] ?? dm[4] ?? "").trim() || undefined;
      const node = { type: "directive" as const, name: dm[2].toLowerCase(), title, children: [] as MdxNode[], line: n, fence: dm[1].length };
      top().node.children.push(node);
      stack.push({ node, buffer: [], bufferLine: n + 1 });
      continue;
    }

    // Closing tag of the innermost component somewhere on this line.
    const current = top().node;
    if (current.type === "component" && !current.selfClosing) {
      const closeTag = `</${current.name}>`;
      const closeIdx = findOutsideCode(line, closeTag);
      if (closeIdx >= 0) {
        const before = line.slice(0, closeIdx);
        const after = line.slice(closeIdx + closeTag.length);
        if (before.trim()) pushLine(before, n);
        closeFrame();
        if (after.trim()) {
          lines.splice(i, 0, after);
          lineNo.splice(i, 0, n);
        }
        continue;
      }
    }

    // Opening (or stray closing) JSX tag at the start of the line.
    const tagStart = /^(\s*)<(\/?)([A-Za-z][\w.:-]*)/.exec(line);
    if (tagStart && isBlock(tagStart[3])) {
      // Read the tag, possibly spanning several lines.
      let text = line;
      let consumed = 0;
      let tag = readJsxTag(text, tagStart[1].length);
      while (!tag && consumed < 30 && i + consumed < lines.length) {
        text += "\n" + lines[i + consumed];
        consumed++;
        tag = readJsxTag(text, tagStart[1].length);
      }
      if (tag) {
        i += consumed;
        const restLine = text.slice(tag.end);
        if (tag.closing) {
          // Closing tag that does not match the innermost component.
          const idx = findFrame(stack, tag.name);
          if (idx > 0) {
            while (stack.length > idx) closeFrame();
          } else {
            issues.push({ rule: "unsupported-mdx", message: `Unexpected closing tag </${tag.name}>`, line: n });
          }
        } else {
          flush(top());
          const raw = text.slice(tagStart[1].length, tag.end);
          const node: MdxComponentNode & { startLine: number } = {
            type: "component",
            name: tag.name,
            attrs: tag.attrs,
            children: [],
            raw,
            selfClosing: tag.selfClosing,
            line: n,
            startLine: n,
          };
          top().node.children.push(node);
          if (!tag.selfClosing) stack.push({ node, buffer: [], bufferLine: n });
          for (const [name, attr] of Object.entries(tag.attrs)) {
            if (attr.unsupported) issues.push({ rule: "unsupported-mdx", message: `<${tag.name} ${name}={…}>: expression attributes are not evaluated`, line: n });
          }
        }
        if (restLine.trim()) {
          const tail = restLine.split("\n");
          lines.splice(i, 0, ...tail);
          lineNo.splice(i, 0, ...tail.map(() => n));
        }
        continue;
      }
    }

    pushLine(line, n);
  }

  while (stack.length > 1) {
    const f = stack[stack.length - 1];
    const label = f.node.type === "component" ? `<${f.node.name}>` : f.node.type === "directive" ? `:::${(f.node as unknown as { name: string }).name}` : "";
    issues.push({ rule: "unsupported-mdx", message: `${label} is never closed`, line: (f.node as { line?: number }).line });
    closeFrame();
  }
  flush(root);
  stripInternal(root.node.children);
  return { nodes: root.node.children, issues };
}

function stripInternal(nodes: MdxNode[]): void {
  for (const node of nodes) {
    if (node.type === "component") {
      delete (node as { startLine?: number }).startLine;
      stripInternal(node.children);
    } else if (node.type === "directive") {
      delete (node as { fence?: number }).fence;
      stripInternal(node.children);
    }
  }
}

function findFrame(stack: Frame[], name: string): number {
  for (let s = stack.length - 1; s > 0; s--) {
    const node = stack[s].node;
    if (node.type === "component" && node.name === name) return s;
  }
  return -1;
}

/** Index of `needle` in `line` outside inline code spans, or -1. */
function findOutsideCode(line: string, needle: string): number {
  let inCode = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "`") inCode = !inCode;
    else if (!inCode && line.startsWith(needle, i)) return i;
  }
  return -1;
}

function countDepth(line: string): number {
  let d = 0;
  for (const c of line) {
    if (c === "{" || c === "(" || c === "[") d++;
    else if (c === "}" || c === ")" || c === "]") d--;
  }
  return d;
}

export function removeMdxComments(text: string): string {
  // Outside fenced code only.
  const parts = text.split(/(^ {0,3}(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n {0,3}(?:`{3,}|~{3,})[ \t]*(?=\n|$)|$))/m);
  return parts.map((p, idx) => (idx % 2 === 1 ? p : p.replace(/\{\/\*[\s\S]*?\*\/\}/g, ""))).join("");
}

/** Removes the common leading indentation (content of indented JSX blocks). */
export function dedent(text: string): string {
  const lines = text.split("\n");
  let min = Infinity;
  for (const l of lines) {
    if (!l.trim()) continue;
    const indent = /^[ \t]*/.exec(l)![0].length;
    if (indent < min) min = indent;
  }
  if (!Number.isFinite(min) || min === 0) return text;
  return lines.map((l) => l.slice(Math.min(min, /^[ \t]*/.exec(l)![0].length))).join("\n");
}
