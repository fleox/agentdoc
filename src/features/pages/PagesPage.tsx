// Standalone Markdown pages (src/pages/*.md): list, create, edit, delete.
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FileText, Plus, StickyNote, Trash2 } from "lucide-react";
import { Button, Checkbox, confirmDialog, EmptyState, FormField, IconButton, Input, Modal, OpsErrorState, PageHeader, Spinner, Table, TBody, Td, Textarea, Th, THead, Tr } from "../../components/ui";
import { runOp, useCan, useOps, useOpsQuery, useScope } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { createPage, deletePage, getPage, listPages, updatePage } from "../../ops/pages";
import { slugify } from "../../shared/lib/utils";
import { EntryEditor } from "../editor/EntryEditor";
import { setKey, YamlExtras, type FrontMatter } from "../editor/components/FrontMatterForm";
import { replaceAll } from "../blog/BlogPage";

export function PagesPage() {
  const { t } = useTranslation("pages");
  const [scope] = useScope();
  const navigate = useNavigate();
  const ctx = useOps();
  const canWrite = useCan("docs.write");
  const pages = useOpsQuery((c) => listPages(c, { locale: scope.locale }), [scope.locale]);
  const [creating, setCreating] = useState(false);
  return (
    <div>
      <PageHeader
        icon={<StickyNote />}
        title={t("title")}
        description={t("subtitle")}
        actions={
          canWrite ? (
            <Button size="sm" variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
              {t("new")}
            </Button>
          ) : undefined
        }
      />
      <div className="p-6">
        {pages.error ? (
          <OpsErrorState error={pages.error} />
        ) : !pages.data ? (
          <Spinner className="mx-auto" />
        ) : pages.data.length === 0 ? (
          <EmptyState icon={<FileText />} title={t("empty.title")} description={t("empty.hint")} />
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>{t("cols.title")}</Th>
                <Th>{t("cols.path")}</Th>
                <Th />
              </Tr>
            </THead>
            <TBody>
              {pages.data.map((p) => (
                <Tr key={p.id} className="cursor-pointer" onClick={() => navigate(paths.editPage(p.id))}>
                  <Td className="font-medium">{p.frontMatter.title || p.path}</Td>
                  <Td className="font-mono text-xs text-surface-500">src/pages/{p.path}</Td>
                  <Td className="w-10" onClick={(e) => e.stopPropagation()}>
                    {canWrite && (
                      <IconButton
                        size="xs"
                        label={t("delete")}
                        icon={<Trash2 />}
                        onClick={async () => {
                          if (await confirmDialog({ title: t("deleteTitle", { title: p.frontMatter.title || p.path }), danger: true })) await runOp(() => deletePage(ctx, p.id), { success: t("deleted") });
                        }}
                      />
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </div>
      {creating && <NewPageDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(paths.editPage(id))} />}
    </div>
  );
}

function NewPageDialog({ onClose, onCreated }: { onClose(): void; onCreated(id: string): void }) {
  const { t } = useTranslation("pages");
  const ctx = useOps();
  const [scope] = useScope();
  const [title, setTitle] = useState("");
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const finalPath = path || `${slugify(title)}.md`;
  const submit = async () => {
    if (!title.trim()) return;
    setBusy(true);
    const page = await runOp(() => createPage(ctx, { path: finalPath, title: title.trim(), body: "", locale: scope.locale }), { success: t("created") });
    setBusy(false);
    if (page) {
      onClose();
      onCreated(page.id);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("new")}
      footer={
        <Button variant="primary" loading={busy} disabled={!title.trim()} onClick={() => void submit()}>
          {t("create")}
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
        <FormField label={t("fields.title")} htmlFor="page-title">
          <Input id="page-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label={t("fields.path")} htmlFor="page-path" help={t("fields.pathHelp")}>
          <Input id="page-path" className="font-mono" value={path} placeholder={title.trim() ? `${slugify(title)}.md` : "about.md"} onChange={(e) => setPath(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}

function PageForm({ value, onChange, readOnly }: { value: FrontMatter; onChange(fm: FrontMatter): void; readOnly: boolean }) {
  const { t } = useTranslation("pages");
  const set = (k: string, v: unknown) => onChange(setKey(value, k, v));
  return (
    <fieldset disabled={readOnly} className="space-y-3">
      <FormField label={t("fields.description")} htmlFor="pf-desc">
        <Textarea id="pf-desc" rows={3} value={String(value.description ?? "")} onChange={(e) => set("description", e.target.value)} />
      </FormField>
      <Checkbox label={t("fields.hideToc")} checked={value.hide_table_of_contents === true} onChange={(e) => set("hide_table_of_contents", e.target.checked || undefined)} />
      <YamlExtras id="pf-extra" value={value} onChange={onChange} known={["title", "description", "hide_table_of_contents"]} />
    </fieldset>
  );
}

export function PageEditorPage() {
  const { t } = useTranslation("pages");
  const [params] = useSearchParams();
  const id = params.get("id") ?? "";
  const ctx = useOps();
  const canWrite = useCan("docs.write");
  const page = useOpsQuery((c) => getPage(c, id), [id]);
  if (page.error) return <OpsErrorState error={page.error} className="py-24" />;
  if (!page.data) return <Spinner className="mx-auto mt-24" />;
  const p = page.data;
  return (
    <EntryEditor
      key={p.id}
      entry={p as never}
      collection="pages"
      filePath={`src/pages/${p.path}`}
      back={{ to: paths.pages(), label: t("title") }}
      canWrite={canWrite}
      save={({ body, frontMatter }) => updatePage(ctx, p.id, { body, frontMatter: replaceAll(p.frontMatter, frontMatter) })}
      form={(props) => <PageForm {...props} />}
    />
  );
}
