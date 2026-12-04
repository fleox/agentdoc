// Docs explorer: the folder tree (drag & drop reordering → reorderDocs) or
// the resolved sidebars, filters (drafts, unlisted, lint issues), create
// doc / category, move / rename, delete — for the active version × locale.

import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertCircle, BookOpen, ChevronRight, FilePlus2, FileText, Folder, FolderOpen, FolderPlus, GripVertical, ListTree, MoreHorizontal, PanelsTopLeft, Search, Trash2, FolderInput, ExternalLink, Link as LinkIcon, Braces } from "lucide-react";
import { Badge, Button, Dropdown, EmptyState, IconButton, Input, OpsErrorState, PageHeader, Spinner, Tabs } from "../../components/ui";
import { CreateDocDialog, DeleteDocDialog, MoveDocDialog } from "../../components/docs/DocDialogs";
import { runOp, useCan, useDocs, useOps, useOpsQuery, useScope } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { listCategories } from "../../ops/categories";
import { reorderDocs } from "../../ops/docs";
import { lintProject } from "../../ops/lint";
import { getResolvedSidebars } from "../../ops/sidebars";
import type { ResolvedSidebarItem } from "../../core/types";
import type { DocSummary } from "../../ops/contract";
import { cn, formatRelative } from "../../shared/lib/utils";
import { activeLocale } from "../../i18n";
import { buildTree, filterTree, nodePath, type TreeNode } from "./tree";
import { SidebarsJsonDialog } from "./SidebarsJsonDialog";
import { useShellEvent } from "../../app/shellEvents";

type Filter = "all" | "drafts" | "unlisted" | "issues";
type Dialog = { kind: "create"; dir: string; what: "doc" | "category" } | { kind: "move"; storeId: string } | { kind: "delete"; storeId: string; title: string } | { kind: "sidebars" } | null;

export function DocsPage() {
  const { t } = useTranslation("docs");
  const [scope] = useScope();
  const navigate = useNavigate();
  const canWrite = useCan("docs.write");
  const [view, setView] = useState<"folders" | "sidebar">("folders");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const docs = useDocs();
  const categories = useOpsQuery((ctx) => listCategories(ctx, scope), [scope.version, scope.locale]);
  const lint = useOpsQuery((ctx) => lintProject(ctx, scope), [scope.version, scope.locale]);
  const issuesByDoc = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of lint.data?.issues ?? []) if (i.docId && i.severity !== "info") m.set(i.docId, (m.get(i.docId) ?? 0) + 1);
    return m;
  }, [lint.data]);

  const tree = useMemo(() => {
    if (!docs.data) return [];
    const full = buildTree(docs.data, categories.data ?? []);
    const q = query.trim().toLowerCase();
    const keep = (d: DocSummary) =>
      (!q || d.title.toLowerCase().includes(q) || d.path.toLowerCase().includes(q)) &&
      (filter === "all" || (filter === "drafts" && d.draft) || (filter === "unlisted" && d.unlisted) || (filter === "issues" && (issuesByDoc.get(d.storeId) ?? 0) > 0));
    return q || filter !== "all" ? filterTree(full, keep) : full;
  }, [docs.data, categories.data, query, filter, issuesByDoc]);

  const counts = useMemo(() => {
    const list = docs.data ?? [];
    return { all: list.length, drafts: list.filter((d) => d.draft).length, unlisted: list.filter((d) => d.unlisted).length, issues: list.filter((d) => (issuesByDoc.get(d.storeId) ?? 0) > 0).length };
  }, [docs.data, issuesByDoc]);

  const open = (storeId: string) => navigate(paths.editDoc(storeId));
  useShellEvent("docs.new", () => canWrite && setDialog({ kind: "create", dir: "", what: "doc" }));
  const actions = { open, setDialog, canWrite, issuesByDoc };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        icon={<BookOpen />}
        title={t("title")}
        description={docs.data ? t("count", { count: docs.data.length }) : undefined}
        actions={
          canWrite ? (
            <>
              <Button size="sm" icon={<FolderPlus />} onClick={() => setDialog({ kind: "create", dir: "", what: "category" })}>
                {t("newCategory")}
              </Button>
              <Button size="sm" variant="primary" icon={<FilePlus2 />} onClick={() => setDialog({ kind: "create", dir: "", what: "doc" })}>
                {t("newDoc")}
              </Button>
            </>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-center gap-2 border-b border-surface-200 px-6 py-2 dark:border-surface-800">
        <Tabs
          value={view}
          onChange={(v) => setView(v as "folders" | "sidebar")}
          tabs={[
            { id: "folders", label: t("views.folders"), icon: <FolderOpen className="h-3.5 w-3.5" /> },
            { id: "sidebar", label: t("views.sidebar"), icon: <PanelsTopLeft className="h-3.5 w-3.5" /> },
          ]}
        />
        {view === "folders" && (
          <>
            <Input icon={<Search />} className="h-7 w-56" placeholder={t("filter")} value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="flex items-center gap-1">
              {(["all", "drafts", "unlisted", "issues"] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={cn("h-7 rounded-md px-2 text-xs font-medium", filter === f ? "bg-surface-900 text-white dark:bg-white dark:text-surface-900" : "text-surface-600 hover:bg-surface-100 dark:text-surface-300 dark:hover:bg-surface-800")}
                >
                  {t(`filters.${f}`)} <span className="opacity-60">{counts[f]}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {view === "sidebar" && canWrite && (
          <Button size="sm" className="ml-auto" icon={<Braces />} onClick={() => setDialog({ kind: "sidebars" })}>
            {t("sidebars.editJson")}
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {view === "sidebar" ? (
          <SidebarView onOpen={open} />
        ) : docs.error ? (
          <OpsErrorState error={docs.error} />
        ) : !docs.data ? (
          <Spinner className="mx-auto mt-10" />
        ) : docs.data.length === 0 ? (
          <EmptyState
            icon={<FileText />}
            title={t("empty.title")}
            description={t("empty.hint")}
            action={
              canWrite ? (
                <Button variant="primary" icon={<FilePlus2 />} onClick={() => setDialog({ kind: "create", dir: "", what: "doc" })}>
                  {t("newDoc")}
                </Button>
              ) : undefined
            }
          />
        ) : tree.length === 0 ? (
          <EmptyState icon={<Search />} title={t("noMatch")} />
        ) : (
          <div role="tree" aria-label={t("title")} className="w-full">
            <NodeList nodes={tree} dir="" depth={0} sortable={canWrite && filter === "all" && !query} actions={actions} />
          </div>
        )}
      </div>
      {dialog?.kind === "create" && <CreateDocDialog open dir={dialog.dir} kind={dialog.what} onClose={() => setDialog(null)} onCreated={open} />}
      {dialog?.kind === "move" && <MoveDocDialog open storeId={dialog.storeId} onClose={() => setDialog(null)} />}
      {dialog?.kind === "delete" && <DeleteDocDialog open storeId={dialog.storeId} title={dialog.title} onClose={() => setDialog(null)} />}
      {dialog?.kind === "sidebars" && <SidebarsJsonDialog onClose={() => setDialog(null)} />}
    </div>
  );
}

interface Actions {
  open(storeId: string): void;
  setDialog(d: Dialog): void;
  canWrite: boolean;
  issuesByDoc: Map<string, number>;
}

function NodeList({ nodes, dir, depth, sortable, actions }: { nodes: TreeNode[]; dir: string; depth: number; sortable: boolean; actions: Actions }) {
  const ctx = useOps();
  const [scope] = useScope();
  const [order, setOrder] = useState<string[] | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const keys = nodes.map((n) => n.key);
  const ordered = order && order.length === keys.length && order.every((k) => keys.includes(k)) ? order.map((k) => nodes.find((n) => n.key === k)!) : nodes;

  const onDragEnd = async (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = ordered.findIndex((n) => n.key === e.active.id);
    const to = ordered.findIndex((n) => n.key === e.over!.id);
    const next = arrayMove(ordered, from, to);
    setOrder(next.map((n) => n.key));
    const ok = await runOp(() => reorderDocs(ctx, dir, next.map(nodePath), scope));
    if (!ok) setOrder(null);
  };

  const rows = ordered.map((n) => <TreeRow key={n.key} node={n} depth={depth} sortable={sortable} actions={actions} />);
  if (!sortable) return <div role="group">{rows}</div>;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => void onDragEnd(e)}>
      <SortableContext items={ordered.map((n) => n.key)} strategy={verticalListSortingStrategy}>
        <div role="group">{rows}</div>
      </SortableContext>
    </DndContext>
  );
}

function TreeRow({ node, depth, sortable, actions }: { node: TreeNode; depth: number; sortable: boolean; actions: Actions }) {
  const { t } = useTranslation("docs");
  const [open, setOpen] = useState(depth < 1);
  const s = useSortable({ id: node.key, disabled: !sortable });
  const style = { transform: CSS.Transform.toString(s.transform), transition: s.transition };
  const pad = { paddingLeft: `${depth * 18 + 4}px` };
  const grip = sortable ? (
    <span {...s.attributes} {...s.listeners} className="flex h-6 w-4 shrink-0 cursor-grab items-center justify-center text-surface-300 opacity-0 focus-visible:opacity-100 group-hover:opacity-100" aria-label={t("drag")}>
      <GripVertical className="h-3.5 w-3.5" />
    </span>
  ) : (
    <span className="w-4 shrink-0" />
  );

  if (node.kind === "dir") {
    return (
      <div ref={s.setNodeRef} style={style} className={cn(s.isDragging && "relative z-10 opacity-80")} role="treeitem" aria-expanded={open}>
        <div className="group flex h-8 items-center gap-1 rounded-md pr-2 hover:bg-surface-50 dark:hover:bg-surface-900" style={pad}>
          {grip}
          <button type="button" onClick={() => setOpen((o) => !o)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-sm font-medium">
            <span className="inline-flex">
              <ChevronRight className={cn("h-3.5 w-3.5 text-surface-400 transition-transform", open && "rotate-90")} />
            </span>
            <span className="inline-flex">
              <Folder className="h-4 w-4 text-surface-400" />
            </span>
            <span className="truncate">{node.label}</span>
            <span className="truncate font-mono text-2xs font-normal text-surface-400">{node.dir}/</span>
          </button>
          {actions.canWrite && (
            <Dropdown
              align="end"
              trigger={({ ref, onClick }) => <IconButton ref={ref as never} size="xs" className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100" label={t("rowActions")} icon={<MoreHorizontal />} onClick={onClick} />}
              items={[
                { id: "doc", label: t("newDocHere"), icon: <FilePlus2 className="h-4 w-4" />, onSelect: () => actions.setDialog({ kind: "create", dir: node.dir, what: "doc" }) },
                { id: "cat", label: t("newCategoryHere"), icon: <FolderPlus className="h-4 w-4" />, onSelect: () => actions.setDialog({ kind: "create", dir: node.dir, what: "category" }) },
              ]}
            />
          )}
        </div>
        {open && <NodeList nodes={node.children} dir={node.dir} depth={depth + 1} sortable={sortable} actions={actions} />}
      </div>
    );
  }

  const d = node.doc;
  const issues = actions.issuesByDoc.get(d.storeId) ?? 0;
  return (
    <div ref={s.setNodeRef} style={style} className={cn(s.isDragging && "relative z-10 opacity-80")} role="treeitem">
      <div className="group flex h-8 items-center gap-1 rounded-md pr-2 hover:bg-surface-50 dark:hover:bg-surface-900" style={pad}>
        {grip}
        <button type="button" onClick={() => actions.open(d.storeId)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-sm">
          <span className="w-3.5" />
          <FileText className="h-4 w-4 shrink-0 text-surface-400" />
          <span className="truncate">{d.title}</span>
          <span className="hidden truncate font-mono text-2xs text-surface-400 md:inline">{d.path}</span>
        </button>
        <span className="flex shrink-0 items-center gap-1">
          {d.draft && <Badge color="yellow">{t("badges.draft")}</Badge>}
          {d.unlisted && <Badge color="purple">{t("badges.unlisted")}</Badge>}
          {issues > 0 && (
            <span className="inline-flex items-center gap-0.5 text-2xs font-medium text-amber-600" title={t("badges.issues", { count: issues })}>
              <AlertCircle className="h-3 w-3" /> {issues}
            </span>
          )}
          <span className="hidden min-w-[5rem] whitespace-nowrap text-right text-2xs text-surface-400 lg:inline">{d.updatedAt ? formatRelative(d.updatedAt, activeLocale()) : ""}</span>
        </span>
        <Dropdown
          align="end"
          trigger={({ ref, onClick }) => <IconButton ref={ref as never} size="xs" className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100" label={t("rowActions")} icon={<MoreHorizontal />} onClick={onClick} />}
          items={[
            { id: "open", label: t("actions.open"), icon: <ExternalLink className="h-4 w-4" />, onSelect: () => actions.open(d.storeId) },
            ...(actions.canWrite
              ? [
                  { id: "move", label: t("actions.move"), icon: <FolderInput className="h-4 w-4" />, onSelect: () => actions.setDialog({ kind: "move", storeId: d.storeId }) },
                  { id: "delete", label: t("actions.delete"), icon: <Trash2 className="h-4 w-4" />, danger: true, separator: true, onSelect: () => actions.setDialog({ kind: "delete", storeId: d.storeId, title: d.title }) },
                ]
              : []),
          ]}
        />
      </div>
    </div>
  );
}

function SidebarView({ onOpen }: { onOpen(storeIdOrDocId: string): void }) {
  const { t } = useTranslation("docs");
  const [scope] = useScope();
  const sidebars = useOpsQuery((ctx) => getResolvedSidebars(ctx, scope), [scope.version, scope.locale]);
  const docs = useDocs();
  const byDocId = useMemo(() => new Map((docs.data ?? []).map((d) => [d.docId, d.storeId])), [docs.data]);
  if (sidebars.error) return <OpsErrorState error={sidebars.error} />;
  if (!sidebars.data) return <Spinner className="mx-auto mt-10" />;
  const entries = Object.entries(sidebars.data);
  if (!entries.length) return <EmptyState icon={<ListTree />} title={t("sidebars.empty")} />;
  return (
    <div className="grid gap-4">
      <p className="text-xs text-surface-500">{t("sidebars.hint")}</p>
      {entries.map(([id, items]) => (
        <section key={id} className="rounded-lg border border-surface-200 p-3 dark:border-surface-800">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-surface-500">
            <ListTree className="h-3.5 w-3.5" /> {id}
          </h3>
          <SidebarItems items={items} depth={0} onOpen={(docId) => onOpen(byDocId.get(docId) ?? docId)} />
        </section>
      ))}
    </div>
  );
}

function SidebarItems({ items, depth, onOpen }: { items: ResolvedSidebarItem[]; depth: number; onOpen(docId: string): void }): ReactNode {
  return (
    <ul>
      {items.map((it, i) => (
        <li key={i} style={{ paddingLeft: depth * 16 }}>
          {it.type === "doc" ? (
            <button type="button" onClick={() => onOpen(it.docId)} className="flex h-7 w-full items-center gap-1.5 rounded px-1 text-left text-sm hover:bg-surface-50 dark:hover:bg-surface-900">
              <FileText className="h-3.5 w-3.5 text-surface-400" /> {it.label}
              <span className="ml-auto font-mono text-2xs text-surface-400">{it.docId}</span>
            </button>
          ) : it.type === "category" ? (
            <>
              <div className="flex h-7 items-center gap-1.5 px-1 text-sm font-medium">
                <Folder className="h-3.5 w-3.5 text-surface-400" /> {it.label}
              </div>
              <SidebarItems items={it.items} depth={depth + 1} onOpen={onOpen} />
            </>
          ) : it.type === "link" ? (
            <div className="flex h-7 items-center gap-1.5 px-1 text-sm text-surface-600">
              <LinkIcon className="h-3.5 w-3.5 text-surface-400" /> {it.label} <span className="ml-auto font-mono text-2xs text-surface-400">{it.href}</span>
            </div>
          ) : (
            <div className="px-1 font-mono text-2xs text-surface-400">html</div>
          )}
        </li>
      ))}
    </ul>
  );
}
