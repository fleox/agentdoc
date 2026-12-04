// Doc editor: Markdown WYSIWYG / source, inspector (front matter, lint
// issues, inbound links, translations), live preview. Save = one
// updateDoc (one write / one commit). Cmd+S save, Cmd+P preview.

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, Eye, EyeOff, FileText, FolderInput, MoreHorizontal, PanelRight, Save, Trash2 } from "lucide-react";
import { Badge, Button, Dropdown, EmptyState, IconButton, OpsErrorState, Spinner, Tabs, Kbd } from "../../components/ui";
import { DeleteDocDialog, MoveDocDialog } from "../../components/docs/DocDialogs";
import { runOp, useCan, useDoc, useOps } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { useDirtyGuard, useHotkey } from "../../app/useDirtyGuard";
import { updateDoc } from "../../ops/docs";
import type { LintIssue } from "../../core/types";
import { cn } from "../../shared/lib/utils";
import { ContentEditor, ModeToggle, requestMode, type EditorMode } from "./ContentEditor";
import { DocFrontMatterForm, setKey, type FrontMatter } from "./components/FrontMatterForm";
import { IssuesPanel, LinksPanel, TranslationsPanel, useDocIssues } from "./components/InspectorPanels";
import { PreviewPane } from "./components/PreviewPane";

const MODE_KEY = "agentdoc.editorMode";

// The inspector opens beside the editor on wide screens only (it overlays
// the text on narrow ones).
export function defaultPanel(): "inspector" | null {
  return typeof window === "undefined" || window.matchMedia?.("(min-width: 1024px)").matches !== false ? "inspector" : null;
}

export function readMode(): EditorMode {
  try {
    return localStorage.getItem(MODE_KEY) === "source" ? "source" : "visual";
  } catch {
    return "visual";
  }
}

export function saveMode(m: EditorMode): void {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    // Not persisted.
  }
}

export function DocEditorPage() {
  const { t } = useTranslation("editor");
  const [params] = useSearchParams();
  const id = params.get("id");
  const doc = useDoc(id);
  if (!id) return <EmptyState className="py-24" icon={<FileText />} title={t("noDoc")} />;
  if (doc.error) return <OpsErrorState error={doc.error} className="py-24" />;
  if (!doc.data) return <Spinner className="mx-auto mt-24" />;
  return <DocEditor key={doc.data.storeId} storeId={doc.data.storeId} />;
}

function DocEditor({ storeId }: { storeId: string }) {
  const { t } = useTranslation("editor");
  const ctx = useOps();
  const navigate = useNavigate();
  const canWrite = useCan("docs.write");
  const details = useDoc(storeId).data;
  const [saved, setSaved] = useState(() => ({ body: details?.page.body ?? "", fm: (details?.page.frontMatter ?? {}) as FrontMatter }));
  const [body, setBody] = useState(saved.body);
  const [fm, setFm] = useState<FrontMatter>(saved.fm);
  const [mode, setModeState] = useState<EditorMode>(readMode);
  const [panel, setPanel] = useState<"inspector" | "preview" | null>(defaultPanel);
  const [tab, setTab] = useState("page");
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<"move" | "delete" | null>(null);
  const issues = useDocIssues(details);

  const dirty = body !== saved.body || JSON.stringify(fm) !== JSON.stringify(saved.fm);
  useDirtyGuard(dirty);

  // Remote / other-tab changes while clean: adopt them.
  useEffect(() => {
    if (!details || dirty) return;
    const next = { body: details.page.body, fm: details.page.frontMatter as FrontMatter };
    if (next.body !== saved.body || JSON.stringify(next.fm) !== JSON.stringify(saved.fm)) {
      setSaved(next);
      setBody(next.body);
      setFm(next.fm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details?.page.updatedAt]);

  const setMode = (m: EditorMode) => {
    setModeState(m);
    saveMode(m);
  };

  const save = useCallback(async () => {
    if (!dirty || saving || !canWrite) return;
    setSaving(true);
    const res = await runOp(() => updateDoc(ctx, storeId, { body, frontMatter: fm, replaceFrontMatter: true }), { success: t("saved") });
    setSaving(false);
    if (res) setSaved({ body, fm });
  }, [dirty, saving, canWrite, ctx, storeId, body, fm, t]);

  useHotkey("s", () => void save());
  useHotkey("p", () => setPanel((p) => (p === "preview" ? "inspector" : "preview")));

  const patch = useMemo(() => (details ? { collection: "docs" as const, doc: { ...details.page, body, frontMatter: fm } } : undefined), [details, body, fm]);

  if (!details) return <EmptyState className="py-24" title={t("deleted")} />;

  const applyFix = (issue: LintIssue) => {
    const p = issue.fix?.patch;
    if (p && body.includes(p.find)) setBody(body.replace(p.find, p.replace));
  };

  const crumbs = details.path.split("/").slice(0, -1);
  const issueCount = issues.data?.length ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-surface-200 px-2 dark:border-surface-800 sm:px-3">
        <nav className="flex min-w-0 items-center gap-1 text-xs text-surface-500" aria-label="Breadcrumb">
          <Link to={paths.docs()} className="hover:text-surface-900 dark:hover:text-white">
            {t("breadcrumb.docs")}
          </Link>
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              <ChevronRight className="h-3 w-3" />
              {c}
            </span>
          ))}
          <ChevronRight className="h-3 w-3" />
          <span className="truncate font-medium text-surface-800 dark:text-surface-100">{details.title}</span>
        </nav>
        {details.draft && <Badge color="yellow">{t("badges.draft")}</Badge>}
        {details.unlisted && <Badge color="purple">{t("badges.unlisted")}</Badge>}
        {details.locale && <Badge>{details.locale}</Badge>}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <span className={cn("hidden whitespace-nowrap text-xs sm:inline", dirty ? "text-amber-600" : "text-surface-400")} aria-live="polite">
            {dirty ? t("status.unsaved") : t("status.saved")}
          </span>
          <ModeToggle mode={mode} onChange={(m) => void requestMode(m, body, setMode, t)} />
          <IconButton label={`${t("preview.toggle")} (⌘P)`} active={panel === "preview"} icon={panel === "preview" ? <EyeOff /> : <Eye />} onClick={() => setPanel((p) => (p === "preview" ? "inspector" : "preview"))} />
          <IconButton label={t("inspector.toggle")} active={panel === "inspector"} icon={<PanelRight />} onClick={() => setPanel((p) => (p === "inspector" ? null : "inspector"))} />
          {canWrite && (
            <Dropdown
              align="end"
              trigger={({ ref, onClick }) => <IconButton ref={ref as never} label={t("more")} icon={<MoreHorizontal />} onClick={onClick} />}
              items={[
                { id: "move", label: t("actions.move"), icon: <FolderInput className="h-4 w-4" />, onSelect: () => setDialog("move") },
                { id: "delete", label: t("actions.delete"), icon: <Trash2 className="h-4 w-4" />, danger: true, separator: true, onSelect: () => setDialog("delete") },
              ]}
            />
          )}
          <Button variant="primary" size="sm" icon={<Save />} loading={saving} disabled={!dirty || !canWrite} onClick={() => void save()} title="⌘S">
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
              placeholder={details.title || t("untitled")}
              readOnly={!canWrite}
              onChange={(e) => setFm((cur) => setKey(cur, "title", e.target.value))}
              className="mb-1 w-full bg-transparent text-3xl font-bold tracking-tight text-surface-900 outline-none placeholder:text-surface-300 dark:text-white dark:placeholder:text-surface-600"
            />
            <p className="mb-5 font-mono text-2xs text-surface-400">{details.filePath}</p>
            <ContentEditor docKey={storeId} value={body} onChange={setBody} mode={mode} onModeChange={setModeState} filePath={details.filePath} docPath={details.path} readOnly={!canWrite} />
          </div>
        </div>
        {panel === "preview" && patch && <PreviewPane className="absolute inset-0 z-20 shrink-0 border-l border-surface-200 dark:border-surface-800 lg:static lg:w-[48%]" storeId={storeId} version={details.version} locale={details.locale} patch={patch} />}
        {panel === "inspector" && (
          <aside className="absolute inset-y-0 right-0 z-20 w-full max-w-sm shrink-0 overflow-y-auto border-l border-surface-200 bg-white shadow-pop dark:bg-surface-950 lg:static lg:w-80 lg:bg-surface-50/40 lg:shadow-none lg:dark:bg-surface-900/40 dark:border-surface-800 dark:bg-surface-900/40">
            <Tabs
              className="px-3 pt-2"
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "page", label: t("inspector.page") },
                { id: "issues", label: t("inspector.issues"), count: issueCount || undefined },
                { id: "links", label: t("inspector.links") },
                { id: "translations", label: t("inspector.translations") },
              ]}
            />
            <div className="p-3">
              {tab === "page" && <DocFrontMatterForm value={fm} onChange={setFm} readOnly={!canWrite} />}
              {tab === "issues" && <IssuesPanel issues={issues.data ?? []} error={issues.error} onApplyFix={canWrite ? applyFix : undefined} />}
              {tab === "links" && <LinksPanel doc={details} />}
              {tab === "translations" && <TranslationsPanel doc={details} />}
            </div>
            <p className="px-3 pb-3 text-2xs text-surface-400">
              <Kbd>⌘S</Kbd> {t("save")} · <Kbd>⌘P</Kbd> {t("preview.toggle")}
            </p>
          </aside>
        )}
      </div>
      <MoveDocDialog storeId={storeId} open={dialog === "move"} onClose={() => setDialog(null)} onMoved={(nid) => navigate(paths.editDoc(nid), { replace: true })} />
      <DeleteDocDialog storeId={storeId} title={details.title} open={dialog === "delete"} onClose={() => setDialog(null)} onDeleted={() => navigate(paths.docs())} />
    </div>
  );
}
