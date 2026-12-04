// Blog: posts list (newest first), new post, authors.
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Newspaper, Plus, Trash2, Users } from "lucide-react";
import { Badge, Button, confirmDialog, EmptyState, FormField, IconButton, Input, Modal, OpsErrorState, PageHeader, Spinner, Table, TBody, Td, Th, THead, Tr } from "../../components/ui";
import { runOp, useCan, useOps, useOpsQuery, useScope } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { createBlogPost, deleteBlogPost, getBlogPost, listAuthors, listBlogPosts, updateBlogPost } from "../../ops/blog";
import type { BlogFrontMatter, BlogPost } from "../../core/types";
import { slugify } from "../../shared/lib/utils";
import { EntryEditor } from "../editor/EntryEditor";
import { setKey, YamlExtras, type FrontMatter } from "../editor/components/FrontMatterForm";
import { Checkbox, Textarea } from "../../components/ui";

const authorsOf = (fm: BlogFrontMatter): string[] => (Array.isArray(fm.authors) ? fm.authors.map((a) => (typeof a === "string" ? a : String((a as { name?: string }).name ?? "?"))) : typeof fm.authors === "string" ? [fm.authors] : []);

export function postDate(p: BlogPost): string {
  if (typeof p.frontMatter.date === "string") return p.frontMatter.date.slice(0, 10);
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(p.path);
  return m ? m[1] : "";
}

export function BlogPage() {
  const { t } = useTranslation("blog");
  const [scope] = useScope();
  const navigate = useNavigate();
  const canWrite = useCan("docs.write");
  const ctx = useOps();
  const posts = useOpsQuery((c) => listBlogPosts(c, { locale: scope.locale, includeDrafts: true }), [scope.locale]);
  const [creating, setCreating] = useState(false);
  const sorted = useMemo(() => [...(posts.data ?? [])].sort((a, b) => postDate(b).localeCompare(postDate(a))), [posts.data]);
  return (
    <div>
      <PageHeader
        icon={<Newspaper />}
        title={t("title")}
        actions={
          <>
            <Link to={paths.authors()}>
              <Button size="sm" icon={<Users />}>
                {t("authors.title")}
              </Button>
            </Link>
            {canWrite && (
              <Button size="sm" variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
                {t("new")}
              </Button>
            )}
          </>
        }
      />
      <div className="p-6">
        {posts.error ? (
          <OpsErrorState error={posts.error} />
        ) : !posts.data ? (
          <Spinner className="mx-auto" />
        ) : sorted.length === 0 ? (
          <EmptyState icon={<Newspaper />} title={t("empty.title")} description={t("empty.hint")} />
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>{t("cols.title")}</Th>
                <Th>{t("cols.date")}</Th>
                <Th>{t("cols.authors")}</Th>
                <Th>{t("cols.tags")}</Th>
                <Th />
              </Tr>
            </THead>
            <TBody>
              {sorted.map((p) => (
                <Tr key={p.id} className="cursor-pointer" onClick={() => navigate(paths.editBlogPost(p.id))}>
                  <Td>
                    <span className="font-medium">{p.frontMatter.title || p.path}</span> {p.frontMatter.draft && <Badge color="yellow">{t("draft")}</Badge>}
                    <div className="font-mono text-2xs text-surface-400">{p.path}</div>
                  </Td>
                  <Td className="tabular-nums">{postDate(p)}</Td>
                  <Td>{authorsOf(p.frontMatter).join(", ")}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {(p.frontMatter.tags ?? []).map((tag, i) => (
                        <Badge key={i}>{typeof tag === "string" ? tag : tag.label}</Badge>
                      ))}
                    </div>
                  </Td>
                  <Td className="w-10" onClick={(e) => e.stopPropagation()}>
                    {canWrite && (
                      <IconButton
                        size="xs"
                        label={t("delete")}
                        icon={<Trash2 />}
                        onClick={async () => {
                          if (await confirmDialog({ title: t("deleteTitle", { title: p.frontMatter.title || p.path }), danger: true })) await runOp(() => deleteBlogPost(ctx, p.id), { success: t("deleted") });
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
      {creating && <NewPostDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(paths.editBlogPost(id))} />}
    </div>
  );
}

function NewPostDialog({ onClose, onCreated }: { onClose(): void; onCreated(id: string): void }) {
  const { t } = useTranslation("blog");
  const ctx = useOps();
  const [scope] = useScope();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const finalSlug = slug || slugify(title);
  const submit = async () => {
    if (!title.trim()) return;
    setBusy(true);
    const post = await runOp(() => createBlogPost(ctx, { slug: finalSlug, title: title.trim(), date, body: "", locale: scope.locale }), { success: t("created") });
    setBusy(false);
    if (post) {
      onClose();
      onCreated(post.id);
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
        <FormField label={t("fields.title")} htmlFor="post-title">
          <Input id="post-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label={t("fields.slug")} htmlFor="post-slug">
            <Input id="post-slug" value={finalSlug} onChange={(e) => setSlug(slugify(e.target.value))} />
          </FormField>
          <FormField label={t("fields.date")} htmlFor="post-date">
            <Input id="post-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}

const BLOG_KEYS = ["title", "slug", "date", "authors", "tags", "description", "image", "keywords", "draft", "unlisted", "hide_table_of_contents"] as const;

function BlogForm({ value, onChange, readOnly, fileDate }: { value: FrontMatter; onChange(fm: FrontMatter): void; readOnly: boolean; fileDate?: string }) {
  const { t } = useTranslation("blog");
  const authors = useOpsQuery((c) => listAuthors(c)).data ?? [];
  const set = (k: string, v: unknown) => onChange(setKey(value, k, v));
  const str = (k: string) => (value[k] == null ? "" : String(value[k]));
  const list = (k: string) => (Array.isArray(value[k]) ? (value[k] as unknown[]).map((x) => (typeof x === "string" ? x : ((x as { label?: string; name?: string }).label ?? (x as { name?: string }).name ?? ""))).join(", ") : typeof value[k] === "string" ? String(value[k]) : "");
  const parse = (s: string) =>
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const objectAuthors = Array.isArray(value.authors) && value.authors.some((a) => typeof a !== "string");
  const known = objectAuthors ? BLOG_KEYS.filter((k) => k !== "authors") : BLOG_KEYS;
  return (
    <fieldset disabled={readOnly} className="space-y-3">
      <FormField label={t("fields.date")} htmlFor="bf-date" help={!str("date") && fileDate ? t("fields.dateFromFile", { date: fileDate }) : undefined}>
        <Input id="bf-date" type="date" value={str("date").slice(0, 10)} onChange={(e) => set("date", e.target.value)} />
      </FormField>
      <FormField label={t("fields.slug")} htmlFor="bf-slug">
        <Input id="bf-slug" className="font-mono text-xs" value={str("slug")} onChange={(e) => set("slug", e.target.value)} />
      </FormField>
      {!objectAuthors && (
        <FormField label={t("fields.authors")} htmlFor="bf-authors" help={authors.length ? t("fields.authorsHelp", { list: authors.map((a) => a.id).join(", ") }) : undefined}>
          <Input id="bf-authors" value={list("authors")} onChange={(e) => set("authors", parse(e.target.value))} />
        </FormField>
      )}
      <FormField label={t("fields.tags")} htmlFor="bf-tags">
        <Input id="bf-tags" value={list("tags")} onChange={(e) => set("tags", parse(e.target.value))} />
      </FormField>
      <FormField label={t("fields.description")} htmlFor="bf-desc">
        <Textarea id="bf-desc" rows={3} value={str("description")} onChange={(e) => set("description", e.target.value)} />
      </FormField>
      <FormField label={t("fields.image")} htmlFor="bf-image">
        <Input id="bf-image" className="font-mono text-xs" value={str("image")} onChange={(e) => set("image", e.target.value)} />
      </FormField>
      <div className="space-y-1.5 rounded-md border border-surface-200 p-2.5 dark:border-surface-800">
        <Checkbox label={t("fields.draft")} checked={value.draft === true} onChange={(e) => set("draft", e.target.checked || undefined)} />
        <Checkbox label={t("fields.unlisted")} checked={value.unlisted === true} onChange={(e) => set("unlisted", e.target.checked || undefined)} />
      </div>
      <YamlExtras id="bf-extra" value={value} onChange={onChange} known={[...known, "keywords", "hide_table_of_contents"]} />
    </fieldset>
  );
}

export function BlogEditorPage() {
  const { t } = useTranslation("blog");
  const [params] = useSearchParams();
  const id = params.get("id") ?? "";
  const ctx = useOps();
  const canWrite = useCan("docs.write");
  const post = useOpsQuery((c) => getBlogPost(c, id), [id]);
  if (post.error) return <OpsErrorState error={post.error} className="py-24" />;
  if (!post.data) return <Spinner className="mx-auto mt-24" />;
  const p = post.data;
  return (
    <EntryEditor
      key={p.id}
      entry={p as never}
      collection="blog"
      filePath={`blog/${p.path}`}
      back={{ to: paths.blog(), label: t("title") }}
      canWrite={canWrite}
      badges={p.frontMatter.draft ? <Badge color="yellow">{t("draft")}</Badge> : undefined}
      save={({ body, frontMatter }) => updateBlogPost(ctx, p.id, { body, frontMatter: replaceAll(p.frontMatter, frontMatter) })}
      form={(props) => <BlogForm {...props} fileDate={/^(\d{4}-\d{2}-\d{2})/.exec(p.path)?.[1]} />}
    />
  );
}

// updateBlogPost patches front matter: removed keys are sent as null.
export function replaceAll(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const patch: Record<string, unknown> = { ...after };
  for (const k of Object.keys(before)) if (!(k in after)) patch[k] = null;
  return patch;
}

