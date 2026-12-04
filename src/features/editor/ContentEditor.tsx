// The Markdown body editor shared by docs, blog posts, pages and
// translations: visual (Tiptap) or source mode, with the lossless guard —
// a body the visual editor would alter opens in source mode, with a note.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { Code2, Eye, Plus } from "lucide-react";
import { AssetPicker } from "../../components/AssetPicker";
import { assetHref, resolveImageRef } from "../../components/assets";
import { useOps } from "../../app/DocsDataContext";
import { Button, confirmDialog, Note, Popover, usePopover } from "../../components/ui";
import type { AssetMeta } from "../../core/types";
import { cn } from "../../shared/lib/utils";
import { editorExtensions } from "./extensions";
import { checkRoundTrip } from "./markdown/roundtrip";
import type { BlockHelpers } from "./components/blocks";
import { CodeDialog, LinkDialog } from "./components/Dialogs";
import { InsertMenu } from "./components/InsertMenu";
import { MarkdownEditor } from "./components/MarkdownEditor";
import { SourceEditor } from "./components/SourceEditor";

export type EditorMode = "visual" | "source";

export function isLossless(body: string): boolean {
  return checkRoundTrip(body, editorExtensions({ headless: true })).ok;
}

export interface ContentEditorProps {
  // Identifies the document: the lossless check runs when it changes.
  docKey: string;
  value: string;
  onChange(value: string): void;
  mode: EditorMode;
  // Called by the lossless guard (forced source mode for this document) —
  // must not persist the user's preferred mode.
  onModeChange(mode: EditorMode): void;
  // Project path of the file (relative asset links) and docs-relative
  // path (relative doc links).
  filePath?: string;
  docPath?: string;
  readOnly?: boolean;
  placeholder?: string;
  className?: string;
}

type Pending =
  | { kind: "image"; resolve(v: { src: string; alt: string } | null): void }
  | { kind: "link"; initial?: string; docOnly?: boolean; resolve(v: { href: string; title: string } | null): void }
  | { kind: "code"; resolve(v: { language: string; title: string } | null): void };

export function ModeToggle({ mode, onChange }: { mode: EditorMode; onChange(mode: EditorMode): void }) {
  const { t } = useTranslation("editor");
  return (
    <div className="inline-flex rounded-md border border-surface-200 p-0.5 dark:border-surface-700" role="group" aria-label={t("mode.label")}>
      {(["visual", "source"] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          aria-label={t(`mode.${m}`)}
          onClick={() => onChange(m)}
          className={cn("flex h-6 items-center gap-1 rounded px-2 text-xs font-medium", mode === m ? "bg-surface-900 text-white dark:bg-white dark:text-surface-900" : "text-surface-600 hover:text-surface-900 dark:text-surface-300")}
        >
          <span className="inline-flex">{m === "visual" ? <Eye className="h-3 w-3" /> : <Code2 className="h-3 w-3" />}</span>
          <span className="hidden sm:inline">{t(`mode.${m}`)}</span>
        </button>
      ))}
    </div>
  );
}

// Switches mode, asking first when the visual editor would alter the body.
export async function requestMode(next: EditorMode, body: string, setMode: (m: EditorMode) => void, t: (k: string) => string): Promise<void> {
  if (next === "visual" && !isLossless(body)) {
    const ok = await confirmDialog({ title: t("editor:lossy.confirmTitle"), description: t("editor:lossy.confirmHint"), confirmLabel: t("editor:lossy.confirm") });
    if (!ok) return;
  }
  setMode(next);
}

export function ContentEditor({ docKey, value, onChange, mode, onModeChange, filePath, docPath, readOnly, placeholder, className }: ContentEditorProps) {
  const { t } = useTranslation("editor");
  const [pending, setPending] = useState<Pending | null>(null);
  const [lossy, setLossy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const insert = usePopover();
  const checked = useRef<string | null>(null);
  const ctx = useOps();
  const resolveImage = useCallback((src: string) => resolveImageRef(ctx, src, filePath), [ctx, filePath]);

  // Lossless guard, once per document.
  useEffect(() => {
    if (checked.current === docKey) return;
    checked.current = docKey;
    const ok = isLossless(value);
    setLossy(!ok);
    if (!ok && mode === "visual") onModeChange("source");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  const helpers = useMemo<BlockHelpers>(
    () => ({
      pickImage: () => new Promise((resolve) => setPending({ kind: "image", resolve })),
      pickDocLink: () => new Promise((resolve) => setPending({ kind: "link", docOnly: true, resolve })),
      askCode: () => new Promise((resolve) => setPending({ kind: "code", resolve })),
    }),
    [],
  );
  const pickLink = useCallback(
    (current: string | undefined) =>
      new Promise<string | null>((resolve) => setPending({ kind: "link", initial: current, resolve: (v) => resolve(v ? v.href : null) })),
    [],
  );
  const close = () => setPending(null);

  return (
    <div className={className}>
      {lossy && mode === "source" && (
        <Note tone="info" className="mb-3">
          {t("lossy.notice")}
        </Note>
      )}
      {mode === "visual" ? (
        <>
          {!readOnly && editor && (
            <div className="sticky top-0 z-10 -mx-1 mb-2 flex items-center gap-1 bg-white/90 px-1 py-1 backdrop-blur dark:bg-surface-950/90">
              <Button size="xs" variant="ghost" icon={<Plus />} ref={insert.anchorRef as never} onClick={insert.toggle}>
                {t("insert.button")}
              </Button>
              <Popover open={insert.open} onClose={insert.close} anchor={insert.anchor} className="p-0">
                <InsertMenu editor={editor} helpers={helpers} onDone={insert.close} />
              </Popover>
            </div>
          )}
          <MarkdownEditor value={value} onChange={onChange} helpers={helpers} pickLink={pickLink} placeholder={placeholder} editable={!readOnly} onEditorReady={setEditor} resolveImage={resolveImage} />
        </>
      ) : (
        <SourceEditor value={value} onChange={onChange} readOnly={readOnly} />
      )}
      {pending?.kind === "image" && (
        <AssetPicker
          open
          onClose={() => {
            pending.resolve(null);
            close();
          }}
          onPick={(a: AssetMeta) => {
            pending.resolve({ src: assetHref(a, filePath), alt: a.path.split("/").pop()?.replace(/\.[^.]+$/, "") ?? "" });
            close();
          }}
        />
      )}
      {pending?.kind === "link" && (
        <LinkDialog
          open
          initial={pending.initial}
          docOnly={pending.docOnly}
          fromPath={docPath}
          onClose={(v) => {
            pending.resolve(v);
            close();
          }}
        />
      )}
      {pending?.kind === "code" && (
        <CodeDialog
          open
          onClose={(v) => {
            pending.resolve(v);
            close();
          }}
        />
      )}
    </div>
  );
}
