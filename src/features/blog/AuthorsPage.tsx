// Blog authors (blog/authors.yml).
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Pencil, Plus, Trash2, Users } from "lucide-react";
import { Avatar, Button, confirmDialog, EmptyState, FormField, IconButton, Input, Modal, OpsErrorState, PageHeader, Spinner } from "../../components/ui";
import { runOp, useCan, useOps, useOpsQuery } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { deleteAuthor, listAuthors, setAuthor } from "../../ops/blog";
import type { BlogAuthor } from "../../core/types";
import { slugify } from "../../shared/lib/utils";

export function AuthorsPage() {
  const { t } = useTranslation("blog");
  const ctx = useOps();
  const canWrite = useCan("docs.write");
  const authors = useOpsQuery((c) => listAuthors(c));
  const [editing, setEditing] = useState<BlogAuthor | "new" | null>(null);
  return (
    <div>
      <PageHeader
        icon={<Users />}
        title={t("authors.title")}
        actions={
          <>
            <Link to={paths.blog()}>
              <Button size="sm" icon={<ArrowLeft />}>
                {t("title")}
              </Button>
            </Link>
            {canWrite && (
              <Button size="sm" variant="primary" icon={<Plus />} onClick={() => setEditing("new")}>
                {t("authors.add")}
              </Button>
            )}
          </>
        }
      />
      <div className="mx-auto max-w-3xl p-4 sm:p-6">
        {authors.error ? (
          <OpsErrorState error={authors.error} />
        ) : !authors.data ? (
          <Spinner className="mx-auto" />
        ) : authors.data.length === 0 ? (
          <EmptyState icon={<Users />} title={t("authors.empty")} />
        ) : (
          <ul className="divide-y divide-surface-100 rounded-lg border border-surface-200 dark:divide-surface-800 dark:border-surface-800">
            {authors.data.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={a.name} src={a.image_url} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{a.name}</div>
                  <div className="text-xs text-surface-500">
                    {a.title} <span className="font-mono text-surface-400">· {a.id}</span>
                  </div>
                </div>
                {canWrite && (
                  <>
                    <IconButton size="xs" label={t("authors.edit")} icon={<Pencil />} onClick={() => setEditing(a)} />
                    <IconButton
                      size="xs"
                      label={t("delete")}
                      icon={<Trash2 />}
                      onClick={async () => {
                        if (await confirmDialog({ title: t("authors.deleteTitle", { name: a.name }), danger: true })) await runOp(() => deleteAuthor(ctx, a.id));
                      }}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && <AuthorDialog author={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AuthorDialog({ author, onClose }: { author: BlogAuthor | null; onClose(): void }) {
  const { t } = useTranslation("blog");
  const ctx = useOps();
  const [value, setValue] = useState<BlogAuthor>(author ?? { id: "", name: "" });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<BlogAuthor>) => setValue((v) => ({ ...v, ...patch }));
  const id = value.id || slugify(value.name);
  return (
    <Modal
      open
      onClose={onClose}
      title={author ? t("authors.edit") : t("authors.add")}
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={!value.name.trim() || !id}
          onClick={async () => {
            setBusy(true);
            const ok = await runOp(() => setAuthor(ctx, { ...value, id }), { success: t("authors.saved") });
            setBusy(false);
            if (ok) onClose();
          }}
        >
          {t("save")}
        </Button>
      }
    >
      <form data-form-type="other" className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
        <FormField label={t("authors.fields.name")} htmlFor="a-name">
          <Input id="a-name" autoFocus value={value.name} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <FormField label={t("authors.fields.id")} htmlFor="a-id">
          <Input id="a-id" className="font-mono" disabled={!!author} value={id} onChange={(e) => set({ id: slugify(e.target.value) })} />
        </FormField>
        <FormField label={t("authors.fields.title")} htmlFor="a-title">
          <Input id="a-title" value={value.title ?? ""} onChange={(e) => set({ title: e.target.value || undefined })} />
        </FormField>
        <FormField label={t("authors.fields.url")} htmlFor="a-url">
          <Input id="a-url" value={value.url ?? ""} onChange={(e) => set({ url: e.target.value || undefined })} />
        </FormField>
        <FormField label={t("authors.fields.image")} htmlFor="a-img">
          <Input id="a-img" value={value.image_url ?? ""} onChange={(e) => set({ image_url: e.target.value || undefined })} />
        </FormField>
        <FormField label={t("authors.fields.email")} htmlFor="a-email">
          <Input id="a-email" value={value.email ?? ""} onChange={(e) => set({ email: e.target.value || undefined })} />
        </FormField>
      </form>
    </Modal>
  );
}
