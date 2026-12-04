// Settings → Extensions: install a ZIP (drag & drop or file picker) after a
// manifest review and an explicit "I trust the author" checkbox; enable /
// disable, use a theme as the site theme, open a module's settings page,
// export as ZIP, uninstall. Installing code is never an AI tool.

import { useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { Download, PackagePlus, Palette, Settings2, Trash2, Upload } from "lucide-react";
import { runOp, useDocsData, useOpsQuery } from "../../app/DocsDataContext";
import { Badge, Button, Checkbox, confirmDialog, downloadBlob, EmptyState, Note, SectionCard, Switch } from "../../components/ui";
import { isSafeMode } from "../../extensions/safeMode";
import { packExtension, readExtensionZip } from "../../extensions/package";
import { getModuleSettingsPage, listLoadedExtensions, subscribeLoadedExtensions } from "../../extensions/registry";
import type { ExtensionPackage } from "../../extensions/types";
import { getExtensionPackage, installExtension, listExtensions, selectTheme, setExtensionEnabled, uninstallExtension, type ExtensionSummary } from "../../ops/extensions";
import { cn } from "../../shared/lib/utils";

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const bytes = (s?: string) => (s ? new TextEncoder().encode(s).length : 0);

function useLoaded() {
  return useSyncExternalStore(subscribeLoadedExtensions, listLoadedExtensions, listLoadedExtensions);
}

function Review({ pkg, existing, onDone }: { pkg: ExtensionPackage; existing?: ExtensionSummary; onDone(): void }) {
  const { t } = useTranslation("customize");
  const { ctx } = useDocsData();
  const [trust, setTrust] = useState(false);
  const [busy, setBusy] = useState(false);
  const m = pkg.manifest;
  const rows: [string, string][] = [
    [t("extensions.version"), existing ? `${m.version} · ${t("extensions.upgradeFrom", { version: existing.version })}` : m.version],
    [t("extensions.author"), m.author ?? t("extensions.unknownAuthor")],
    ...(m.homepage ? ([[t("extensions.homepage"), m.homepage]] as [string, string][]) : []),
    [t("extensions.size"), [bytes(pkg.files["bundle.js"]), bytes(pkg.files["style.css"]), bytes(pkg.files["client.js"])].filter(Boolean).map(kb).join(" + ")],
  ];
  return (
    <div className="space-y-3 py-4">
      <div className="flex items-center gap-2">
        <Badge>{t(`extensions.kind.${m.kind}`)}</Badge>
        <span className="font-semibold">{m.name}</span>
        <code className="text-xs text-surface-500">{m.id}</code>
      </div>
      {m.description ? <p className="text-sm text-surface-600 dark:text-surface-300">{m.description}</p> : null}
      <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-surface-500">{k}</dt>
            <dd className="break-all">{v}</dd>
          </div>
        ))}
      </dl>
      {pkg.files["client.js"] ? <Note tone="warning">{t("extensions.clientWarning", { size: kb(bytes(pkg.files["client.js"])) })}</Note> : null}
      <Checkbox checked={trust} onChange={(e) => setTrust(e.target.checked)} label={t("extensions.trust")} />
      <div className="flex gap-2">
        <Button
          variant="primary"
          icon={<PackagePlus />}
          disabled={!trust}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            const res = await runOp(() => installExtension(ctx, pkg), { success: t("extensions.installed", { name: m.name, version: m.version }) });
            setBusy(false);
            if (res) onDone();
          }}
        >
          {t("extensions.install")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("extensions.cancel")}
        </Button>
      </div>
    </div>
  );
}

function Row({ ext, status, error, open, onToggleSettings }: { ext: ExtensionSummary; status?: string; error?: string; open: boolean; onToggleSettings(): void }) {
  const { t } = useTranslation("customize");
  const { ctx } = useDocsData();
  const SettingsPage = open ? getModuleSettingsPage(ext.id) : undefined;
  const state = status ?? (ext.enabled ? "pending" : "disabled");
  return (
    <div className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Switch checked={ext.enabled} label={t("extensions.enabled")} onChange={(enabled) => void runOp(() => setExtensionEnabled(ctx, ext.id, enabled))} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{ext.name}</span>
            <span className="text-xs text-surface-500">{ext.version}</span>
            <Badge>{t(`extensions.kind.${ext.kind}`)}</Badge>
            {ext.selected ? <Badge color="green">{t("extensions.siteTheme")}</Badge> : null}
            <span className={cn("text-xs", state === "error" || state === "incompatible" ? "text-red-600" : "text-surface-500")} title={error}>
              {t(`extensions.status.${state}`, { defaultValue: state })}
            </span>
          </div>
          <p className="truncate text-xs text-surface-500">{ext.description}</p>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ext.kind === "theme" && !ext.selected ? (
            <Button size="sm" icon={<Palette />} disabled={!ext.enabled} onClick={() => void runOp(() => selectTheme(ctx, ext.id), { success: t("extensions.themeSelected", { name: ext.name }) })}>
              {t("extensions.useTheme")}
            </Button>
          ) : null}
          {ext.kind === "module" ? (
            <Button size="sm" icon={<Settings2 />} onClick={onToggleSettings}>
              {open ? t("extensions.hideSettings") : t("extensions.settings")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            icon={<Download />}
            onClick={async () => {
              const pkg = getExtensionPackage(ctx, ext.id);
              const zip = await packExtension(pkg);
              downloadBlob(`${ext.id}-${ext.version}.zip`, new Blob([zip as BlobPart], { type: "application/zip" }));
            }}
          >
            {t("extensions.export")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 />}
            onClick={async () => {
              if (await confirmDialog({ title: t("extensions.uninstall"), description: t("extensions.uninstallConfirm", { name: ext.name }), danger: true })) {
                await runOp(() => uninstallExtension(ctx, ext.id), { success: t("extensions.uninstalled", { name: ext.name }) });
              }
            }}
          >
            {t("extensions.uninstall")}
          </Button>
        </div>
      </div>
      {open ? <div className="mt-3 rounded-md border border-surface-200 p-3 dark:border-surface-700">{SettingsPage ? <SettingsPage /> : <Note>{t("extensions.noSettings")}</Note>}</div> : null}
    </div>
  );
}

export function ExtensionsSection() {
  const { t } = useTranslation("customize");
  const list = useOpsQuery((c) => listExtensions(c));
  const loaded = useLoaded();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ExtensionPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const safe = isSafeMode();

  const read = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      setPending(await readExtensionZip(file));
    } catch (err) {
      setPending(null);
      setError(t("extensions.readError", { message: (err as Error).message }));
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    void read(e.dataTransfer.files?.[0]);
  };
  const extensions = list.data ?? [];

  return (
    <SectionCard title={t("extensions.title")} description={t("extensions.hint")}>
      {safe ? (
        <div className="py-3">
          <Note tone="warning">{t("safeMode")}</Note>
        </div>
      ) : null}
      <div className="py-4">
        {pending ? (
          <Review pkg={pending} existing={extensions.find((x) => x.id === pending.manifest.id)} onDone={() => setPending(null)} />
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={cn("flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm text-surface-500", drag ? "border-accent-500 bg-accent-50 dark:bg-accent-500/10" : "border-surface-200 dark:border-surface-700")}
          >
            <Upload className="h-5 w-5" />
            <span>{t("extensions.drop")}</span>
            <input ref={input} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => void read(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
            <Button size="sm" onClick={() => input.current?.click()}>
              {t("extensions.choose")}
            </Button>
          </div>
        )}
        {error ? (
          <Note tone="danger" className="mt-3">
            {error}
          </Note>
        ) : null}
      </div>
      {extensions.length ? (
        extensions.map((ext) => {
          const st = loaded.find((l) => l.id === ext.id);
          return <Row key={ext.id} ext={ext} status={st?.status} error={st?.error} open={openId === ext.id} onToggleSettings={() => setOpenId(openId === ext.id ? null : ext.id)} />;
        })
      ) : (
        <div className="py-4">
          <EmptyState title={t("extensions.empty")} description={t("extensions.emptyHint")} />
        </div>
      )}
    </SectionCard>
  );
}
