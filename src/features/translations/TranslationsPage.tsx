// Translations: locales (add / edit / remove) and the coverage matrix of
// the docs per locale (missing / outdated / up to date, translationStatus),
// opening the side-by-side translation editor.
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Languages, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, confirmDialog, EmptyState, FormField, Input, Modal, OpsErrorState, PageHeader, Select, Spinner } from "../../components/ui";
import { runOp, useCan, useDocs, useOps, useOpsQuery, useScope, useSiteConfig } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { addLocale, listLocales, removeLocale, translationStatus } from "../../ops/locales";
import type { TranslationStatusEntry } from "../../ops/contract";
import { cn } from "../../shared/lib/utils";

const STATUS_CLASS = {
  missing: "bg-surface-100 text-surface-500 dark:bg-surface-800",
  stale: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  upToDate: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
} as const;

export function TranslationsPage() {
  const { t } = useTranslation("translations");
  const ctx = useOps();
  const canWrite = useCan("settings.write");
  const [scope] = useScope();
  const site = useSiteConfig().data;
  const def = site?.i18n.defaultLocale ?? "en";
  const locales = useOpsQuery((c) => listLocales(c));
  const others = (locales.data ?? []).filter((l) => l.code !== def);
  const docs = useDocs({ locale: def });
  const status = useOpsQuery((c) => Object.fromEntries(others.map((l) => [l.code, translationStatus(c, l.code, { version: scope.version })])) as Record<string, TranslationStatusEntry[]>, [others.map((l) => l.code).join(), scope.version]);
  const [params, setParams] = useSearchParams();
  const only = params.get("locale");
  const [adding, setAdding] = useState(false);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const shown = only ? others.filter((l) => l.code === only) : others;

  const byDoc = useMemo(() => {
    const m = new Map<string, Record<string, TranslationStatusEntry>>();
    for (const [code, entries] of Object.entries(status.data ?? {})) for (const e of entries) m.set(e.docId, { ...(m.get(e.docId) ?? {}), [code]: e });
    return m;
  }, [status.data]);

  const coverage = (code: string) => {
    const list = status.data?.[code] ?? [];
    return list.length ? Math.round((list.filter((e) => e.status === "upToDate").length / list.length) * 100) : 0;
  };

  return (
    <div>
      <PageHeader
        icon={<Languages />}
        title={t("title")}
        description={t("subtitle", { locale: def })}
        actions={
          canWrite ? (
            <Button size="sm" variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
              {t("addLocale")}
            </Button>
          ) : undefined
        }
      />
      <div className="space-y-6 p-4 sm:p-6">
        {locales.error ? (
          <OpsErrorState error={locales.error} />
        ) : !locales.data ? (
          <Spinner className="mx-auto" />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {locales.data.map((l) => (
                <div key={l.code} className={cn("rounded-lg border p-3", only === l.code ? "border-surface-900 dark:border-white" : "border-surface-200 dark:border-surface-800")}>
                  <div className="flex items-center gap-2">
                    <button type="button" className="text-left text-sm font-semibold hover:underline" onClick={() => setParams(l.code === def || only === l.code ? {} : { locale: l.code })}>
                      {l.label}
                    </button>
                    <span className="font-mono text-xs text-surface-400">{l.code}</span>
                    {l.code === def && <Badge color="blue">{t("default")}</Badge>}
                    {l.direction === "rtl" && <Badge>RTL</Badge>}
                    {canWrite && l.code !== def && (
                      <button
                        type="button"
                        aria-label={t("remove")}
                        className="ml-auto text-surface-400 hover:text-red-600"
                        onClick={async () => {
                          if (await confirmDialog({ title: t("removeTitle", { label: l.label }), description: t("removeHint"), danger: true })) await runOp(() => removeLocale(ctx, l.code, { deleteTranslations: false }), { success: t("removed") });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {l.code !== def && (
                    <div className="mt-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-100 dark:bg-surface-800">
                        <div className="h-full bg-emerald-500" style={{ width: `${coverage(l.code)}%` }} />
                      </div>
                      <p className="mt-1 text-2xs text-surface-500">{t("coverage", { pct: coverage(l.code) })}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {others.length === 0 ? (
              <EmptyState icon={<Languages />} title={t("empty.title")} description={t("empty.hint")} />
            ) : status.error ? (
              <OpsErrorState error={status.error} />
            ) : (
              <div className="rounded-lg border border-surface-200 dark:border-surface-800">
                <div className="flex items-center gap-3 border-b border-surface-200 px-3 py-2 dark:border-surface-800">
                  <h2 className="text-sm font-semibold">{t("matrix")}</h2>
                  <Checkbox label={t("onlyMissing")} checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-2xs uppercase tracking-wide text-surface-500">
                        <th className="px-3 py-2 font-medium">{t("doc")}</th>
                        {shown.map((l) => (
                          <th key={l.code} className="px-3 py-2 font-medium">
                            {l.code}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(docs.data ?? [])
                        .filter((d) => !onlyMissing || shown.some((l) => (byDoc.get(d.docId)?.[l.code]?.status ?? "missing") !== "upToDate"))
                        .map((d) => (
                          <tr key={d.storeId} className="border-t border-surface-100 dark:border-surface-800">
                            <td className="px-3 py-1.5">
                              <div className="truncate">{d.title}</div>
                              <div className="font-mono text-2xs text-surface-400">{d.docId}</div>
                            </td>
                            {shown.map((l) => {
                              const st = byDoc.get(d.docId)?.[l.code]?.status ?? "missing";
                              return (
                                <td key={l.code} className="px-3 py-1.5">
                                  <Link to={paths.translate(d.storeId, l.code)} className={cn("inline-block rounded px-1.5 py-0.5 text-xs font-medium hover:ring-1 hover:ring-surface-400", STATUS_CLASS[st])}>
                                    {t(`status.${st}`)}
                                  </Link>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {adding && <AddLocaleDialog onClose={() => setAdding(false)} />}
    </div>
  );
}

const COMMON = [
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["it", "Italiano"],
  ["pt-BR", "Português (Brasil)"],
  ["ja", "日本語"],
  ["zh-Hans", "简体中文"],
  ["ko", "한국어"],
  ["ar", "العربية"],
  ["en", "English"],
];

function AddLocaleDialog({ onClose }: { onClose(): void }) {
  const { t } = useTranslation("translations");
  const ctx = useOps();
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [direction, setDirection] = useState<"ltr" | "rtl">("ltr");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title={t("addLocale")}
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={!code.trim() || !label.trim()}
          onClick={async () => {
            setBusy(true);
            const ok = await runOp(() => addLocale(ctx, { code: code.trim(), label: label.trim(), direction }), { success: t("added") });
            setBusy(false);
            if (ok) onClose();
          }}
        >
          {t("add")}
        </Button>
      }
    >
      <form data-form-type="other" className="space-y-3" onSubmit={(e) => e.preventDefault()}>
        <div className="flex flex-wrap gap-1">
          {COMMON.map(([c, l]) => (
            <button
              key={c}
              type="button"
              className="rounded border border-surface-200 px-2 py-0.5 text-xs hover:bg-surface-50 dark:border-surface-700 dark:hover:bg-surface-800"
              onClick={() => {
                setCode(c);
                setLabel(l);
                setDirection(c === "ar" ? "rtl" : "ltr");
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[8rem_1fr_6rem] gap-2">
          <FormField label={t("fields.code")} htmlFor="loc-code">
            <Input id="loc-code" className="font-mono" value={code} placeholder="fr" onChange={(e) => setCode(e.target.value)} />
          </FormField>
          <FormField label={t("fields.label")} htmlFor="loc-label">
            <Input id="loc-label" value={label} placeholder="Français" onChange={(e) => setLabel(e.target.value)} />
          </FormField>
          <FormField label={t("fields.direction")} htmlFor="loc-dir">
            <Select id="loc-dir" value={direction} onChange={(e) => setDirection(e.target.value as "ltr" | "rtl")} options={[{ value: "ltr", label: "LTR" }, { value: "rtl", label: "RTL" }]} />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}
