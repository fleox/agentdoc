// Doc actions shared by the docs explorer and the editor: create, move /
// rename (with the list of rewritten inbound links and the redirect),
// delete (optionally redirecting the old URL).

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, FilePlus2, FolderInput, Link2, Trash2 } from "lucide-react";
import { Button, Checkbox, FormField, Input, Modal, Note, Select } from "../ui";
import { createDoc, deleteDoc, getDoc, moveDoc } from "../../ops/docs";
import { setCategory } from "../../ops/categories";
import { errorMessage, runOp, useOps, useScope } from "../../app/DocsDataContext";
import type { DocDetails, MoveDocResult } from "../../ops/contract";
import { slugify } from "../../shared/lib/utils";
import { toast } from "../../shared/lib/toast";

export function CreateDocDialog({ open, onClose, dir = "", kind = "doc", onCreated }: { open: boolean; onClose(): void; dir?: string; kind?: "doc" | "category"; onCreated?(storeId: string): void }) {
  const { t } = useTranslation("docs");
  const ctx = useOps();
  const [scope] = useScope();
  const [title, setTitle] = useState("");
  const [folder, setFolder] = useState(dir);
  const [slug, setSlug] = useState("");
  const [format, setFormat] = useState<"md" | "mdx">("md");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setTitle("");
      setSlug("");
      setFolder(dir);
    }
  }, [open, dir]);
  const name = slug || slugify(title);
  const path = [folder.replace(/^\/+|\/+$/g, ""), name].filter(Boolean).join("/");
  const submit = async () => {
    if (!title.trim() || !name) return;
    setBusy(true);
    if (kind === "category") {
      const ok = await runOp(() => setCategory(ctx, { dir: path, label: title.trim(), version: scope.version, locale: scope.locale }), { success: t("create.categoryCreated") });
      setBusy(false);
      if (ok) onClose();
      return;
    }
    const res = await runOp(() => createDoc(ctx, { path: `${path}.${format}`, title: title.trim(), format, body: "", version: scope.version, locale: scope.locale }), { success: t("create.created") });
    setBusy(false);
    if (res) {
      onClose();
      onCreated?.(res.storeId);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={kind === "category" ? t("create.categoryTitle") : t("create.title")}
      footer={
        <Button variant="primary" icon={<FilePlus2 />} loading={busy} disabled={!title.trim() || !name} onClick={() => void submit()}>
          {t("create.submit")}
        </Button>
      }
    >
      <form
        data-form-type="other"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <FormField label={t("create.titleField")} htmlFor="new-doc-title">
          <Input id="new-doc-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label={t("create.folder")} htmlFor="new-doc-folder" help={t("create.folderHelp")}>
            <Input id="new-doc-folder" value={folder} placeholder="guides" onChange={(e) => setFolder(e.target.value)} />
          </FormField>
          <FormField label={t("create.slug")} htmlFor="new-doc-slug">
            <Input id="new-doc-slug" value={name} onChange={(e) => setSlug(slugify(e.target.value))} />
          </FormField>
        </div>
        {kind === "doc" && (
          <FormField label={t("create.format")} htmlFor="new-doc-format">
            <Select id="new-doc-format" value={format} onChange={(e) => setFormat(e.target.value as "md" | "mdx")} options={[{ value: "md", label: "Markdown (.md)" }, { value: "mdx", label: "MDX (.mdx)" }]} />
          </FormField>
        )}
        <p className="font-mono text-xs text-surface-500">{kind === "category" ? `${path}/_category_.json` : `${path}.${format}`}</p>
      </form>
    </Modal>
  );
}

export function MoveDocDialog({ storeId, open, onClose, onMoved }: { storeId: string; open: boolean; onClose(): void; onMoved?(newStoreId: string): void }) {
  const { t } = useTranslation("docs");
  const ctx = useOps();
  const [details, setDetails] = useState<DocDetails | null>(null);
  const [path, setPath] = useState("");
  const [redirect, setRedirect] = useState(true);
  const [rewrite, setRewrite] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    try {
      const d = getDoc(ctx, storeId);
      setDetails(d);
      setPath(d.path);
    } catch {
      setDetails(null);
    }
  }, [open, ctx, storeId]);
  const changed = !!details && path.trim() && path.trim() !== details.path;
  // Dry run of the move (debounced): the real new URL, the pages whose links
  // get rewritten, or why the path is refused — before anything is written.
  const [plan, setPlan] = useState<{ path: string; result?: MoveDocResult; error?: string } | null>(null);
  useEffect(() => {
    if (!details || !changed) return setPlan(null);
    const target = path.trim();
    let alive = true;
    const timer = setTimeout(() => {
      moveDoc(ctx, storeId, target, { version: details.version, locale: details.locale, redirect, rewriteLinks: rewrite, dryRun: true }).then(
        (result) => alive && setPlan({ path: target, result }),
        (err) => alive && setPlan({ path: target, error: errorMessage(err) }),
      );
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ctx, storeId, details, path, changed, redirect, rewrite]);
  const current = plan && plan.path === path.trim() ? plan : null;
  const titleOf = (id: string) => details?.inboundLinks.find((l) => l.storeId === id)?.title ?? id.split(":").slice(2).join(":");
  const submit = async () => {
    if (!details || !changed || current?.error) return;
    setBusy(true);
    const res = await runOp(() => moveDoc(ctx, storeId, path.trim(), { version: details.version, locale: details.locale, redirect, rewriteLinks: rewrite }));
    setBusy(false);
    if (!res) return;
    const links = res.rewritten.reduce((n, r) => n + r.links, 0);
    toast.success(t("move.done", { links, files: res.rewritten.length }));
    onClose();
    onMoved?.(res.to.storeId);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("move.title")}
      footer={
        <Button variant="primary" icon={<FolderInput />} loading={busy} disabled={!changed || !current || !!current.error} onClick={() => void submit()}>
          {t("move.submit")}
        </Button>
      }
    >
      {!details ? (
        <p className="text-sm text-surface-500">{t("move.unavailable")}</p>
      ) : (
        <form
          data-form-type="other"
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField label={t("move.path")} htmlFor="move-path" help={t("move.pathHelp")}>
            <Input id="move-path" autoFocus value={path} className="font-mono" onChange={(e) => setPath(e.target.value)} />
          </FormField>
          {(() => {
            const rows = current?.result ? current.result.rewritten.map((r) => ({ storeId: r.storeId, title: titleOf(r.storeId), count: r.links })) : details.inboundLinks;
            return (
              <>
                <Checkbox label={t("move.rewrite", { count: rows.length })} checked={rewrite} onChange={(e) => setRewrite(e.target.checked)} />
                {rewrite && rows.length > 0 && (
                  <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-surface-200 p-2 text-xs dark:border-surface-800">
                    {rows.map((l) => (
                      <li key={l.storeId} className="flex items-center gap-1.5">
                        <Link2 className="h-3 w-3 shrink-0 text-surface-400" />
                        <span className="truncate">{l.title}</span>
                        <span className="ml-auto shrink-0 text-surface-400">×{l.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            );
          })()}
          <Checkbox label={t("move.redirect")} checked={redirect} onChange={(e) => setRedirect(e.target.checked)} />
          {current?.error ? (
            <Note tone="danger">{current.error}</Note>
          ) : (
            <Note tone="info">
              <span className="inline-flex flex-wrap items-center gap-1 break-all font-mono text-xs" data-testid="move-preview">
                {details.permalink} <ArrowRight className="h-3 w-3 shrink-0" /> {current?.result ? current.result.to.permalink : t("move.newUrl")}
              </span>
              {current?.result && current.result.to.permalink === current.result.from.permalink && <span className="mt-1 block text-xs">{t("move.sameUrl")}</span>}
              {current?.result && !redirect && <span className="mt-1 block text-xs">{t("move.noRedirect")}</span>}
            </Note>
          )}
        </form>
      )}
    </Modal>
  );
}

export function DeleteDocDialog({ storeId, title, open, onClose, onDeleted }: { storeId: string; title: string; open: boolean; onClose(): void; onDeleted?(): void }) {
  const { t } = useTranslation("docs");
  const ctx = useOps();
  const [redirectTo, setRedirectTo] = useState("");
  const [busy, setBusy] = useState(false);
  let inbound = 0;
  try {
    inbound = open ? getDoc(ctx, storeId).inboundLinks.length : 0;
  } catch {
    inbound = 0;
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("delete.title", { title })}
      size="sm"
      footer={
        <Button
          variant="danger"
          icon={<Trash2 />}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await runOp(() => deleteDoc(ctx, storeId, { redirectTo: redirectTo.trim() || undefined }), { success: t("delete.done") });
            setBusy(false);
            if (ok) {
              onClose();
              onDeleted?.();
            }
          }}
        >
          {t("delete.submit")}
        </Button>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-surface-600 dark:text-surface-300">{t("delete.hint")}</p>
        {inbound > 0 && <Note tone="warning">{t("delete.inbound", { count: inbound })}</Note>}
        <FormField label={t("delete.redirect")} htmlFor="delete-redirect" help={t("delete.redirectHelp")}>
          <Input id="delete-redirect" value={redirectTo} placeholder="/docs/intro" onChange={(e) => setRedirectTo(e.target.value)} />
        </FormField>
      </div>
    </Modal>
  );
}
