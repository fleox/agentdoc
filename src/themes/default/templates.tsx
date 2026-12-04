// Default theme — page templates (doc, generated index, tags, blog,
// standalone page, search, 404). Everything is pre-resolved props.

import type { ReactNode } from "react";
import { renderDocCards } from "../../publish/components/builtins";
import { plural, interpolate } from "../strings";
import { RawHtml, t, TocList } from "../shared";
import type {
  BlogListTemplateProps,
  BlogPostCard,
  BlogPostTemplateProps,
  DocIndexTemplateProps,
  DocTemplateProps,
  NotFoundTemplateProps,
  PageTemplateProps,
  SearchTemplateProps,
  SiteChrome,
  TagsListTemplateProps,
  TagTemplateProps,
  TocItemView,
} from "../types";
import { Breadcrumbs, DocSidebar, Icon, Pager } from "./layout";

function DocsLayout({ site, sidebar, children }: { site: SiteChrome; sidebar: DocTemplateProps["sidebar"]; children: ReactNode }) {
  return (
    <div className={`docs-wrapper${sidebar && sidebar.items.length ? " has-sidebar" : ""}`}>
      <DocSidebar site={site} sidebar={sidebar} />
      <main className="doc-main">{children}</main>
    </div>
  );
}

function TocColumn({ site, toc }: { site: SiteChrome; toc: TocItemView[] }) {
  if (toc.length === 0) return null;
  return (
    <div className="doc-toc-col">
      <nav className="toc" aria-label={t(site, "theme.TOCCollapsible.toggleButtonLabel")}>
        <TocList items={toc} className="toc-list" />
      </nav>
    </div>
  );
}

function TocMobile({ site, toc }: { site: SiteChrome; toc: TocItemView[] }) {
  if (toc.length === 0) return null;
  return (
    <details className="toc-mobile">
      <summary>{t(site, "theme.TOCCollapsible.toggleButtonLabel")}</summary>
      <TocList items={toc} className="toc-list" />
    </details>
  );
}

function UnlistedBanner({ site }: { site: SiteChrome }) {
  return (
    <div className="admonition admonition-caution admonition--warning unlisted-banner">
      <div className="admonition-heading">{t(site, "theme.unlistedContent.title")}</div>
      <div className="admonition-content">
        <p>{t(site, "theme.unlistedContent.message")}</p>
      </div>
    </div>
  );
}

function VersionBanner({ site, banner }: { site: SiteChrome; banner: NonNullable<DocTemplateProps["banner"]> }) {
  const key = banner.kind === "unreleased" ? "theme.docs.versions.unreleasedVersionLabel" : "theme.docs.versions.unmaintainedVersionLabel";
  const [before, after] = t(site, "theme.docs.versions.latestVersionSuggestionLabel").split("{latestVersionLink}");
  return (
    <div className="version-banner" role="alert">
      <div>{t(site, key, { siteTitle: site.title, versionLabel: banner.versionLabel })}</div>
      {banner.latestHref ? (
        <div>
          {before}
          <b>
            <a href={banner.latestHref}>{t(site, "theme.docs.versions.latestVersionLinkLabel")}</a>
          </b>
          {after}
        </div>
      ) : null}
    </div>
  );
}

export function DocTemplate(p: DocTemplateProps) {
  const { site } = p;
  const toc = p.hideToc ? [] : p.toc;
  const lastUpdate = p.lastUpdate && (p.lastUpdate.dateLabel || p.lastUpdate.author);
  return (
    <DocsLayout site={site} sidebar={p.sidebar}>
      <div className={`doc-container${toc.length ? " has-toc" : ""}`}>
        <div className="doc-content-col">
          {p.unlisted ? <UnlistedBanner site={site} /> : null}
          {p.banner ? <VersionBanner site={site} banner={p.banner} /> : null}
          <Breadcrumbs site={site} crumbs={p.breadcrumbs} />
          {p.versionBadge ? <span className="badge version-badge">{t(site, "theme.docs.versionBadge.label", { versionLabel: p.versionBadge })}</span> : null}
          <TocMobile site={site} toc={toc} />
          <article className="markdown doc-article">
            {p.showTitle ? (
              <header>
                <h1>{p.title}</h1>
              </header>
            ) : null}
            <RawHtml html={p.html} className="markdown-body" />
          </article>
          {p.tags.length || p.editUrl || lastUpdate ? (
            <footer className="doc-footer">
              {p.tags.length ? (
                <div className="doc-tags">
                  <b>{t(site, "theme.tags.tagsListLabel")}</b>
                  <ul className="tags">
                    {p.tags.map((tag) => (
                      <li key={tag.href}>
                        <a className="tag" href={tag.href}>
                          {tag.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="doc-footer-meta">
                {p.editUrl ? (
                  <a className="edit-link" href={p.editUrl} target="_blank" rel="noopener noreferrer">
                    {t(site, "theme.common.editThisPage")}
                  </a>
                ) : (
                  <span />
                )}
                {lastUpdate ? (
                  <span className="last-updated">
                    {t(site, "theme.lastUpdated.lastUpdatedAtBy", {
                      atDate: p.lastUpdate?.dateLabel ? interpolate(t(site, "theme.lastUpdated.atDate"), { date: p.lastUpdate.dateLabel }) : "",
                      byUser: p.lastUpdate?.author ? interpolate(t(site, "theme.lastUpdated.byUser"), { user: p.lastUpdate.author }) : "",
                    })}
                  </span>
                ) : null}
              </div>
            </footer>
          ) : null}
          <Pager
            prev={p.prev}
            next={p.next}
            prevLabel={t(site, "theme.docs.paginator.previous")}
            nextLabel={t(site, "theme.docs.paginator.next")}
            ariaLabel={t(site, "theme.docs.paginator.navAriaLabel")}
          />
        </div>
        <TocColumn site={site} toc={toc} />
      </div>
    </DocsLayout>
  );
}

export function DocIndexTemplate(p: DocIndexTemplateProps) {
  const { site } = p;
  return (
    <DocsLayout site={site} sidebar={p.sidebar}>
      <div className="doc-container">
        <div className="doc-content-col">
          <Breadcrumbs site={site} crumbs={p.breadcrumbs} />
          <header className="generated-index-header">
            <h1>{p.title}</h1>
            {p.description ? <p className="generated-index-description">{p.description}</p> : null}
          </header>
          <RawHtml html={renderDocCards(p.cards, site.strings)} />
          <Pager
            prev={p.prev}
            next={p.next}
            prevLabel={t(site, "theme.docs.paginator.previous")}
            nextLabel={t(site, "theme.docs.paginator.next")}
            ariaLabel={t(site, "theme.docs.paginator.navAriaLabel")}
          />
        </div>
      </div>
    </DocsLayout>
  );
}

export function TagsListTemplate(p: TagsListTemplateProps) {
  const { site } = p;
  const groups = new Map<string, TagsListTemplateProps["tags"]>();
  for (const tag of [...p.tags].sort((a, b) => a.label.localeCompare(b.label))) {
    const letter = tag.label.charAt(0).toUpperCase();
    groups.set(letter, [...(groups.get(letter) ?? []), tag]);
  }
  return (
    <DocsLayout site={site} sidebar={p.sidebar}>
      <div className="doc-container">
        <div className="doc-content-col">
          <h1>{p.title}</h1>
          {[...groups].map(([letter, tags]) => (
            <section key={letter} className="tags-group">
              <h2>{letter}</h2>
              <ul className="tags">
                {tags.map((tag) => (
                  <li key={tag.href}>
                    <a className="tag" href={tag.href}>
                      {tag.label} <span className="tag-count">{tag.count}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </DocsLayout>
  );
}

export function TagTemplate(p: TagTemplateProps) {
  const { site } = p;
  return (
    <DocsLayout site={site} sidebar={p.sidebar}>
      <div className="doc-container">
        <div className="doc-content-col">
          <header>
            <h1>{p.title}</h1>
            <a href={p.allTagsHref}>{t(site, "theme.tags.tagsPageLink")}</a>
          </header>
          <section className="tag-doc-list">
            {p.items.map((item) => (
              <article key={item.href} className="tag-doc-item">
                <a href={item.href}>
                  <h2>{item.title}</h2>
                </a>
                {item.description ? <p>{item.description}</p> : null}
              </article>
            ))}
          </section>
        </div>
      </div>
    </DocsLayout>
  );
}

// ─── Blog ────────────────────────────────────────────────────────────────

function BlogSidebar({ site, recent }: { site: SiteChrome; recent: { title: string; href: string }[] }) {
  if (recent.length === 0) return null;
  return (
    <aside className="blog-sidebar">
      <nav aria-label={t(site, "theme.blog.sidebar.navAriaLabel")}>
        <div className="blog-sidebar-title">{t(site, "theme.blog.sidebar.title")}</div>
        <ul>
          {recent.map((r) => (
            <li key={r.href}>
              <a href={r.href}>{r.title}</a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}

function PostHeader({ site, post, asLink }: { site: SiteChrome; post: BlogPostCard; asLink: boolean }) {
  return (
    <header className="blog-post-header">
      {asLink ? (
        <h2 className="blog-post-title">
          <a href={post.href}>{post.title}</a>
        </h2>
      ) : (
        <h1 className="blog-post-title">{post.title}</h1>
      )}
      <div className="blog-post-meta">
        {post.date ? <time dateTime={post.date}>{post.dateLabel ?? post.date}</time> : null}
        {post.readingTime ? <span> · {plural(t(site, "theme.blog.post.readingTime.plurals"), post.readingTime).replace("{readingTime}", String(post.readingTime))}</span> : null}
      </div>
      {post.authors.length ? (
        <div className="blog-authors">
          {post.authors.map((a, i) => (
            <div key={i} className="blog-author">
              {a.imageUrl ? <img className="blog-author-avatar" src={a.imageUrl} alt={a.name} width={40} height={40} loading="lazy" /> : null}
              <div>
                <div className="blog-author-name">{a.url ? <a href={a.url}>{a.name}</a> : a.name}</div>
                {a.title ? <small className="blog-author-title">{a.title}</small> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </header>
  );
}

function PostTags({ site, post }: { site: SiteChrome; post: BlogPostCard }) {
  if (!post.tags.length) return null;
  return (
    <div className="doc-tags">
      <b>{t(site, "theme.tags.tagsListLabel")}</b>
      <ul className="tags">
        {post.tags.map((tag) => (
          <li key={tag.href}>
            <a className="tag" href={tag.href}>
              {tag.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BlogListTemplate(p: BlogListTemplateProps) {
  const { site } = p;
  return (
    <div className="blog-wrapper">
      <BlogSidebar site={site} recent={p.recent} />
      <main className="blog-main">
        {p.heading ? (
          <header className="blog-list-header">
            <h1>{p.heading}</h1>
            {p.allTagsHref ? <a href={p.allTagsHref}>{t(site, "theme.tags.tagsPageLink")}</a> : null}
          </header>
        ) : null}
        {p.posts.map((post) => (
          <article key={post.href} className="blog-post blog-post--card">
            <PostHeader site={site} post={post} asLink />
            <RawHtml className="markdown" html={post.html} />
            <footer className="blog-post-footer">
              <PostTags site={site} post={post} />
              {post.truncated ? (
                <a className="read-more" href={post.href} aria-label={`${t(site, "theme.blog.post.readMore")}: ${post.title}`}>
                  <b>{t(site, "theme.blog.post.readMore")}</b>
                </a>
              ) : null}
            </footer>
          </article>
        ))}
        <Pager
          prev={p.pagination.prev ? { title: t(site, "theme.blog.paginator.newerEntries"), permalink: p.pagination.prev } : undefined}
          next={p.pagination.next ? { title: t(site, "theme.blog.paginator.olderEntries"), permalink: p.pagination.next } : undefined}
          prevLabel=""
          nextLabel=""
          ariaLabel={t(site, "theme.blog.paginator.navAriaLabel")}
        />
      </main>
    </div>
  );
}

export function BlogPostTemplate(p: BlogPostTemplateProps) {
  const { site, post } = p;
  const toc = p.hideToc ? [] : p.toc;
  return (
    <div className="blog-wrapper">
      <BlogSidebar site={site} recent={p.recent} />
      <main className={`blog-main${toc.length ? " has-toc" : ""}`}>
        <div className="blog-post-col">
          {p.unlisted ? <UnlistedBanner site={site} /> : null}
          <article className="blog-post">
            <PostHeader site={site} post={post} asLink={false} />
            <RawHtml className="markdown" html={post.html} />
            <footer className="blog-post-footer">
              <PostTags site={site} post={post} />
            </footer>
          </article>
          <Pager
            prev={p.prev}
            next={p.next}
            prevLabel={t(site, "theme.blog.post.paginator.newerPost")}
            nextLabel={t(site, "theme.blog.post.paginator.olderPost")}
            ariaLabel={t(site, "theme.blog.post.paginator.navAriaLabel")}
          />
        </div>
        <TocColumn site={site} toc={toc} />
      </main>
    </div>
  );
}

// ─── Page, search, 404 ───────────────────────────────────────────────────

export function PageTemplate(p: PageTemplateProps) {
  const { site } = p;
  const toc = p.hideToc ? [] : p.toc;
  return (
    <main className={`page-main${toc.length ? " has-toc" : ""}`}>
      <div className="page-content-col">
        {p.unlisted ? <UnlistedBanner site={site} /> : null}
        <article className="markdown">
          {p.showTitle ? <h1>{p.title}</h1> : null}
          <RawHtml html={p.html} />
        </article>
      </div>
      <TocColumn site={site} toc={toc} />
    </main>
  );
}

export function SearchTemplate(p: SearchTemplateProps) {
  const { site } = p;
  return (
    <main className="page-main search-page">
      <div className="page-content-col">
        <h1>{p.title}</h1>
        <form className="search-page-form" role="search" data-form-type="other" action={site.search.pageUrl} method="get">
          <span className="search-page-icon">{Icon.search}</span>
          <input
            className="search-page-input"
            type="search"
            name="q"
            aria-label={t(site, "theme.SearchBar.label")}
            placeholder={t(site, "theme.SearchPage.inputPlaceholder")}
            autoComplete="off"
          />
        </form>
        <div
          className="search-page-results"
          aria-live="polite"
          data-no-results={t(site, "theme.SearchPage.noResultsText")}
          data-found={t(site, "theme.SearchPage.documentsFound.plurals")}
        />
        <noscript>{t(site, "theme.SearchPage.noResultsText")}</noscript>
      </div>
    </main>
  );
}

export function NotFoundTemplate(p: NotFoundTemplateProps) {
  const { site } = p;
  return (
    <main className="page-main not-found">
      <div className="page-content-col">
        <h1>{p.title}</h1>
        <p>{t(site, "theme.NotFound.p1")}</p>
        <p>{t(site, "theme.NotFound.p2")}</p>
        <p>
          <a href={site.homeHref}>{site.title}</a>
        </p>
      </div>
    </main>
  );
}
