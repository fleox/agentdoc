// Pieces shared by the built-in themes: <head>, raw HTML blocks, the
// redirect document, sidebar / TOC trees, small helpers.

import { createElement, type ReactNode } from "react";
import type { ResolvedSidebarItem } from "../core/types";
import { interpolate } from "./strings";
import type { BaseProps, RedirectTemplateProps, SiteChrome, TocItemView } from "./types";

export function t(site: SiteChrome, key: string, values?: Record<string, string | number>): string {
  const s = site.strings[key] ?? key;
  return values ? interpolate(s, values) : s;
}

export function RawHtml({ html, as = "div", className, id }: { html: string; as?: string; className?: string; id?: string }) {
  return createElement(as, { className, id, dangerouslySetInnerHTML: { __html: html } });
}

export function Head({ site, head, headScript }: { site: SiteChrome; head: BaseProps["head"]; headScript?: string }) {
  return (
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="generator" content="AgentDoc" />
      <title>{head.title}</title>
      {head.description ? <meta name="description" content={head.description} /> : null}
      {head.keywords?.length ? <meta name="keywords" content={head.keywords.join(", ")} /> : null}
      {head.noIndex ? <meta name="robots" content="noindex, nofollow" /> : null}
      {head.canonical ? <link rel="canonical" href={head.canonical} /> : null}
      {head.alternates.map((a) => (
        <link key={a.hreflang} rel="alternate" hrefLang={a.hreflang} href={a.href} />
      ))}
      <meta property="og:title" content={head.title} />
      {head.description ? <meta property="og:description" content={head.description} /> : null}
      <meta property="og:type" content={head.ogType} />
      {head.canonical ? <meta property="og:url" content={head.canonical} /> : null}
      <meta property="og:locale" content={site.lang.replace("-", "_")} />
      <meta property="og:site_name" content={site.title} />
      {head.image ? <meta property="og:image" content={head.image} /> : null}
      <meta name="twitter:card" content={head.image ? "summary_large_image" : "summary"} />
      {head.image ? <meta name="twitter:image" content={head.image} /> : null}
      {(head.meta ?? []).map((m, i) => (
        <meta key={i} {...(m.name ? { name: m.name } : { property: m.property })} content={m.content} />
      ))}
      {site.favicon ? <link rel="icon" href={site.favicon} /> : null}
      <meta name="agentdoc:base" content={site.baseUrl} />
      <meta name="agentdoc:locale" content={site.locale} />
      {site.search.enabled ? <meta name="agentdoc:search-index" content={site.search.indexUrl} /> : null}
      {site.search.enabled ? <meta name="agentdoc:search-page" content={site.search.pageUrl} /> : null}
      <link rel="stylesheet" href={site.assets.css} />
      {headScript ? <script dangerouslySetInnerHTML={{ __html: headScript }} /> : null}
      <script src={site.assets.js} defer />
    </head>
  );
}

/** `<html>` attributes common to every page. */
export function htmlAttrs(site: SiteChrome): Record<string, string> {
  return {
    lang: site.lang,
    dir: site.dir,
    "data-theme": site.colorMode.defaultMode,
    "data-default-mode": site.colorMode.defaultMode,
    "data-respect-prefers": String(site.colorMode.respectPrefersColorScheme),
    "data-color-switch": site.colorMode.disableSwitch ? "off" : "on",
  };
}

export function RedirectDocument({ to, canonical, title, lang }: RedirectTemplateProps) {
  return (
    <html lang={lang}>
      <head>
        <meta charSet="utf-8" />
        <title>{title}</title>
        <meta httpEquiv="refresh" content={`0; url=${to}`} />
        <meta name="robots" content="noindex" />
        <link rel="canonical" href={canonical} />
        <script dangerouslySetInnerHTML={{ __html: `location.replace(${JSON.stringify(to).replace(/</g, "\\u003c")}+location.hash)` }} />
      </head>
      <body>
        <p>
          <a href={to}>{to}</a>
        </p>
      </body>
    </html>
  );
}

// ─── Sidebar helpers ─────────────────────────────────────────────────────

export function normalizeHref(href: string): string {
  const p = href.replace(/[?#].*$/, "");
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

export function containsActive(item: ResolvedSidebarItem, active: string): boolean {
  if (item.type === "doc" || item.type === "link") return normalizeHref(item.href) === active;
  if (item.type === "category") return (item.href !== undefined && normalizeHref(item.href) === active) || item.items.some((c) => containsActive(c, active));
  return false;
}

export const isExternalHref = (href: string) => /^(https?:)?\/\//i.test(href);

// ─── TOC ─────────────────────────────────────────────────────────────────

interface TocNode extends TocItemView {
  children: TocNode[];
}

export function tocTree(items: TocItemView[]): TocNode[] {
  const roots: TocNode[] = [];
  const stack: TocNode[] = [];
  for (const item of items) {
    const node: TocNode = { ...item, children: [] };
    while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
    if (stack.length) stack[stack.length - 1].children.push(node);
    else roots.push(node);
    stack.push(node);
  }
  return roots;
}

export function TocList({ items, className }: { items: TocItemView[]; className?: string }): ReactNode {
  const render = (nodes: TocNode[], top: boolean): ReactNode => (
    <ul className={top ? className : undefined}>
      {nodes.map((n) => (
        <li key={n.id}>
          <a href={`#${n.id}`} className="toc-link">
            {n.text}
          </a>
          {n.children.length ? render(n.children, false) : null}
        </li>
      ))}
    </ul>
  );
  return items.length ? render(tocTree(items), true) : null;
}
