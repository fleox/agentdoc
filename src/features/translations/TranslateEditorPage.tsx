// Side-by-side translation editor: the source doc (read-only) next to its
// translation (ContentEditor). Save = saveTranslation (records the source
// hash, so the translation becomes "up to date").
import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, Copy, Save } from "lucide-react";
import { Badge, Button, OpsErrorState, Spinner } from "../../components/ui";
import { runOp, useCan, useOps, useOpsQuery } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { useDirtyGuard, useHotkey } from "../../app/useDirtyGuard";
import { getDoc } from "../../ops/docs";
import { saveTranslation, translationStatus } from "../../ops/locales";
import type { DocDetails } from "../../ops/contract";
import { ContentEditor, ModeToggle, requestMode, type EditorMode } from "../editor/ContentEditor";
import { SourceEditor } from "../editor/components/SourceEditor";

export function TranslateEditorPage() {
  const [params] = useSearchParams();
  const source = params.get("source") ?? "";
  const locale = params.get("locale") ?? "";
  const data = useOpsQuery(
    (ctx) => {
      const src = getDoc(ctx, source);
      const entry = translationStatus(ctx, locale, { version: src.version }).find((e) => e.docId === src.docId);
      const tr = entry?.translationStoreId ? getDoc(ctx, entry.translationStoreId) : null;
      return { src, tr, status: entry?.status ?? "missing" };
    },
    [source, locale],
  );
  if (data.error) return <OpsErrorState error={data.error} className="py-24" />;
  if (!data.data) return <Spinner className="mx-auto mt-24" />;
  return <Translate key={`${source}:${locale}`} locale={locale} {...data.data} />;
}

function Translate({ src, tr, status, locale }: { src: DocDetails; tr: DocDetails | null; status: string; locale: string }) {
  const { t } = useTranslation("translations");
  const ctx = useOps();
  const canWrite = useCan("docs.write");
  const initial = { title: String(tr?.page.frontMatter.title ?? src.page.frontMatter.title ?? src.title ?? ""), body: tr?.page.body ?? "" };
  const [saved, setSaved] = useState(initial);
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [mode, setMode] = useState<EditorMode>("source");
  const [busy, setBusy] = useState(false);
  const dirty = title !== saved.title || body !== saved.body;
  useDirtyGuard(dirty);
  const save = useCallback(async () => {
    if (!canWrite || busy) return;
    setBusy(true);
    const res = await runOp(() => saveTranslation(ctx, { source: src.storeId, locale, version: src.version, title, body }), { success: t("saved") });
    setBusy(false);
    if (res) setSaved({ title, body });
  }, [canWrite, busy, ctx, src, locale, title, body, t]);
  useHotkey("s", () => void save());

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-surface-200 px-3 dark:border-surface-800">
        <nav className="flex min-w-0 items-center gap-1 text-xs text-surface-500">
          <Link to={paths.translations(locale)} className="hover:text-surface-900 dark:hover:text-white">
            {t("title")}
          </Link>
          <ChevronRight className="h-3 w-3" />
          <span className="truncate font-medium text-surface-800 dark:text-surface-100">{src.title}</span>
          <ChevronRight className="h-3 w-3" />
          <span className="font-mono">{locale}</span>
        </nav>
        <Badge color={status === "upToDate" ? "green" : status === "stale" ? "yellow" : "gray"}>{t(`status.${status}`)}</Badge>
        <div className="ml-auto flex items-center gap-1.5">
          {!body && (
            <Button size="sm" icon={<Copy />} onClick={() => setBody(src.page.body)}>
              {t("copySource")}
            </Button>
          )}
          <ModeToggle mode={mode} onChange={(m) => void requestMode(m, body, setMode, (k) => t(k))} />
          <Button variant="primary" size="sm" icon={<Save />} loading={busy} disabled={!canWrite || (!dirty && status === "upToDate")} onClick={() => void save()}>
            {t("save")}
          </Button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto divide-y divide-surface-200 dark:divide-surface-800 md:grid-cols-2 md:divide-x md:divide-y-0 md:overflow-visible">
        <div className="overflow-y-auto bg-surface-50/50 p-5 dark:bg-surface-900/40">
          <p className="mb-1 text-2xs font-semibold uppercase tracking-wide text-surface-400">{t("source", { locale: src.locale })}</p>
          <h2 className="mb-4 text-2xl font-bold">{src.title}</h2>
          <SourceEditor value={src.page.body} onChange={() => undefined} readOnly />
        </div>
        <div className="overflow-y-auto p-5">
          <p className="mb-1 text-2xs font-semibold uppercase tracking-wide text-surface-400">{t("translation", { locale })}</p>
          <input value={title} readOnly={!canWrite} onChange={(e) => setTitle(e.target.value)} aria-label={t("translatedTitle")} className="mb-4 w-full bg-transparent text-2xl font-bold outline-none" />
          <ContentEditor docKey={`${src.storeId}:${locale}`} value={body} onChange={setBody} mode={mode} onModeChange={setMode} filePath={tr?.filePath} docPath={src.path} readOnly={!canWrite} />
        </div>
      </div>
    </div>
  );
}
