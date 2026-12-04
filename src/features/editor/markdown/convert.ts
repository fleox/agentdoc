// Docusaurus Markdown / MDX → "editor Markdown" understood by the Tiptap
// editor (tiptap-markdown, markdown-it with html on). Pure, no DOM.
//
//   - Admonitions (`:::note Title` … `:::`, nested, `:::tip[Title]`) become
//     `<div data-admonition>` wrappers around their (recursively
//     converted) Markdown content → the Admonition node, serialized back
//     to the directive syntax.
//   - Everything the visual editor can't model losslessly — import /
//     export lines, JSX / MDX components (Tabs, details…), raw HTML
//     blocks, comments, `<!-- truncate -->`, tables — becomes ONE
//     placeholder line `<div data-raw-block="kind" data-source="…">`
//     → the RawBlock node, written back byte for byte.
//   - Code fences pass through (their meta — `title="…"`, `{1,3}` — is
//     kept by the CodeBlockMeta extension).
//
// Only blocks starting at column 0 are recognised; anything else is left
// to markdown-it, and the round-trip check (roundtrip.ts) sends documents
// the editor would alter to source mode.

export type RawKind = "mdx-import" | "jsx" | "tabs" | "details" | "html" | "comment" | "truncate" | "table" | "math";

export const ADMONITION_TYPES = ["note", "tip", "info", "warning", "caution", "danger"] as const;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const ADMONITION_OPEN = /^(:{3,})([A-Za-z][\w-]*)(?:\[([^\]]*)\])?(?:[ \t]+(.*?))?[ \t]*$/;
const ADMONITION_CLOSE = /^(:{3,})[ \t]*$/;

export function encodeAttr(value: string): string {
  return encodeURIComponent(value);
}

export function decodeAttr(value: string | null | undefined): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export function rawPlaceholder(kind: RawKind, source: string): string {
  return `<div data-raw-block="${kind}" data-source="${encodeAttr(source)}"></div>`;
}

// Index of the line closing the fence opened at `start`, or the last line.
function fenceEnd(lines: string[], start: number): number {
  const m = FENCE.exec(lines[start])!;
  const char = m[1][0];
  const len = m[1].length;
  for (let j = start + 1; j < lines.length; j++) {
    const c = new RegExp(`^ {0,3}(\\${char}{${len},})[ \\t]*$`).exec(lines[j]);
    if (c) return j;
  }
  return lines.length - 1;
}

// Index of the `:::` closing the admonition opened at `start`, or -1.
function admonitionEnd(lines: string[], start: number): number {
  let depth = 1;
  for (let j = start + 1; j < lines.length; j++) {
    const line = lines[j];
    if (FENCE.test(line)) {
      j = fenceEnd(lines, j);
      continue;
    }
    if (ADMONITION_OPEN.test(line)) depth++;
    else if (ADMONITION_CLOSE.test(line)) {
      depth--;
      if (depth === 0) return j;
    }
  }
  return -1;
}

// Index of the line closing an HTML / JSX element opened at `start`
// (balanced on the tag name), or -1.
function elementEnd(lines: string[], start: number, tag: string): number {
  const open = new RegExp(`<${tag.replace(/\./g, "\\.")}(?=[\\s>/]|$)`, "g");
  const close = new RegExp(`</${tag.replace(/\./g, "\\.")}\\s*>`, "g");
  let depth = 0;
  for (let j = start; j < lines.length; j++) {
    const line = lines[j];
    if (j > start && FENCE.test(line)) {
      j = fenceEnd(lines, j);
      continue;
    }
    const opens = (line.match(open) ?? []).length;
    const closes = (line.match(close) ?? []).length;
    // Self-closing opening tag on the first line: <Tag … />
    const selfClosing = j === start && opens === 1 && closes === 0 && /\/>\s*$/.test(line) && !/<\/?[A-Za-z][^>]*>[^<]*$/.test(line.replace(/\/>\s*$/, ""));
    depth += opens - closes;
    if (selfClosing) depth--;
    if (depth <= 0) return j;
  }
  return -1;
}

// Consecutive non-blank lines from `start`.
function paragraphEnd(lines: string[], start: number): number {
  let j = start;
  while (j + 1 < lines.length && lines[j + 1].trim() !== "") j++;
  return j;
}

function rawKindOfTag(tag: string): RawKind {
  if (tag === "Tabs") return "tabs";
  if (tag === "details" || tag === "Details") return "details";
  return /^[A-Z]/.test(tag) ? "jsx" : "html";
}

function convertLines(lines: string[]): string[] {
  const out: string[] = [];
  const pushBlock = (block: string[]) => {
    if (out.length && out[out.length - 1].trim() !== "") out.push("");
    out.push(...block, "");
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (FENCE.test(line)) {
      const end = fenceEnd(lines, i);
      out.push(...lines.slice(i, end + 1));
      i = end;
      continue;
    }

    const adm = ADMONITION_OPEN.exec(line);
    if (adm) {
      const end = admonitionEnd(lines, i);
      if (end !== -1) {
        const title = adm[3] ?? adm[4] ?? "";
        const bracket = adm[3] !== undefined ? "1" : "0";
        const inner = convertLines(lines.slice(i + 1, end));
        pushBlock([
          `<div data-admonition="${escapeHtmlAttr(adm[2])}" data-title="${encodeAttr(title)}" data-colons="${adm[1].length}" data-bracket="${bracket}">`,
          "",
          ...inner,
          "",
          "</div>",
        ]);
        i = end;
        continue;
      }
    }

    if (/^<!--\s*truncate\s*-->\s*$/.test(line)) {
      pushBlock([rawPlaceholder("truncate", line)]);
      continue;
    }

    if (/^<!--/.test(line)) {
      let end = i;
      while (end < lines.length && !lines[end].includes("-->")) end++;
      end = Math.min(end, lines.length - 1);
      pushBlock([rawPlaceholder("comment", lines.slice(i, end + 1).join("\n"))]);
      i = end;
      continue;
    }

    if (/^(import|export)\s/.test(line)) {
      const end = paragraphEnd(lines, i);
      pushBlock([rawPlaceholder("mdx-import", lines.slice(i, end + 1).join("\n"))]);
      i = end;
      continue;
    }

    const tag = /^<([A-Za-z][\w.]*)/.exec(line);
    if (tag) {
      const end = elementEnd(lines, i, tag[1]);
      const last = end === -1 ? paragraphEnd(lines, i) : end;
      pushBlock([rawPlaceholder(rawKindOfTag(tag[1]), lines.slice(i, last + 1).join("\n"))]);
      i = last;
      continue;
    }

    if (/^\{/.test(line)) {
      const end = paragraphEnd(lines, i);
      pushBlock([rawPlaceholder("jsx", lines.slice(i, end + 1).join("\n"))]);
      i = end;
      continue;
    }

    if (/^\$\$/.test(line)) {
      let end = i + 1;
      while (end < lines.length && !/^\$\$/.test(lines[end])) end++;
      end = Math.min(end, lines.length - 1);
      pushBlock([rawPlaceholder("math", lines.slice(i, end + 1).join("\n"))]);
      i = end;
      continue;
    }

    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      let end = i + 1;
      while (end + 1 < lines.length && /^\s*\|/.test(lines[end + 1])) end++;
      pushBlock([rawPlaceholder("table", lines.slice(i, end + 1).join("\n"))]);
      i = end;
      continue;
    }

    out.push(line);
  }
  return out;
}

export function toEditorMarkdown(body: string): string {
  return convertLines(body.replace(/\r\n?/g, "\n").split("\n"))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

// Directive head written back for an admonition node.
export function admonitionHead(type: string, title: string, colons = 3, bracket = false): string {
  const fence = ":".repeat(Math.max(3, colons));
  if (!title) return `${fence}${type}`;
  return bracket ? `${fence}${type}[${title}]` : `${fence}${type} ${title}`;
}

// Fence for a code block whose text may itself contain backtick runs.
export function fenceFor(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((s) => s.length));
  return "`".repeat(Math.max(3, longest + 1));
}

// Relative Markdown link from one docs-relative path to another
// ("guides/install.md" → "intro.md" = "../intro.md").
export function relativeDocLink(fromPath: string, toPath: string): string {
  const from = fromPath.split("/").slice(0, -1);
  const to = toPath.split("/");
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++;
  const up = from.length - common;
  const rel = [...Array(up).fill(".."), ...to.slice(common)].join("/");
  return up === 0 ? `./${rel}` : rel;
}
