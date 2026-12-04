// Default theme — page chrome: base document, navbar, footer, doc
// sidebar, pagination, breadcrumbs. Information architecture of the
// Docusaurus classic theme, original markup and CSS.

import type { ReactNode } from "react";
import type { ResolvedSidebarItem } from "../../core/types";
import { containsActive, Head, htmlAttrs, isExternalHref, normalizeHref, RawHtml, t } from "../shared";
import type { BaseProps, Crumb, NavLink, PagerLink, ResolvedNavItem, SidebarView, SiteChrome } from "../types";

// ─── Icons ───────────────────────────────────────────────────────────────

export const Icon = {
  menu: (
    <svg width="24" height="24" viewBox="0 0 30 30" aria-hidden="true">
      <path stroke="currentColor" strokeLinecap="round" strokeWidth="2" d="M4 7h22M4 15h22M4 23h22" />
    </svg>
  ),
  close: (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z" />
    </svg>
  ),
  sun: (
    <svg className="icon-sun" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 9c1.65 0 3 1.35 3 3s-1.35 3-3 3-3-1.35-3-3 1.35-3 3-3m0-2c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0a.996.996 0 0 0 0-1.41l-1.06-1.06zm1.06-10.96a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z" />
    </svg>
  ),
  moon: (
    <svg className="icon-moon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M9.37 5.51A7.35 7.35 0 0 0 9.1 7.5c0 4.08 3.32 7.4 7.4 7.4.68 0 1.35-.09 1.99-.27A7.014 7.014 0 0 1 12 19c-3.86 0-7-3.14-7-7 0-2.93 1.81-5.45 4.37-6.49zM12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z" />
    </svg>
  ),
  search: (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M14.386 14.386l4.088 4.088-4.088-4.088A7.533 7.533 0 1 1 3.733 3.733a7.533 7.533 0 0 1 10.653 10.653z" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  external: (
    <svg className="icon-external" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M21 13v10h-21v-19h12v2h-10v15h17v-8h2zm3-12h-10.988l4.035 4-6.977 7.07 2.828 2.828 6.977-7.07 4.125 4.172v-11z" />
    </svg>
  ),
  home: (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M10 19v-5h4v5c0 .55.45 1 1 1h3c.55 0 1-.45 1-1v-7h1.7c.46 0 .68-.57.33-.87L12.67 3.6c-.38-.34-.96-.34-1.34 0l-8.36 7.53c-.34.3-.13.87.33.87H5v7c0 .55.45 1 1 1h3c.55 0 1-.45 1-1z" />
    </svg>
  ),
  chevron: (
    <svg className="icon-chevron" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z" />
    </svg>
  ),
};

// ─── Base document ───────────────────────────────────────────────────────

export function makeBase(headScript: string) {
  return function Base({ site, head, kind, mobileSidebar, children }: BaseProps) {
    return (
      <html {...htmlAttrs(site)}>
        <Head site={site} head={head} headScript={headScript} />
        <body className={`page-${kind}`} data-mermaid={head.hasMermaid ? "true" : undefined}>
          <a className="skip-link" href="#main-content">
            {t(site, "theme.common.skipToMainContent")}
          </a>
          {site.announcement ? <AnnouncementBar site={site} /> : null}
          <Navbar site={site} mobileSidebar={mobileSidebar ?? null} />
          <div className="main-wrapper" id="main-content">
            {children}
          </div>
          <Footer site={site} />
        </body>
      </html>
    );
  };
}

function AnnouncementBar({ site }: { site: SiteChrome }) {
  const a = site.announcement!;
  return (
    <div
      className="announcement-bar"
      role="banner"
      data-announcement-id={a.id}
      style={{ backgroundColor: a.backgroundColor, color: a.textColor }}
    >
      <RawHtml className="announcement-bar-content" html={a.html} />
      {a.closeable ? (
        <button type="button" className="announcement-bar-close" aria-label={t(site, "theme.AnnouncementBar.closeButtonAriaLabel")}>
          {Icon.close}
        </button>
      ) : null}
    </div>
  );
}

// ─── Navbar ──────────────────────────────────────────────────────────────

function NavItemLink({ link, className }: { link: NavLink; className: string }) {
  const external = link.external ?? isExternalHref(link.href);
  return (
    <a
      className={`${className}${link.active ? " is-active" : ""}${link.className ? " " + link.className : ""}`}
      href={link.href}
      aria-current={link.active ? "page" : undefined}
      target={link.target ?? (external ? "_blank" : undefined)}
      rel={external ? "noopener noreferrer" : undefined}
    >
      {link.label}
      {external ? Icon.external : null}
    </a>
  );
}

function NavItem({ item, site }: { item: ResolvedNavItem; site: SiteChrome }) {
  switch (item.kind) {
    case "link":
      return <NavItemLink link={item} className="navbar-link" />;
    case "html":
      return <RawHtml className={`navbar-html${item.className ? " " + item.className : ""}`} html={item.value} />;
    case "search":
      return <SearchButton site={site} />;
    case "dropdown":
      return (
        <div className={`navbar-dropdown${item.className ? " " + item.className : ""}`}>
          <button type="button" className={`navbar-link navbar-dropdown-toggle${item.active ? " is-active" : ""}`} aria-haspopup="true" aria-expanded="false">
            {item.label}
            {Icon.chevron}
          </button>
          <ul className="dropdown-menu">
            {item.items.map((link, i) => (
              <li key={i}>
                <NavItemLink link={link} className="dropdown-link" />
              </li>
            ))}
          </ul>
        </div>
      );
  }
}

function SearchButton({ site }: { site: SiteChrome }) {
  if (!site.search.enabled) return null;
  return (
    <a className="search-button" href={site.search.pageUrl} role="button" aria-label={t(site, "theme.SearchBar.label")} data-search-open="">
      {Icon.search}
      <span className="search-button-label">{t(site, "theme.SearchBar.label")}</span>
      <kbd className="search-button-kbd">⌘K</kbd>
    </a>
  );
}

function ColorToggle({ site }: { site: SiteChrome }) {
  if (site.colorMode.disableSwitch) return null;
  return (
    <button type="button" className="color-mode-toggle" aria-label={t(site, "theme.colorToggle.ariaLabel")} title={t(site, "theme.colorToggle.ariaLabel")}>
      {Icon.sun}
      {Icon.moon}
    </button>
  );
}

function Brand({ site }: { site: SiteChrome }) {
  const { logo, title } = site.navbar;
  const href = logo?.href ?? site.homeHref;
  return (
    <a className="navbar-brand" href={href} target={logo?.target}>
      {logo ? (
        <>
          <img className={`navbar-logo${logo.srcDark ? " logo-light" : ""}`} src={logo.src} alt={logo.alt} height={32} />
          {logo.srcDark ? <img className="navbar-logo logo-dark" src={logo.srcDark} alt={logo.alt} height={32} /> : null}
        </>
      ) : null}
      {title ? <b className="navbar-title">{title}</b> : null}
    </a>
  );
}

function Navbar({ site, mobileSidebar }: { site: SiteChrome; mobileSidebar: SidebarView | null }) {
  const items = site.navbar.items;
  const left = items.filter((i) => i.position === "left");
  const right = items.filter((i) => i.position === "right");
  const hasSearchItem = items.some((i) => i.kind === "search");
  return (
    <nav className={`navbar${site.navbar.hideOnScroll ? " navbar--hideable" : ""}`} aria-label="Main">
      <div className="navbar-inner">
        <div className="navbar-items navbar-items--left">
          <button type="button" className="navbar-toggle" aria-label={t(site, "theme.docs.sidebar.toggleSidebarButtonAriaLabel")} aria-expanded="false" aria-controls="navbar-sidebar">
            {Icon.menu}
          </button>
          <Brand site={site} />
          {left.map((item, i) => (
            <NavItem key={i} item={item} site={site} />
          ))}
        </div>
        <div className="navbar-items navbar-items--right">
          {right.map((item, i) => (
            <NavItem key={i} item={item} site={site} />
          ))}
          <ColorToggle site={site} />
          {hasSearchItem ? null : <SearchButton site={site} />}
        </div>
      </div>
      <div className="navbar-sidebar-backdrop" />
      <div className="navbar-sidebar" id="navbar-sidebar">
        <div className="navbar-sidebar-brand">
          <Brand site={site} />
          <ColorToggle site={site} />
          <button type="button" className="navbar-sidebar-close" aria-label={t(site, "theme.docs.sidebar.closeSidebarButtonAriaLabel")}>
            {Icon.close}
          </button>
        </div>
        <div className="navbar-sidebar-items">
          <ul className="menu-list">
            {items
              .filter((i) => i.kind !== "search" && i.kind !== "html")
              .map((item, i) =>
                item.kind === "link" ? (
                  <li key={i} className="menu-item">
                    <NavItemLink link={item} className="menu-link" />
                  </li>
                ) : item.kind === "dropdown" ? (
                  <li key={i} className="menu-item menu-category">
                    <span className="menu-link menu-heading">{item.label}</span>
                    <ul className="menu-list">
                      {item.items.map((link, j) => (
                        <li key={j} className="menu-item">
                          <NavItemLink link={link} className="menu-link" />
                        </li>
                      ))}
                    </ul>
                  </li>
                ) : null,
              )}
          </ul>
          {/* The doc sidebar is cloned here by the client script when the drawer opens (no duplicated markup). */}
          {mobileSidebar ? <div className="navbar-sidebar-docs" data-mobile-sidebar="" /> : null}
        </div>
      </div>
    </nav>
  );
}

// ─── Footer ──────────────────────────────────────────────────────────────

function Footer({ site }: { site: SiteChrome }) {
  const f = site.footer;
  if (!f) return null;
  return (
    <footer className={`footer footer--${f.style}`}>
      <div className="footer-inner">
        {f.columns.length ? (
          <div className="footer-columns">
            {f.columns.map((col, i) => (
              <div key={i} className="footer-column">
                {col.title ? <div className="footer-title">{col.title}</div> : null}
                <ul className="footer-items">
                  {col.items.map((item, j) =>
                    "html" in item ? (
                      <RawHtml key={j} as="li" className="footer-item" html={item.html} />
                    ) : (
                      <li key={j} className="footer-item">
                        <NavItemLink link={item} className="footer-link" />
                      </li>
                    ),
                  )}
                </ul>
              </div>
            ))}
          </div>
        ) : null}
        {f.logo || f.copyrightHtml ? (
          <div className="footer-bottom">
            {f.logo ? (
              <a className="footer-logo" href={f.logo.href ?? site.homeHref}>
                <img src={f.logo.src} alt={f.logo.alt} height={40} />
              </a>
            ) : null}
            {f.copyrightHtml ? <RawHtml className="footer-copyright" html={f.copyrightHtml} /> : null}
          </div>
        ) : null}
      </div>
    </footer>
  );
}

// ─── Sidebar ─────────────────────────────────────────────────────────────

export function SidebarMenu({ site, sidebar }: { site: SiteChrome; sidebar: SidebarView }) {
  const active = normalizeHref(sidebar.activeHref);
  return (
    <nav className="menu" aria-label={t(site, "theme.docs.sidebar.navAriaLabel")}>
      <ul className="menu-list">
        {sidebar.items.map((item, i) => (
          <SidebarItem key={i} item={item} active={active} site={site} path={String(i)} />
        ))}
      </ul>
    </nav>
  );
}

function SidebarItem({ item, active, site, path }: { item: ResolvedSidebarItem; active: string; site: SiteChrome; path: string }): ReactNode {
  const cls = (base: string) => (item.className ? `${base} ${item.className}` : base);
  switch (item.type) {
    case "doc": {
      const isActive = normalizeHref(item.href) === active;
      return (
        <li className={cls("menu-item")}>
          <a className={`menu-link${isActive ? " is-active" : ""}`} href={item.href} aria-current={isActive ? "page" : undefined}>
            {item.label}
          </a>
        </li>
      );
    }
    case "link": {
      const external = isExternalHref(item.href);
      return (
        <li className={cls("menu-item")}>
          <a className="menu-link" href={item.href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>
            {item.label}
            {external ? Icon.external : null}
          </a>
        </li>
      );
    }
    case "html":
      return <RawHtml as="li" className={cls(item.defaultStyle ? "menu-item" : "menu-item menu-item--html")} html={item.value} />;
    case "category": {
      const open = containsActive(item, active);
      const collapsed = item.collapsible && item.collapsed && !open;
      const selfActive = item.href !== undefined && normalizeHref(item.href) === active;
      const key = `${path}:${item.label}`;
      return (
        <li className={cls(`menu-item menu-category${collapsed ? " is-collapsed" : ""}${item.collapsible ? " is-collapsible" : ""}`)} data-category-key={key}>
          <div className="menu-category-header">
            {item.href ? (
              <a className={`menu-link menu-link--category${selfActive ? " is-active" : ""}${open ? " is-active-trail" : ""}`} href={item.href} aria-current={selfActive ? "page" : undefined}>
                {item.label}
              </a>
            ) : (
              <button type="button" className={`menu-link menu-link--category${open ? " is-active-trail" : ""}`} aria-expanded={!collapsed} data-category-toggle="">
                {item.label}
              </button>
            )}
            {item.collapsible ? (
              <button
                type="button"
                className="menu-caret"
                aria-expanded={!collapsed}
                aria-label={t(site, "theme.DocSidebarItem.toggleCollapsedCategoryAriaLabel", { label: item.label })}
                data-category-toggle=""
              >
                {Icon.chevron}
              </button>
            ) : null}
          </div>
          <ul className="menu-list">
            {item.items.map((child, i) => (
              <SidebarItem key={i} item={child} active={active} site={site} path={`${path}.${i}`} />
            ))}
          </ul>
        </li>
      );
    }
  }
}

export function DocSidebar({ site, sidebar }: { site: SiteChrome; sidebar: SidebarView | null }) {
  if (!sidebar || sidebar.items.length === 0) return null;
  return (
    <>
      <aside className="doc-sidebar">
        <div className="doc-sidebar-inner">
          <SidebarMenu site={site} sidebar={sidebar} />
        </div>
        {site.sidebarHideable ? (
          <button type="button" className="sidebar-collapse-button" title={t(site, "theme.docs.sidebar.collapseButtonTitle")} aria-label={t(site, "theme.docs.sidebar.collapseButtonTitle")}>
            «
          </button>
        ) : null}
      </aside>
      {site.sidebarHideable ? (
        <button type="button" className="sidebar-expand-button" title={t(site, "theme.docs.sidebar.expandButtonTitle")} aria-label={t(site, "theme.docs.sidebar.expandButtonTitle")}>
          »
        </button>
      ) : null}
    </>
  );
}

// ─── Breadcrumbs & pagination ────────────────────────────────────────────

export function Breadcrumbs({ site, crumbs }: { site: SiteChrome; crumbs: Crumb[] }) {
  if (crumbs.length === 0) return null;
  return (
    <nav className="breadcrumbs" aria-label={t(site, "theme.docs.breadcrumbs.navAriaLabel")}>
      <ul>
        <li className="breadcrumbs-item">
          <a className="breadcrumbs-link breadcrumbs-home" href={site.homeHref} aria-label={t(site, "theme.docs.breadcrumbs.home")}>
            {Icon.home}
          </a>
        </li>
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={i} className={`breadcrumbs-item${last ? " is-active" : ""}`}>
              {c.href && !last ? (
                <a className="breadcrumbs-link" href={c.href}>
                  {c.label}
                </a>
              ) : (
                <span className="breadcrumbs-link" aria-current={last ? "page" : undefined}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Pager({ prev, next, prevLabel, nextLabel, ariaLabel }: { prev?: PagerLink; next?: PagerLink; prevLabel: string; nextLabel: string; ariaLabel: string }) {
  if (!prev && !next) return null;
  return (
    <nav className="pagination-nav" aria-label={ariaLabel}>
      {prev ? (
        <a className="pagination-nav-link pagination-nav-link--prev" href={prev.permalink}>
          <div className="pagination-nav-sublabel">{prevLabel}</div>
          <div className="pagination-nav-label">« {prev.title}</div>
        </a>
      ) : (
        <span />
      )}
      {next ? (
        <a className="pagination-nav-link pagination-nav-link--next" href={next.permalink}>
          <div className="pagination-nav-sublabel">{nextLabel}</div>
          <div className="pagination-nav-label">{next.title} »</div>
        </a>
      ) : null}
    </nav>
  );
}
