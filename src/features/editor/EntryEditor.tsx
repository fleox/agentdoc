// Editor layout for Markdown entries other than docs (blog posts, pages):
// title, ContentEditor, a front matter form in the side panel, preview,
// Cmd+S / Cmd+P, dirty guard. The caller provides load + save.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, Eye, EyeOff, PanelRight, Save } from "lucide-react";
import { Button, IconButton } from "../../components/ui";
import { runOp } from "../../app/DocsDataContext";
import { useDirtyGuard, useHotkey } from "../../app/useDirtyGuard";
import type { CollectionName, StoredDoc } from "../../data/types";
import { cn } from "../../shared/lib/utils";
import { ContentEditor, ModeToggle, requestMode, type EditorMode } from "./ContentEditor";
import { setKey, type FrontMatter } from "./components/FrontMatterForm";
import { PreviewPane } from "./components/PreviewPane";
import { defaultPanel, readMode, saveMode } from "./DocEditorPage";

export interface EntryEditorProps {
  entry: { id: string; locale: string; path: string; body: string; frontMatter: FrontMatter; updatedAt: number } & Record<string, unknown>;
  collection: CollectionName; // preview draft collection ("blog" | "pages")
  filePath: string;
  back: { to: string; label: string };
  canWrite: boolean;
  save(input: { body: string; frontMatter: FrontMatter }): Promise<unknown>;
  form(props: { value: FrontMatter; onChange(fm: FrontMatter): void; readOnly: boolean }): ReactNode;
  badges?: ReactNode;
}

export function EntryEditor({ entry, collection, filePath, back, canWrite, save, form, badges }: EntryEditorProps) {
  const { t } = useTranslation("editor");
  const [saved, setSaved] = useState({ body: entry.body, fm: entry.frontMatter });
  const [body, setBody] = useState(entry.body);
  const [fm, setFm] = useState<FrontMatter>(entry.frontMatter);
  const [mode, setModeState] = useState<EditorMode>(readMode);
  const [panel, setPanel] = useState<"inspector" | "preview" | null>(defaultPanel);
  const [saving, setSaving] = useState(false);
  const dirty = body !== saved.body || JSON.stringify(fm) !== JSON.stringify(saved.fm);
  useDirtyGuard(dirty);

  useEffect(() => {
    if (dirty) return;
    setSaved({ body: entry.body, fm: entry.frontMatter });
    setBody(entry.body);
    setFm(entry.frontMatter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.updatedAt]);

  const setMode = (m: EditorMode) => {
    setModeState(m);
    saveMode(m);
  };
  const doSave = useCallback(async () => {
    if (!dirty || saving || !canWrite) return;
    setSaving(true);
    const res = await runOp(() => save({ body, frontMatter: fm }), { success: t("saved") });
    setSaving(false);
    if (res !== undefined) setSaved({ body, fm });
  }, [dirty, saving, canWrite, save, body, fm, t]);
  useHotkey("s", () => void doSave());
  useHotkey("p", () => setPanel((p) => (p === "preview" ? "inspector" : "preview")));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-surface-200 px-2 dark:border-surface-800 sm:px-3">
        <nav className="flex min-w-0 items-center gap-1 text-xs text-surface-500" aria-label="Breadcrumb">
          <Link to={back.to} className="hover:text-surface-900 dark:hover:text-white">
            {back.label}
          </Link>
          <ChevronRight className="h-3 w-3" />
          <span className="truncate font-medium text-surface-800 dark:text-surface-100">{(fm.title as string) || entry.path}</span>
        </nav>
        {badges}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <span className={cn("hidden whitespace-nowrap text-xs sm:inline", dirty ? "text-amber-600" : "text-surface-400")}>{dirty ? t("status.unsaved") : t("status.saved")}</span>
          <ModeToggle mode={mode} onChange={(m) => void requestMode(m, body, setMode, t)} />
          <IconButton label={`${t("preview.toggle")} (⌘P)`} active={panel === "preview"} icon={panel === "preview" ? <EyeOff /> : <Eye />} onClick={() => setPanel((p) => (p === "preview" ? "inspector" : "preview"))} />
          <IconButton label={t("inspector.toggle")} active={panel === "inspector"} icon={<PanelRight />} onClick={() => setPanel((p) => (p === "inspector" ? null : "inspector"))} />
          <Button variant="primary" size="sm" icon={<Save />} loading={saving} disabled={!dirty || !canWrite} onClick={() => void doSave()}>
            {t("save")}
          </Button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className={cn("mx-auto w-full px-4 py-5 sm:px-6 sm:py-6", mode === "source" ? "max-w-5xl" : "max-w-3xl")}>
            <input
              aria-label={t("fm.title")}
              value={typeof fm.title === "string" ? fm.title : ""}
              placeholder={t("untitled")}
              readOnly={!canWrite}
              onChange={(e) => setFm((cur) => setKey(cur, "title", e.target.value))}
              className="mb-1 w-full bg-transparent text-3xl font-bold tracking-tight text-surface-900 outline-none placeholder:text-surface-300 dark:text-white dark:placeholder:text-surface-600"
            />
            <p className="mb-5 font-mono text-2xs text-surface-400">{filePath}</p>
            <ContentEditor docKey={entry.id} value={body} onChange={setBody} mode={mode} onModeChange={setModeState} filePath={filePath} readOnly={!canWrite} />
          </div>
        </div>
        {panel === "preview" && (
          <PreviewPane
            className="absolute inset-0 z-20 shrink-0 border-l border-surface-200 dark:border-surface-800 lg:static lg:w-[48%]"
            storeId={entry.id}
            locale={entry.locale}
            patch={{ collection, doc: { ...(entry as unknown as StoredDoc), body, frontMatter: fm } }}
          />
        )}
        {panel === "inspector" && <aside className="absolute inset-y-0 right-0 z-20 w-full max-w-sm shrink-0 overflow-y-auto border-l border-surface-200 bg-white shadow-pop dark:bg-surface-950 lg:static lg:w-80 lg:bg-surface-50/40 lg:shadow-none lg:dark:bg-surface-900/40 p-3 dark:border-surface-800 dark:bg-surface-900/40">{form({ value: fm, onChange: setFm, readOnly: !canWrite })}</aside>}
      </div>
    </div>
  );
}
