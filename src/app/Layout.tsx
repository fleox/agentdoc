// Signed-in shell: left nav (feature nav items by section), top bar (site
// title, version + locale switchers, search, feature slots — publish,
// assistant —, theme, admin language, user menu) and the routed page.

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BookOpen, ChevronsLeft, GitBranch, Globe2, Languages, LogOut, Menu, Moon, Search, Settings, Sun, X } from "lucide-react";
import { Avatar, Dropdown, IconButton, Kbd, Spinner } from "../components/ui";
import { cn } from "../shared/lib/utils";
import { activeLocale, LOCALE_LABELS, setActiveLocale, SUPPORTED_LOCALES } from "../i18n";
import { CURRENT_VERSION } from "../core/types";
import { listLocales } from "../ops/locales";
import { listVersions } from "../ops/versions";
import type { Feature, NavItem, NavSection } from "../features/types";
import { useAuth } from "./AuthContext";
import { useOpsQuery, useScope, useSiteConfig } from "./DocsDataContext";
import { useFeatures, useSlot } from "./featureRegistry";
import { paths, go } from "./paths";
import { emitShellEvent } from "./shellEvents";
import { useTheme } from "./theme";

const SIDEBAR_KEY = "agentdoc.sidebarCollapsed";
const SECTIONS: NavSection[] = ["content", "structure", "quality"];

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "1";
  } catch {
    return false;
  }
}

function navItems(features: Feature[], role: string): NavItem[] {
  return features
    .flatMap((f) => f.navItems ?? [])
    .filter((n) => !n.roles || n.roles.includes(role as never))
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
}

function FeatureNav({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const { t } = useTranslation();
  const badge = item.useBadge?.() ?? null;
  const Icon = item.icon;
  const label = t(item.label);
  return (
    <NavLink
      to={item.to}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          "group flex h-7 items-center gap-2 rounded-md px-2 text-[13px] font-medium transition-colors",
          isActive
            ? "bg-surface-200/70 text-surface-900 dark:bg-surface-800 dark:text-white"
            : "text-surface-600 hover:bg-surface-100 hover:text-surface-900 dark:text-surface-400 dark:hover:bg-surface-800/60 dark:hover:text-surface-100",
          collapsed && "justify-center px-0",
        )
      }
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">
        <Icon />
      </span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!collapsed && badge ? <span className="rounded bg-surface-200 px-1 text-2xs tabular-nums text-surface-600 dark:bg-surface-700 dark:text-surface-300">{badge}</span> : null}
    </NavLink>
  );
}

// `mobile`: the off-canvas variant (narrow screens) — never collapsed, with
// a close button.
export function Sidebar({ mobile, onClose }: { mobile?: boolean; onClose?(): void } = {}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const features = useFeatures();
  const site = useSiteConfig();
  const [collapsedPref, setCollapsed] = useState(readCollapsed);
  const collapsed = !mobile && collapsedPref;
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
    } catch {
      // Not persisted.
    }
  }, [collapsedPref]);
  const items = navItems(features, user.role);
  const title = site.data?.title || t("app.name");
  return (
    <aside
      className={cn(
        "h-full shrink-0 flex-col border-r border-surface-200 bg-surface-50 transition-[width] duration-150 dark:border-surface-800 dark:bg-surface-900",
        mobile ? "flex w-[264px] max-w-[85vw]" : cn("hidden md:flex", collapsed ? "w-[52px]" : "w-[224px]"),
      )}
    >
      <div className={cn("flex h-12 shrink-0 items-center gap-2 px-3", collapsed && "justify-center px-0")}>
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-900 text-white dark:bg-white dark:text-surface-900">
          <BookOpen className="h-3.5 w-3.5" />
        </span>
        {!collapsed && (
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-surface-900 dark:text-white" data-testid={mobile ? undefined : "site-title"}>
            {title}
          </span>
        )}
        {mobile && <IconButton label={t("common.close")} icon={<X />} size="sm" onClick={onClose} />}
      </div>
      {mobile && (
        <div className="px-3 pb-1 sm:hidden">
          <ScopeSwitchers />
        </div>
      )}
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label={t("nav.main")}>
        {SECTIONS.map((section) => {
          const list = items.filter((i) => (i.section ?? "content") === section);
          if (!list.length) return null;
          return (
            <div key={section} className="space-y-px">
              {!collapsed ? (
                <div className="px-2 pb-1 pt-3 text-2xs font-medium uppercase tracking-wide text-surface-400">{t(`nav.sections.${section}`)}</div>
              ) : (
                <div className="mx-2 my-2 h-px bg-surface-200 dark:bg-surface-800" />
              )}
              {list.map((i) => (
                <FeatureNav key={i.id} item={i} collapsed={collapsed} />
              ))}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-surface-200 px-2 py-2 dark:border-surface-800">
        {items
          .filter((i) => i.section === "bottom")
          .map((i) => (
            <FeatureNav key={i.id} item={i} collapsed={collapsed} />
          ))}
        {!mobile && <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className={cn("mt-px flex h-7 w-full items-center gap-2 rounded-md px-2 text-[13px] text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800", collapsed && "justify-center px-0")}
          title={collapsed ? t("nav.expand") : t("nav.collapse")}
        >
          <span className="inline-flex">
            <ChevronsLeft className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")} />
          </span>
          {!collapsed && <span>{t("nav.collapse")}</span>}
        </button>}
      </div>
    </aside>
  );
}

function Switcher({ icon, label, value, items }: { icon: ReactNode; label: string; value: string; items: { id: string; label: string; checked: boolean; onSelect(): void }[] }) {
  return (
    <Dropdown
      trigger={({ ref, onClick }) => (
        <button
          ref={ref as never}
          type="button"
          onClick={onClick}
          aria-label={label}
          title={label}
          className="flex h-7 items-center gap-1.5 rounded-md border border-surface-200 px-2 text-xs font-medium text-surface-700 hover:bg-surface-50 dark:border-surface-800 dark:text-surface-200 dark:hover:bg-surface-900"
        >
          <span className="text-surface-400 [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>
          <span className="max-w-[8rem] truncate">{value}</span>
        </button>
      )}
      items={items}
    />
  );
}

// Version + locale scope of the docs explorer, editor, lint… (hidden when
// the project has a single version / locale).
export function ScopeSwitchers() {
  const { t } = useTranslation();
  const [scope, setScope] = useScope();
  const versions = useOpsQuery((ctx) => listVersions(ctx)).data ?? [];
  const locales = useOpsQuery((ctx) => listLocales(ctx)).data ?? [];
  const versionLabel = (name: string) => {
    const v = versions.find((x) => x.name === name);
    return v?.label || (name === CURRENT_VERSION ? t("topbar.currentVersion") : name);
  };
  const hasVersions = versions.some((v) => v.name !== CURRENT_VERSION);
  return (
    <div className="flex items-center gap-1.5">
      {hasVersions && (
        <Switcher
          icon={<GitBranch />}
          label={t("topbar.version")}
          value={versionLabel(scope.version)}
          items={[{ name: CURRENT_VERSION }, ...versions.filter((v) => v.name !== CURRENT_VERSION)].map((v) => ({
            id: v.name,
            label: versionLabel(v.name),
            checked: v.name === scope.version,
            onSelect: () => setScope({ version: v.name }),
          }))}
        />
      )}
      {locales.length > 1 && (
        <Switcher
          icon={<Globe2 />}
          label={t("topbar.locale")}
          value={locales.find((l) => l.code === scope.locale)?.label ?? scope.locale}
          items={locales.map((l) => ({ id: l.code, label: `${l.label} (${l.code})`, checked: l.code === scope.locale, onSelect: () => setScope({ locale: l.code }) }))}
        />
      )}
    </div>
  );
}

export function TopBar({ onMenu }: { onMenu?(): void } = {}) {
  const { t, i18n } = useTranslation();
  const { theme, toggle } = useTheme();
  const auth = useAuth();
  const topBarSlots = useSlot("topBar");
  const locale = activeLocale();
  void i18n.language;
  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-surface-200 bg-white px-2 dark:border-surface-800 dark:bg-surface-950 sm:gap-2 sm:px-3">
      {onMenu && (
        <span className="md:hidden">
          <IconButton label={t("nav.main")} icon={<Menu />} onClick={onMenu} />
        </span>
      )}
      <div className="hidden sm:block">
        <ScopeSwitchers />
      </div>
      <button
        type="button"
        onClick={() => emitShellEvent("search.open")}
        aria-label={t("topbar.search")}
        className="flex h-8 min-w-0 shrink items-center gap-2 rounded-md border border-surface-200 bg-surface-50 px-2.5 text-sm text-surface-400 hover:border-surface-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/60 dark:border-surface-800 dark:bg-surface-900 dark:hover:border-surface-700 sm:ml-1 sm:w-full sm:max-w-xs"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden flex-1 text-left sm:inline">{t("topbar.search")}</span>
        <span className="hidden sm:inline">
          <Kbd>⌘K</Kbd>
        </span>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
        {topBarSlots.map((C, i) => (
          <C key={i} />
        ))}
        <IconButton label={theme === "dark" ? t("topbar.lightMode") : t("topbar.darkMode")} icon={theme === "dark" ? <Sun /> : <Moon />} onClick={toggle} />
        <Dropdown
          align="end"
          trigger={({ ref, onClick }) => <IconButton ref={ref as never} label={t("topbar.language")} icon={<Languages />} onClick={onClick} />}
          items={SUPPORTED_LOCALES.map((l) => ({ id: l, label: LOCALE_LABELS[l], checked: l === locale, onSelect: () => void setActiveLocale(l) }))}
        />
        <Dropdown
          align="end"
          header={
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-surface-900 dark:text-white">{auth.user.name}</div>
              <div className="truncate text-xs text-surface-500">{auth.user.email}</div>
              <div className="mt-0.5 text-2xs text-surface-400">{t("topbar.role", { role: t(`roles.${auth.role}`) })}</div>
            </div>
          }
          trigger={({ ref, onClick }) => (
            <button ref={ref as never} type="button" onClick={onClick} aria-label={t("topbar.userMenu")} className="ml-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/60">
              <Avatar name={auth.user.name} src={auth.user.avatarUrl} size="md" />
            </button>
          )}
          items={[
            { id: "settings", label: t("nav.settings"), icon: <Settings className="h-4 w-4" />, onSelect: () => go(paths.settings()) },
            ...(auth.canSignOut ? [{ id: "signout", label: t("topbar.signOut"), icon: <LogOut className="h-4 w-4" />, separator: true, onSelect: () => void auth.signOut() }] : []),
          ]}
        />
      </div>
    </header>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const overlays = useSlot("globalOverlays");
  const [mobileNav, setMobileNav] = useState(false);
  useEffect(() => setMobileNav(false), [location.pathname, location.search]);
  // Cmd/Ctrl+K opens whatever the search feature registered.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        emitShellEvent("search.open");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-surface-900 dark:bg-surface-950 dark:text-surface-100">
      <Sidebar />
      {mobileNav && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="absolute inset-0 animate-fade-in bg-black/30" aria-hidden="true" onClick={() => setMobileNav(false)} />
          <div className="relative h-full shadow-pop">
            <Sidebar mobile onClose={() => setMobileNav(false)} />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setMobileNav(true)} />
        <main key={location.pathname.split("/").slice(0, 2).join("/")} className="relative min-h-0 flex-1 overflow-auto">
          <Suspense fallback={<Spinner className="mx-auto mt-24" />}>{children}</Suspense>
        </main>
      </div>
      {overlays.map((C, i) => (
        <C key={i} />
      ))}
    </div>
  );
}
