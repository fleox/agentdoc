// Markdown / safe-MDX → sanitized static HTML.
//
//   parseMdx (tree.ts)         blocks: Markdown runs, :::directives, <Components>
//   marked (GFM)               each Markdown run, with our renderer:
//     headings                 github-slugger ids, {#custom-id}, hash links, TOC
//     code                     shiki + meta (title, {1,3-5}, showLineNumbers, magic comments), mermaid
//     links / images           rewritten by the caller (doc links → permalinks, assets → site paths)
//     raw HTML                 whitelist sanitizer; inline components (Highlight), unknown JSX escaped
//     footnotes                GFM [^label] references + a closing section (remark-gfm markup)
//     emoji                    ":tada:" shortcodes (remark-emoji, Docusaurus `markdown.emoji`)
//   component registry         Tabs, TabItem, Details, Admonition, DocCardList, CodeBlock, Mermaid…
//
// `renderMarkdown` is async only to load the shiki grammars the page
// needs; `renderMarkdownSync` does the rest and is deterministic.

import { Marked, type Renderer, type Tokens } from "marked";
import "../components/builtins";
import { getMdxComponent, type MdxRenderApi } from "../components/registry";
import { renderAdmonition } from "../components/builtins";
import { ensureLanguages } from "../highlight";
import { decodeEntities, escapeAttr, escapeHtml, isSafeUrl } from "../html";
import { footnoteDefinitions, maskCode } from "../../core/markdownScan";
import { EMOJI_SHORTCODES } from "./emoji";
import { collectFenceLanguages, parseCodeInfo, renderCodeBlock, renderMermaid, type MagicComment } from "./code";
import { sanitizeHtml } from "./sanitize";
import { createSlugger } from "./slugger";
import { parseMdx } from "./tree";
import type { DocCard, MarkdownIssue, MarkdownStrings, MdxNode, TocEntry } from "./types";

export type { DocCard, MarkdownIssue, MdxNode, TocEntry } from "./types";
export { createSlugger, slugify } from "./slugger";
export { stripFrontMatter } from "./tree";

export interface LinkResolution {
  href: string;
  /** The link points to a doc / asset that does not exist. */
  broken?: boolean;
}

export interface RenderMarkdownOptions {
  /** Rewrites a link target (relative `.md` → permalink…). Return the href unchanged when not handled. */
  resolveLink?: (href: string) => LinkResolution | string;
  /** Rewrites an image / media source (doc-relative or `/img/…` → site path with baseUrl). */
  resolveAsset?: (src: string) => LinkResolution | string;
  /** Cards for <DocCardList />. */
  docCards?: DocCard[];
  /** Theme strings (admonition titles, copy button…), Docusaurus translation ids. */
  strings?: MarkdownStrings;
  /** Open external links in a new tab (Docusaurus default: true). */
  externalLinksNewTab?: boolean;
  /** `themeConfig.prism.magicComments` (default: the highlight comments). */
  magicComments?: MagicComment[];
  /** Emoji shortcodes ":tada:" → 🎉 (Docusaurus `markdown.emoji`, default true). */
  emoji?: boolean;
}

export interface MarkdownResult {
  html: string;
  /** HTML before `<!-- truncate -->` (blog excerpts); undefined when there is no marker. */
  excerptHtml?: string;
  /** h2…h6 in document order. Filter by level for the page TOC. */
  toc: TocEntry[];
  issues: MarkdownIssue[];
  /** Text of a leading `# Title` (Docusaurus uses it as the page title; the theme then hides its own). */
  contentTitle?: string;
  hasMermaid: boolean;
}

export async function renderMarkdown(source: string, opts: RenderMarkdownOptions = {}): Promise<MarkdownResult> {
  await ensureLanguages(collectFenceLanguages(source));
  return renderMarkdownSync(source, opts);
}

export { collectFenceLanguages };

const isExternal = (href: string) => /^(https?:)?\/\//i.test(href);

const EXPRESSION_ATTR_RE = /(<[a-z][\w-]*\b[^<>]*?\s)([\w:-]+)=(\{(?:[^{}]|\{[^{}]*\})*\})/g;

/**
 * `<span style={{color: 'red'}}>` (JSX in MDX) is not an HTML tag for
 * marked, which would print it as text: the expression attribute is quoted
 * (`style="{color: 'red'}"`) so the tag reaches the sanitizer, which keeps
 * the element, drops the attribute and reports it. Code is left untouched.
 */
export function quoteExpressionAttributes(text: string): string {
  if (!text.includes("={")) return text;
  let out = text;
  for (let pass = 0; pass < 8; pass++) {
    const masked = maskCode(out);
    const hits = [...masked.matchAll(EXPRESSION_ATTR_RE)];
    if (!hits.length) break;
    for (const m of hits.reverse()) {
      const at = (m.index ?? 0) + m[1].length;
      const len = m[2].length + 1 + m[3].length;
      const expr = out.slice(at + m[2].length + 1, at + len);
      out = out.slice(0, at) + `${m[2]}="${expr.replace(/"/g, "'").replace(/\n/g, " ")}"` + out.slice(at + len);
    }
  }
  return out;
}

function resolution(value: LinkResolution | string): LinkResolution {
  return typeof value === "string" ? { href: value } : value;
}

export function renderMarkdownSync(source: string, opts: RenderMarkdownOptions = {}): MarkdownResult {
  const strings = opts.strings ?? {};
  const slugger = createSlugger();
  const toc: TocEntry[] = [];
  const issues: MarkdownIssue[] = [];
  const h1s: string[] = [];
  let hasMermaid = false;
  let idCounter = 0;
  const newTab = opts.externalLinksNewTab ?? true;

  const resolveLink = (href: string): string | null => {
    const raw = decodeEntities(href);
    let out = raw;
    if (opts.resolveLink && !raw.startsWith("#") && !isExternal(raw) && !/^(mailto|tel):/i.test(raw)) {
      const r = resolution(opts.resolveLink(raw));
      if (r.broken) issues.push({ rule: "broken-link", message: `Broken link: ${raw}` });
      out = r.href;
    }
    return isSafeUrl(out) ? out : null;
  };
  const resolveAsset = (src: string): string | null => {
    const raw = decodeEntities(src);
    let out = raw;
    if (opts.resolveAsset && !isExternal(raw) && !/^data:/i.test(raw)) {
      const r = resolution(opts.resolveAsset(raw));
      if (r.broken) issues.push({ rule: "broken-image", message: `Missing image: ${raw}` });
      out = r.href;
    }
    return isSafeUrl(out, true) ? out : null;
  };

  const sanitize = (html: string) =>
    sanitizeHtml(html, {
      rewriteUrl: (url, attr, tag) => (attr === "href" && tag === "a" ? (resolveLink(url) ?? "") : (resolveAsset(url) ?? "")),
      onUnknownJsx: (tag) => issues.push({ rule: "unsupported-mdx", message: `Unsupported JSX rendered as text: ${tag.slice(0, 80)}` }),
      onDroppedExpression: (tag, attr) => issues.push({ rule: "unsupported-mdx", message: `JSX expression attribute dropped: <${tag} ${attr}={…}>` }),
      inlineComponent: (name, closing, attrs) => {
        const def = getMdxComponent(name);
        return def?.inline ? def.inline(closing, attrs) : undefined;
      },
    });

  const marked = new Marked({ gfm: true, breaks: false });
  // Emoji shortcodes, as remark-emoji (which runs after Docusaurus' heading
  // ids: an id keeps the shortcode text, "done-tada").
  let shortcodesAsText = false;
  if (opts.emoji !== false) {
    marked.use({
      extensions: [
        {
          name: "emojiShortcode",
          level: "inline",
          start: (src: string) => {
            const i = src.indexOf(":");
            return i < 0 ? undefined : i;
          },
          tokenizer(src: string) {
            const m = /^:(\+1|-1|[\w-]+):/.exec(src);
            return m && Object.prototype.hasOwnProperty.call(EMOJI_SHORTCODES, m[1]) ? { type: "emojiShortcode", raw: m[0], emoji: EMOJI_SHORTCODES[m[1]] } : undefined;
          },
          renderer: (token: Tokens.Generic) => (shortcodesAsText ? token.raw : (token.emoji as string)),
        },
      ],
    });
  }
  marked.use({
    renderer: {
      heading(this: Renderer, token: Tokens.Heading) {
        let inner = this.parser.parseInline(token.tokens);
        shortcodesAsText = true;
        const idText = decodeEntities(this.parser.parseInline(token.tokens, this.parser.textRenderer));
        shortcodesAsText = false;
        let text = decodeEntities(this.parser.parseInline(token.tokens, this.parser.textRenderer));
        const custom = /\s*\{#([^}\s]+)\}\s*$/;
        let id: string;
        const m = custom.exec(text);
        if (m) {
          id = m[1];
          slugger.reserve(id);
          inner = inner.replace(/\s*\{#[^}\s]+\}\s*$/, "");
          text = text.replace(custom, "");
        } else {
          id = slugger.slug(idText.trim());
        }
        text = text.trim();
        const d = token.depth;
        if (d === 1) {
          h1s.push(text);
          return `<h1 id="${escapeAttr(id)}">${inner}</h1>\n`;
        }
        toc.push({ id, text, level: d });
        const label = (strings["theme.common.headingLinkTitle"] ?? "Direct link to {heading}").replace("{heading}", text);
        return `<h${d} id="${escapeAttr(id)}" class="anchor">${inner}<a href="#${escapeAttr(id)}" class="hash-link" aria-label="${escapeAttr(label)}" title="${escapeAttr(label)}">&#8203;</a></h${d}>\n`;
      },
      code(token: Tokens.Code) {
        const meta = parseCodeInfo(token.lang);
        if (meta.lang === "mermaid") {
          hasMermaid = true;
          return renderMermaid(token.text);
        }
        return renderCodeBlock(token.text, token.lang, strings, opts.magicComments);
      },
      link(this: Renderer, token: Tokens.Link) {
        const inner = this.parser.parseInline(token.tokens);
        const href = resolveLink(token.href);
        if (href === null) return inner;
        const title = token.title ? ` title="${escapeAttr(token.title)}"` : "";
        const ext = newTab && isExternal(href) ? ' target="_blank" rel="noopener noreferrer"' : "";
        return `<a href="${escapeAttr(href)}"${title}${ext}>${inner}</a>`;
      },
      image(token: Tokens.Image) {
        const src = resolveAsset(token.href);
        if (src === null) return escapeHtml(token.text);
        const title = token.title ? ` title="${escapeAttr(token.title)}"` : "";
        return `<img src="${escapeAttr(src)}" alt="${escapeAttr(token.text)}"${title} loading="lazy">`;
      },
      html(token: Tokens.HTML | Tokens.Tag) {
        return sanitize(token.text);
      },
    },
  });

  // GFM footnotes, as Docusaurus (remark-gfm) renders them: definitions may sit
  // in any Markdown run, references are numbered in order of first use, the
  // notes close the page in a <section data-footnotes>.
  const footnotes = footnoteDefinitions(source);
  const footnoteOrder: string[] = [];
  const footnoteRefCount = new Map<string, number>();
  if (footnotes.size) {
    marked.use({
      extensions: [
        {
          name: "footnoteDefinition",
          level: "block",
          start: (src: string) => /^ {0,3}\[\^[^\]\s]+\]:/m.exec(src)?.index,
          tokenizer(src: string) {
            const m = /^ {0,3}\[\^([^\]\s]+)\]:[^\n]*(?:\n(?: {2,}|\t)\S[^\n]*)*(?:\n+|$)/.exec(src);
            return m ? { type: "footnoteDefinition", raw: m[0] } : undefined;
          },
          renderer: () => "",
        },
        {
          name: "footnoteRef",
          level: "inline",
          start: (src: string) => {
            const i = src.indexOf("[^");
            return i < 0 ? undefined : i;
          },
          tokenizer(src: string) {
            const m = /^\[\^([^\]\s]+)\]/.exec(src);
            return m && footnotes.has(m[1].toLowerCase()) ? { type: "footnoteRef", raw: m[0], label: m[1].toLowerCase() } : undefined;
          },
          renderer(token: Tokens.Generic) {
            const label = token.label as string;
            if (!footnoteOrder.includes(label)) footnoteOrder.push(label);
            const n = footnoteOrder.indexOf(label) + 1;
            const count = (footnoteRefCount.get(label) ?? 0) + 1;
            footnoteRefCount.set(label, count);
            const id = escapeAttr(label);
            return `<sup><a href="#user-content-fn-${id}" id="user-content-fnref-${id}${count > 1 ? `-${count}` : ""}" data-footnote-ref="true" aria-describedby="footnote-label">${n}</a></sup>`;
          },
        },
      ],
    });
  }
  const footnoteSection = (): string => {
    if (!footnoteOrder.length) return "";
    const items = footnoteOrder.map((label, i) => {
      const id = escapeAttr(label);
      const backrefs = Array.from({ length: footnoteRefCount.get(label) ?? 1 }, (_, k) => `<a href="#user-content-fnref-${id}${k ? `-${k + 1}` : ""}" data-footnote-backref="" aria-label="Back to reference ${i + 1}${k ? `-${k + 1}` : ""}" class="data-footnote-backref">↩${k ? `<sup>${k + 1}</sup>` : ""}</a>`).join(" ");
      return `<li id="user-content-fn-${id}">\n<p>${marked.parseInline(footnotes.get(label) ?? "", { async: false }) as string} ${backrefs}</p>\n</li>`;
    });
    return `<section data-footnotes="true" class="footnotes"><h2 class="anchor sr-only" id="footnote-label">Footnotes<a href="#footnote-label" class="hash-link" aria-label="Direct link to Footnotes" title="Direct link to Footnotes">&#8203;</a></h2>\n<ol>\n${items.join("\n")}\n</ol>\n</section>\n`;
  };

  const md = (text: string) => marked.parse(quoteExpressionAttributes(text), { async: false }) as string;
  const mdInline = (text: string) => marked.parseInline(quoteExpressionAttributes(text), { async: false }) as string;

  const api: MdxRenderApi = {
    renderChildren: (nodes) => renderNodes(nodes),
    renderMarkdown: md,
    renderInline: mdInline,
    renderCode: (code, info) => {
      if (parseCodeInfo(info).lang === "mermaid") {
        hasMermaid = true;
        return renderMermaid(code);
      }
      return renderCodeBlock(code, info, strings, opts.magicComments);
    },
    report: (issue) => issues.push(issue),
    uniqueId: (prefix) => `${prefix}-${++idCounter}`,
    docCards: opts.docCards,
    strings,
    useMermaid: () => {
      hasMermaid = true;
    },
  };

  function renderNodes(nodes: MdxNode[]): string {
    let out = "";
    for (const node of nodes) {
      if (node.type === "markdown") out += md(node.text);
      else if (node.type === "directive") {
        out += renderAdmonition(node.name, node.title ? mdInline(node.title) : undefined, renderNodes(node.children), strings);
      } else if (node.type === "component") {
        const def = getMdxComponent(node.name);
        if (def?.render) out += def.render(node, api);
        else if (def?.inline) out += `<p>${def.inline(false, {})}${renderNodes(node.children).replace(/^<p>|<\/p>\s*$/g, "")}${def.inline(true, {})}</p>`;
        else {
          issues.push({ rule: "unsupported-mdx", message: `Unsupported component <${node.name}> rendered as text`, line: node.line });
          out += `<p class="mdx-unsupported"><code>${escapeHtml(node.raw)}</code></p>`;
          if (!node.selfClosing) out += renderNodes(node.children) + `<p class="mdx-unsupported"><code>${escapeHtml(`</${node.name}>`)}</code></p>`;
        }
      }
    }
    return out;
  }

  const parsed = parseMdx(source, {
    isBlockComponent: (name) => {
      const def = getMdxComponent(name);
      if (def) return def.kind === "block";
      return /^[A-Z]/.test(name);
    },
  });
  issues.push(...parsed.issues);

  const cut = parsed.nodes.findIndex((n) => n.type === "truncate");
  let html: string;
  let excerptHtml: string | undefined;
  if (cut >= 0) {
    excerptHtml = renderNodes(parsed.nodes.slice(0, cut));
    html = excerptHtml + renderNodes(parsed.nodes.slice(cut + 1));
  } else {
    html = renderNodes(parsed.nodes);
  }
  html += footnoteSection();

  const first = parsed.nodes[0];
  const contentTitle = first?.type === "markdown" && /^\s*#\s/.test(first.text) ? h1s[0] : undefined;

  return { html, excerptHtml, toc, issues, contentTitle, hasMermaid };
}
