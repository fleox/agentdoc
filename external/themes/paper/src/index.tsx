// Paper — an editorial theme for AgentDoc sites.
//
// It extends the built-in "default" theme (navbar, footer, blog, search,
// color mode and client script are inherited) and replaces the doc page:
// a numbered contents column, a wide reading column with a kicker line and
// a large serif title, the table of contents as margin notes, and a quiet
// prev / next footer. Its stylesheet is src/style.css (packed as style.css).
// The project's appearance (accent, fonts…) still applies on top: the
// appearanceDefaults below are only suggestions.

import { containsActive, defineTheme, normalizeHref, RawHtml, t, TocList, type DocTemplateProps, type NotFoundTemplateProps, type ResolvedSidebarItem, type SiteChrome } from "@agent-doc/runtime";

const LABELS: Record<string, { contents: string; onThisPage: string; lost: string }> = {
  en: { contents: "Contents", onThisPage: "In this article", lost: "This page is not in the book." },
  fr: { contents: "Sommaire", onThisPage: "Dans cet article", lost: "Cette page n'est pas dans le livre." },
};

function labels(site: SiteChrome) {
  return LABELS[site.locale.split("-")[0]] ?? LABELS.en;
}

function Contents({ items, active }: { items: ResolvedSidebarItem[]; active: string }) {
  return (
    <ol className="paper-contents-list">
      {items.map((item, i) => {
        if (item.type === "html") return <li key={i} className="paper-contents-html" dangerouslySetInnerHTML={{ __html: item.value }} />;
        if (item.type === "category") {
          const open = containsActive(item, active) || !item.collapsed;
          return (
            <li key={i} className="paper-contents-category">
              <details open={open}>
                <summary>{item.href ? <a href={item.href}>{item.label}</a> : item.label}</summary>
                <Contents items={item.items} active={active} />
              </details>
            </li>
          );
        }
        const current = normalizeHref(item.href) === active;
        return (
          <li key={i}>
            <a href={item.href} className={current ? "is-current" : undefined} aria-current={current ? "page" : undefined}>
              {item.label}
            </a>
          </li>
        );
      })}
    </ol>
  );
}

function PaperDoc(p: DocTemplateProps) {
  const { site } = p;
  const l = labels(site);
  const toc = p.hideToc ? [] : p.toc.filter((x) => x.level <= 3);
  const active = p.sidebar ? normalizeHref(p.sidebar.activeHref) : "";
  const kicker = p.breadcrumbs.slice(0, -1).map((c) => c.label);
  return (
    <div className={`paper-layout${p.sidebar ? " has-contents" : ""}${toc.length ? " has-margin" : ""}`}>
      {p.sidebar ? (
        <nav className="paper-contents" aria-label={l.contents}>
          <p className="paper-kicker">{l.contents}</p>
          <Contents items={p.sidebar.items} active={active} />
        </nav>
      ) : null}
      <article className="paper-article markdown">
        {p.banner ? (
          <p className="paper-banner">{t(site, p.banner.kind === "unreleased" ? "theme.docs.versions.unreleasedVersionLabel" : "theme.docs.versions.unmaintainedVersionLabel", { siteTitle: site.title, versionLabel: p.banner.versionLabel })}</p>
        ) : null}
        {kicker.length ? <p className="paper-kicker">{kicker.join(" · ")}</p> : null}
        {p.showTitle ? <h1 className="paper-title">{p.title}</h1> : null}
        <RawHtml html={p.html} className="paper-body" />
        {p.editUrl || p.lastUpdate?.dateLabel ? (
          <footer className="paper-colophon">
            {p.lastUpdate?.dateLabel ? <span>{p.lastUpdate.dateLabel}</span> : null}
            {p.editUrl ? (
              <a href={p.editUrl} target="_blank" rel="noopener noreferrer">
                {t(site, "theme.common.editThisPage")}
              </a>
            ) : null}
          </footer>
        ) : null}
        {p.prev || p.next ? (
          <nav className="paper-pager" aria-label={t(site, "theme.docs.paginator.navAriaLabel")}>
            {p.prev ? (
              <a href={p.prev.permalink} rel="prev">
                <small>{t(site, "theme.docs.paginator.previous")}</small>
                {p.prev.title}
              </a>
            ) : (
              <span />
            )}
            {p.next ? (
              <a href={p.next.permalink} rel="next">
                <small>{t(site, "theme.docs.paginator.next")}</small>
                {p.next.title}
              </a>
            ) : null}
          </nav>
        ) : null}
      </article>
      {toc.length ? (
        <aside className="paper-margin" aria-label={l.onThisPage}>
          <p className="paper-kicker">{l.onThisPage}</p>
          <TocList items={toc} />
        </aside>
      ) : null}
    </div>
  );
}

function PaperNotFound(p: NotFoundTemplateProps) {
  return (
    <div className="paper-layout paper-not-found">
      <article className="paper-article markdown">
        <p className="paper-kicker">404</p>
        <h1 className="paper-title">{p.title}</h1>
        <p>{labels(p.site).lost}</p>
        <p>
          <a href={p.site.homeHref}>← {p.site.title}</a>
        </p>
      </article>
    </div>
  );
}

export default defineTheme({
  id: "paper",
  apiVersion: "1.0.0",
  name: "Paper",
  description: "Editorial theme: warm paper tones, serif type, numbered contents and margin notes.",
  extends: "default",
  templates: { doc: PaperDoc, notFound: PaperNotFound },
  appearanceDefaults: { accent: "#9f1239", font: "source-serif-4", headingFont: "fraunces", radius: "sm", codeTheme: "rose-pine" },
});
