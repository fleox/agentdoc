// Input dialogs of the editor: link (to another doc or a URL), code block
// (language + title).
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileText, Search } from "lucide-react";
import { Button, FormField, Input, Modal, Tabs } from "../../../components/ui";
import { useDocs } from "../../../app/DocsDataContext";
import { relativeDocLink } from "../markdown/convert";

export function LinkDialog({ open, initial, fromPath, docOnly, onClose }: { open: boolean; initial?: string; fromPath?: string; docOnly?: boolean; onClose(result: { href: string; title: string } | null): void }) {
  const { t } = useTranslation("editor");
  const [tab, setTab] = useState<"doc" | "url">(docOnly || !initial || initial.endsWith(".md") || initial.endsWith(".mdx") ? "doc" : "url");
  const [url, setUrl] = useState(initial ?? "");
  const [query, setQuery] = useState("");
  const docs = useDocs();
  const list = useMemo(() => {
    const q = query.toLowerCase();
    return (docs.data ?? []).filter((d) => !q || d.title.toLowerCase().includes(q) || d.path.toLowerCase().includes(q)).slice(0, 50);
  }, [docs.data, query]);
  return (
    <Modal
      open={open}
      onClose={() => onClose(null)}
      title={t("link.title")}
      footer={
        tab === "url" ? (
          <>
            {initial && (
              <Button variant="ghost" onClick={() => onClose({ href: "", title: "" })}>
                {t("format.unlink")}
              </Button>
            )}
            <Button variant="primary" disabled={!url.trim()} onClick={() => onClose({ href: url.trim(), title: url.trim() })}>
              {t("link.apply")}
            </Button>
          </>
        ) : undefined
      }
    >
      {!docOnly && (
        <Tabs
          className="mb-3"
          value={tab}
          onChange={(id) => setTab(id as "doc" | "url")}
          tabs={[
            { id: "doc", label: t("link.toDoc") },
            { id: "url", label: t("link.toUrl") },
          ]}
        />
      )}
      {tab === "url" ? (
        <form
          data-form-type="other"
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) onClose({ href: url.trim(), title: url.trim() });
          }}
        >
          <FormField label={t("link.url")} htmlFor="link-url">
            <Input id="link-url" autoFocus value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} />
          </FormField>
        </form>
      ) : (
        <div className="space-y-2">
          <Input icon={<Search />} autoFocus placeholder={t("link.searchDocs")} value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="max-h-72 overflow-y-auto rounded-md border border-surface-200 dark:border-surface-800">
            {list.map((d) => (
              <button
                key={d.storeId}
                type="button"
                onClick={() => onClose({ href: fromPath ? relativeDocLink(fromPath, d.path) : d.permalink, title: d.title })}
                className="flex w-full items-center gap-2 border-b border-surface-100 px-3 py-2 text-left last:border-0 hover:bg-surface-50 dark:border-surface-800 dark:hover:bg-surface-800/60"
              >
                <FileText className="h-4 w-4 shrink-0 text-surface-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{d.title}</span>
                  <span className="block truncate font-mono text-2xs text-surface-500">{d.path}</span>
                </span>
              </button>
            ))}
            {list.length === 0 && <p className="p-4 text-center text-xs text-surface-500">{docs.error ? docs.error.message : t("link.noDocs")}</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}

const LANGUAGES = ["", "bash", "shell", "js", "jsx", "ts", "tsx", "json", "yaml", "md", "mdx", "html", "css", "python", "go", "rust", "java", "php", "ruby", "sql", "diff", "text", "mermaid"];

export function CodeDialog({ open, onClose }: { open: boolean; onClose(result: { language: string; title: string } | null): void }) {
  const { t } = useTranslation("editor");
  const [language, setLanguage] = useState("bash");
  const [title, setTitle] = useState("");
  return (
    <Modal
      open={open}
      onClose={() => onClose(null)}
      title={t("code.title")}
      size="sm"
      footer={
        <Button variant="primary" onClick={() => onClose({ language, title })}>
          {t("code.insert")}
        </Button>
      }
    >
      <form
        data-form-type="other"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          onClose({ language, title });
        }}
      >
        <FormField label={t("code.language")} htmlFor="code-lang">
          <Input id="code-lang" list="code-langs" value={language} onChange={(e) => setLanguage(e.target.value)} />
          <datalist id="code-langs">
            {LANGUAGES.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </FormField>
        <FormField label={t("code.fileTitle")} htmlFor="code-title" help={t("code.fileTitleHelp")}>
          <Input id="code-title" value={title} placeholder="example.js" onChange={(e) => setTitle(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
