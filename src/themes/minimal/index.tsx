// Minimal theme: one readable column, a slim header, no sidebar chrome.
// Reuses the default theme's client script (color mode, tabs, copy,
// search) and the shared Markdown styles.

import { docsAppearanceCss } from "../../appearance/css";
import { renderDocCards } from "../../publish/components/builtins";
import { CLIENT_JS, HEAD_SCRIPT } from "../default/client";
import { BASE_CSS } from "../default/style";
import { Head, htmlAttrs, RawHtml, RedirectDocument, t, TocList } from "../shared";
import type {
  BaseProps,
  BlogListTemplateProps,
  BlogPostTemplateProps,
  DocIndexTemplateProps,
  DocTemplateProps,
  NotFoundTemplateProps,
  PagerLink,
  PageTemplateProps,
  SearchTemplateProps,
  SiteChrome,
  ThemeManifest,
} from "../types";

const MINIMAL_CSS =
  BASE_CSS +
  String.raw`
.minimal-header { border-bottom: 1px solid var(--ad-border); }
.minimal-header-inner, .minimal-main, .minimal-footer-inner { max-width: 760px; margin: 0 auto; padding: 0 1.25rem; }
.minimal-header-inner { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 56px; flex-wrap: wrap; }
.minimal-brand { font-weight: 700; color: var(--ad-text); }
.minimal-nav { display: flex; align-items: center; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.93rem; }
.minimal-nav a { color: var(--ad-text-muted); }
.minimal-main { padding-top: 2rem; padding-bottom: 3rem; width: 100%; }
.minimal-pager { display: flex; justify-content: space-between; gap: 1rem; margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--ad-border); font-size: 0.95rem; }
.minimal-toc { margin: 0 0 2rem; padding: 0.75rem 1rem; border-left: 3px solid var(--ad-border); font-size: 0.9rem; }
.minimal-toc ul { list-style: none; margin: 0; padding-left: 0.9rem; }
.minimal-toc > ul { padding-left: 0; }
.minimal-crumbs { font-size: 0.85rem; color: var(--ad-text-muted); margin-bottom: 0.75rem; }
.minimal-footer { border-top: 1px solid var(--ad-border); padding: 1.5rem 0; color: var(--ad-text-muted); font-size: 0.88rem; text-align: center; }
`;

function Base({ site, head, kind, children }: BaseProps) {
  const links = site.navbar.items.flatMap((item) => (item.kind === "link" ? [item] : item.kind === "dropdown" ? [] : []));
  return (
    <html {...htmlAttrs(site)}>
      <Head site={site} head={head} headScript={HEAD_SCRIPT} />
      <body className={`theme-minimal page-${kind}`} data-mermaid={head.hasMermaid ? "true" : undefined}>
        <header className="minimal-header">
          <div className="minimal-header-inner">
            <a className="minimal-brand" href={site.homeHref}>
              {site.navbar.title ?? site.title}
            </a>
            <nav className="minimal-nav" aria-label="Main">
              {links.map((l, i) => (
                <a key={i} href={l.href}>
                  {l.label}
                </a>
              ))}
              {site.search.enabled ? (
                <a href={site.search.pageUrl} data-search-open="">
                  {t(site, "theme.SearchBar.label")}
                </a>
              ) : null}
              {site.colorMode.disableSwitch ? null : (
                <button type="button" className="color-mode-toggle" aria-label={t(site, "theme.colorToggle.ariaLabel")}>
                  ◐
                </button>
              )}
            </nav>
          </div>
        </header>
        <main className="minimal-main" id="main-content">
          {children}
        </main>
        {site.footer?.copyrightHtml ? (
          <footer className="minimal-footer">
            <RawHtml className="minimal-footer-inner" html={site.footer.copyrightHtml} />
          </footer>
        ) : null}
      </body>
    </html>
  );
}

function Pager({ site, prev, next }: { site: SiteChrome; prev?: PagerLink; next?: PagerLink }) {
  if (!prev && !next) return null;
  return (
    <nav className="minimal-pager" aria-label={t(site, "theme.docs.paginator.navAriaLabel")}>
      {prev ? <a href={prev.permalink}>← {prev.title}</a> : <span />}
      {next ? <a href={next.permalink}>{next.title} →</a> : null}
    </nav>
  );
}

function Doc(p: DocTemplateProps) {
  const toc = p.hideToc ? [] : p.toc.filter((x) => x.level <= 3);
  return (
    <article className="markdown">
      {p.breadcrumbs.length > 1 ? <div className="minimal-crumbs">{p.breadcrumbs.map((c) => c.label).join(" / ")}</div> : null}
      {p.showTitle ? <h1>{p.title}</h1> : null}
      {toc.length > 2 ? (
        <nav className="minimal-toc" aria-label={t(p.site, "theme.TOCCollapsible.toggleButtonLabel")}>
          <TocList items={toc} />
        </nav>
      ) : null}
      <RawHtml html={p.html} />
      {p.editUrl ? (
        <p>
          <a href={p.editUrl}>{t(p.site, "theme.common.editThisPage")}</a>
        </p>
      ) : null}
      <Pager site={p.site} prev={p.prev} next={p.next} />
    </article>
  );
}

function DocIndex(p: DocIndexTemplateProps) {
  return (
    <article className="markdown">
      <h1>{p.title}</h1>
      {p.description ? <p>{p.description}</p> : null}
      <RawHtml html={renderDocCards(p.cards, p.site.strings)} />
      <Pager site={p.site} prev={p.prev} next={p.next} />
    </article>
  );
}

function BlogList(p: BlogListTemplateProps) {
  return (
    <div>
      {p.heading ? <h1>{p.heading}</h1> : null}
      {p.posts.map((post) => (
        <article key={post.href} className="markdown blog-post--card blog-post">
          <h2>
            <a href={post.href}>{post.title}</a>
          </h2>
          {post.date ? <p className="blog-post-meta">{post.dateLabel ?? post.date}</p> : null}
          <RawHtml html={post.html} />
          {post.truncated ? <a href={post.href}>{t(p.site, "theme.blog.post.readMore")}</a> : null}
        </article>
      ))}
      <Pager
        site={p.site}
        prev={p.pagination.prev ? { title: t(p.site, "theme.blog.paginator.newerEntries"), permalink: p.pagination.prev } : undefined}
        next={p.pagination.next ? { title: t(p.site, "theme.blog.paginator.olderEntries"), permalink: p.pagination.next } : undefined}
      />
    </div>
  );
}

function BlogPost(p: BlogPostTemplateProps) {
  return (
    <article className="markdown">
      <h1>{p.post.title}</h1>
      {p.post.date ? <p className="blog-post-meta">{p.post.dateLabel ?? p.post.date}</p> : null}
      <RawHtml html={p.post.html} />
      <Pager site={p.site} prev={p.prev} next={p.next} />
    </article>
  );
}

function Page(p: PageTemplateProps) {
  return (
    <article className="markdown">
      {p.showTitle ? <h1>{p.title}</h1> : null}
      <RawHtml html={p.html} />
    </article>
  );
}

function Search(p: SearchTemplateProps) {
  return (
    <div className="search-page">
      <h1>{p.title}</h1>
      <form className="search-page-form" role="search" data-form-type="other" action={p.site.search.pageUrl} method="get">
        <input className="search-page-input" type="search" name="q" aria-label={t(p.site, "theme.SearchBar.label")} placeholder={t(p.site, "theme.SearchPage.inputPlaceholder")} />
      </form>
      <div className="search-page-results" aria-live="polite" data-no-results={t(p.site, "theme.SearchPage.noResultsText")} data-found={t(p.site, "theme.SearchPage.documentsFound.plurals")} />
    </div>
  );
}

function NotFound(p: NotFoundTemplateProps) {
  return (
    <div className="not-found">
      <h1>{p.title}</h1>
      <p>{t(p.site, "theme.NotFound.p1")}</p>
      <p>
        <a href={p.site.homeHref}>{p.site.title}</a>
      </p>
    </div>
  );
}

export const minimalTheme: ThemeManifest = {
  id: "minimal",
  version: "1.0.0",
  name: "Minimal",
  description: "A single readable column with a slim header — no sidebar chrome.",
  cssText: MINIMAL_CSS,
  clientJs: CLIENT_JS,
  headScript: HEAD_SCRIPT,
  appearanceCss: docsAppearanceCss,
  templates: {
    base: Base,
    doc: Doc,
    docIndex: DocIndex,
    blogList: BlogList,
    blogPost: BlogPost,
    page: Page,
    notFound: NotFound,
    search: Search,
    redirect: RedirectDocument,
  },
};
