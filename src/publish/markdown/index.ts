// Markdown / safe-MDX → sanitized static HTML.
//
//   parseMdx (tree.ts)         blocks: Markdown runs, :::directives, <Components>
//   marked (GFM)               each Markdown run, with our renderer:
//     headings                 github-slugger ids, {#custom-id}, hash links, TOC
//     code                     shiki + meta (title, {1,3-5}, showLineNumbers, magic comments), mermaid
//     links / images           rewritten by the caller (doc links → permalinks, assets → site paths)
//     raw HTML                 whitelist sanitizer; inline components (Highlight), unknown JSX escaped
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
import { collectFenceLanguages, parseCodeInfo, renderCodeBlock, renderMermaid } from "./code";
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
      inlineComponent: (name, closing, attrs) => {
        const def = getMdxComponent(name);
        return def?.inline ? def.inline(closing, attrs) : undefined;
      },
    });

  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      heading(this: Renderer, token: Tokens.Heading) {
        let inner = this.parser.parseInline(token.tokens);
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
          id = slugger.slug(text.trim());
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
        return renderCodeBlock(token.text, token.lang, strings);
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

  const md = (text: string) => marked.parse(text, { async: false }) as string;
  const mdInline = (text: string) => marked.parseInline(text, { async: false }) as string;

  const api: MdxRenderApi = {
    renderChildren: (nodes) => renderNodes(nodes),
    renderMarkdown: md,
    renderInline: mdInline,
    renderCode: (code, info) => {
      if (parseCodeInfo(info).lang === "mermaid") {
        hasMermaid = true;
        return renderMermaid(code);
      }
      return renderCodeBlock(code, info, strings);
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

  const first = parsed.nodes[0];
  const contentTitle = first?.type === "markdown" && /^\s*#\s/.test(first.text) ? h1s[0] : undefined;

  return { html, excerptHtml, toc, issues, contentTitle, hasMermaid };
}
