// Navigation: navbar items, footer columns + copyright, announcement bar
// (site config). One save = one updateSiteConfig.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Menu as MenuIcon, Plus, Save, Trash2, X } from "lucide-react";
import { Button, Checkbox, FieldRow, IconButton, Input, OpsErrorState, PageHeader, SectionCard, Select, Spinner } from "../../components/ui";
import { runOp, useCan, useOps, useSiteConfig } from "../../app/DocsDataContext";
import { useDirtyGuard, useHotkey } from "../../app/useDirtyGuard";
import { updateSiteConfig } from "../../ops/site";
import type { FooterLinkColumn, NavbarItem, SiteConfig } from "../../core/types";

type Draft = Pick<SiteConfig, "navbar" | "footer" | "announcementBar">;

const NAV_TYPES: NonNullable<NavbarItem["type"]>[] = ["default", "docSidebar", "doc", "dropdown", "docsVersionDropdown", "localeDropdown", "search", "html"];

function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function NavigationPage() {
  const { t } = useTranslation("navigation");
  const site = useSiteConfig();
  if (site.error) return <OpsErrorState error={site.error} className="py-24" />;
  if (!site.data) return <Spinner className="mx-auto mt-24" />;
  return <NavigationEditor key={site.data.updatedAt ?? 0} site={site.data} title={t("title")} />;
}

function NavigationEditor({ site, title }: { site: SiteConfig; title: string }) {
  const { t } = useTranslation("navigation");
  const ctx = useOps();
  const canWrite = useCan("settings.write");
  const initial: Draft = { navbar: site.navbar ?? { items: [] }, footer: site.footer ?? null, announcementBar: site.announcementBar ?? null };
  const [draft, setDraft] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  useDirtyGuard(dirty);
  useEffect(() => setDraft(initial), [site.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!dirty) return;
    setBusy(true);
    await runOp(() => updateSiteConfig(ctx, draft as unknown as Record<string, unknown>), { success: t("saved") });
    setBusy(false);
  };
  useHotkey("s", () => void save());

  const items = draft.navbar.items ?? [];
  const setItems = (next: NavbarItem[]) => setDraft((d) => ({ ...d, navbar: { ...d.navbar, items: next } }));
  const setItem = (i: number, patch: Partial<NavbarItem>) => setItems(items.map((it, j) => (j === i ? clean({ ...it, ...patch }) : it)));
  const columns = draft.footer?.links ?? [];
  const setFooter = (patch: Partial<NonNullable<SiteConfig["footer"]>>) => setDraft((d) => ({ ...d, footer: { links: [], ...(d.footer ?? {}), ...patch } }));
  const setColumns = (next: FooterLinkColumn[]) => setFooter({ links: next });
  const bar = draft.announcementBar;

  return (
    <div>
      <PageHeader
        icon={<MenuIcon />}
        title={title}
        actions={
          canWrite ? (
            <Button size="sm" variant="primary" icon={<Save />} loading={busy} disabled={!dirty} onClick={() => void save()}>
              {t("save")}
            </Button>
          ) : undefined
        }
      />
      <fieldset disabled={!canWrite} className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        <SectionCard
          title={t("navbar.title")}
          description={t("navbar.hint")}
          actions={
            <Button size="xs" icon={<Plus />} onClick={() => setItems([...items, { type: "default", label: t("navbar.newItem"), to: "/", position: "left" }])}>
              {t("navbar.add")}
            </Button>
          }
        >
          <FieldRow label={t("navbar.siteTitle")}>
            <Input value={draft.navbar.title ?? ""} onChange={(e) => setDraft((d) => ({ ...d, navbar: { ...d.navbar, title: e.target.value || undefined } }))} />
          </FieldRow>
          <FieldRow label={t("navbar.logo")} help={t("navbar.logoHelp")}>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="img/logo.svg" value={draft.navbar.logo?.src ?? ""} onChange={(e) => setDraft((d) => ({ ...d, navbar: { ...d.navbar, logo: e.target.value ? { ...(d.navbar.logo ?? {}), src: e.target.value } : undefined } }))} />
              <Input placeholder={t("navbar.logoDark")} value={draft.navbar.logo?.srcDark ?? ""} disabled={!draft.navbar.logo?.src} onChange={(e) => setDraft((d) => ({ ...d, navbar: { ...d.navbar, logo: { ...(d.navbar.logo ?? { src: "" }), srcDark: e.target.value || undefined } } }))} />
            </div>
          </FieldRow>
          <div className="space-y-2 py-3">
            {items.length === 0 && <p className="text-xs text-surface-500">{t("navbar.empty")}</p>}
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-[8.5rem_1fr_1fr_5.5rem_auto] items-center gap-2 rounded-md border border-surface-200 p-2 dark:border-surface-800">
                <Select aria-label={t("navbar.type")} value={it.type ?? "default"} onChange={(e) => setItem(i, { type: e.target.value as NavbarItem["type"] })} options={NAV_TYPES.map((x) => ({ value: x, label: t(`navbar.types.${x}`) }))} />
                <Input aria-label={t("navbar.label")} placeholder={t("navbar.label")} value={it.label ?? ""} onChange={(e) => setItem(i, { label: e.target.value })} />
                {it.type === "docSidebar" ? (
                  <Input aria-label={t("navbar.sidebarId")} placeholder={t("navbar.sidebarId")} value={it.sidebarId ?? ""} onChange={(e) => setItem(i, { sidebarId: e.target.value })} />
                ) : it.type === "doc" ? (
                  <Input aria-label={t("navbar.docId")} placeholder={t("navbar.docId")} value={it.docId ?? ""} onChange={(e) => setItem(i, { docId: e.target.value })} />
                ) : it.type === "html" ? (
                  <Input aria-label="HTML" placeholder="<b>…</b>" value={it.value ?? ""} onChange={(e) => setItem(i, { value: e.target.value })} />
                ) : (
                  <Input aria-label={t("navbar.link")} placeholder="/docs/intro or https://…" value={it.href ?? it.to ?? ""} onChange={(e) => setItem(i, /^https?:/.test(e.target.value) ? { href: e.target.value, to: undefined } : { to: e.target.value, href: undefined })} />
                )}
                <Select aria-label={t("navbar.position")} value={it.position ?? "left"} onChange={(e) => setItem(i, { position: e.target.value as "left" | "right" })} options={[{ value: "left", label: t("navbar.left") }, { value: "right", label: t("navbar.right") }]} />
                <div className="flex">
                  <IconButton size="xs" label={t("up")} icon={<ArrowUp />} onClick={() => setItems(move(items, i, -1))} />
                  <IconButton size="xs" label={t("down")} icon={<ArrowDown />} onClick={() => setItems(move(items, i, 1))} />
                  <IconButton size="xs" label={t("remove")} icon={<Trash2 />} onClick={() => setItems(items.filter((_, j) => j !== i))} />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title={t("footer.title")}
          description={t("footer.hint")}
          actions={
            <Button size="xs" icon={<Plus />} onClick={() => setColumns([...columns, { title: t("footer.newColumn"), items: [] }])}>
              {t("footer.addColumn")}
            </Button>
          }
        >
          <FieldRow label={t("footer.style")}>
            <Select value={draft.footer?.style ?? "dark"} onChange={(e) => setFooter({ style: e.target.value as "light" | "dark" })} options={[{ value: "light", label: t("footer.light") }, { value: "dark", label: t("footer.dark") }]} />
          </FieldRow>
          <FieldRow label={t("footer.copyright")}>
            <Input value={draft.footer?.copyright ?? ""} onChange={(e) => setFooter({ copyright: e.target.value || undefined })} />
          </FieldRow>
          <div className="grid gap-3 py-3 sm:grid-cols-2 lg:grid-cols-3">
            {columns.map((col, ci) => (
              <div key={ci} className="space-y-2 rounded-md border border-surface-200 p-2 dark:border-surface-800">
                <div className="flex items-center gap-1">
                  <Input className="font-medium" aria-label={t("footer.columnTitle")} value={col.title ?? ""} onChange={(e) => setColumns(columns.map((c, j) => (j === ci ? { ...c, title: e.target.value } : c)))} />
                  <IconButton size="xs" label={t("remove")} icon={<X />} onClick={() => setColumns(columns.filter((_, j) => j !== ci))} />
                </div>
                {col.items.map((link, li) => (
                  <div key={li} className="flex items-center gap-1">
                    <Input className="h-7 text-xs" placeholder={t("navbar.label")} value={link.label} onChange={(e) => setColumns(columns.map((c, j) => (j === ci ? { ...c, items: c.items.map((x, k) => (k === li ? { ...x, label: e.target.value } : x)) } : c)))} />
                    <Input
                      className="h-7 font-mono text-xs"
                      placeholder="/docs or https://"
                      value={link.href ?? link.to ?? ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        const patch = /^https?:/.test(v) ? { href: v, to: undefined } : { to: v, href: undefined };
                        setColumns(columns.map((c, j) => (j === ci ? { ...c, items: c.items.map((x, k) => (k === li ? clean({ ...x, ...patch }) : x)) } : c)));
                      }}
                    />
                    <IconButton size="xs" label={t("remove")} icon={<X />} onClick={() => setColumns(columns.map((c, j) => (j === ci ? { ...c, items: c.items.filter((_, k) => k !== li) } : c)))} />
                  </div>
                ))}
                <Button size="xs" variant="ghost" icon={<Plus />} onClick={() => setColumns(columns.map((c, j) => (j === ci ? { ...c, items: [...c.items, { label: t("footer.newLink"), to: "/" }] } : c)))}>
                  {t("footer.addLink")}
                </Button>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title={t("announcement.title")} description={t("announcement.hint")}>
          <FieldRow label={t("announcement.enabled")}>
            <Checkbox checked={!!bar} onChange={(e) => setDraft((d) => ({ ...d, announcementBar: e.target.checked ? { id: `announcement-${Date.now().toString(36)}`, content: "", isCloseable: true } : null }))} />
          </FieldRow>
          {bar && (
            <>
              <FieldRow label={t("announcement.content")} help={t("announcement.contentHelp")}>
                <Input value={bar.content} onChange={(e) => setDraft((d) => ({ ...d, announcementBar: { ...bar, content: e.target.value } }))} />
              </FieldRow>
              <FieldRow label={t("announcement.colors")}>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs">
                    <input type="color" value={bar.backgroundColor ?? "#20232a"} onChange={(e) => setDraft((d) => ({ ...d, announcementBar: { ...bar, backgroundColor: e.target.value } }))} />
                    {t("announcement.background")}
                  </label>
                  <label className="flex items-center gap-1.5 text-xs">
                    <input type="color" value={bar.textColor ?? "#ffffff"} onChange={(e) => setDraft((d) => ({ ...d, announcementBar: { ...bar, textColor: e.target.value } }))} />
                    {t("announcement.text")}
                  </label>
                </div>
              </FieldRow>
              <FieldRow label={t("announcement.closeable")}>
                <Checkbox checked={bar.isCloseable !== false} onChange={(e) => setDraft((d) => ({ ...d, announcementBar: { ...bar, isCloseable: e.target.checked } }))} />
              </FieldRow>
              <div className="py-3">
                <div className="rounded px-3 py-2 text-center text-sm" style={{ background: bar.backgroundColor ?? "#20232a", color: bar.textColor ?? "#fff" }} dangerouslySetInnerHTML={{ __html: escapeBasic(bar.content || t("announcement.preview")) }} />
              </div>
            </>
          )}
        </SectionCard>
      </fieldset>
    </div>
  );
}

function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as T;
}

// Announcement content may hold simple HTML (Docusaurus); the preview only
// keeps <b>, <i>, <a> to stay safe.
function escapeBasic(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/&lt;(\/?)(b|strong|i|em)&gt;/g, "<$1$2>")
    .replace(/&lt;a [^&]*&gt;/g, '<a style="text-decoration:underline">')
    .replace(/&lt;\/a&gt;/g, "</a>");
}
