// Tiptap WYSIWYG reading / writing Docusaurus Markdown (mirror of cms-ia
// MarkdownEditor): BubbleMenu for inline formatting on a selection,
// FloatingMenu "+" inserter on empty paragraphs. Directives and MDX go
// through markdown/convert.ts (Admonition / RawBlock nodes).

import { useEffect, useMemo, useRef, useState } from "react";
import { BubbleMenu, EditorContent, FloatingMenu, useEditor } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import { Bold, Code, Italic, Link as LinkIcon, Plus, Strikethrough, Unlink } from "lucide-react";
import { cn } from "../../../shared/lib/utils";
import { editorExtensions } from "../extensions";
import { toEditorMarkdown } from "../markdown/convert";
import type { BlockHelpers } from "./blocks";
import { InsertMenu } from "./InsertMenu";

export interface MarkdownEditorProps {
  value: string;
  onChange(markdown: string): void;
  helpers: BlockHelpers;
  pickLink(current: string | undefined): Promise<string | null>;
  placeholder?: string;
  editable?: boolean;
  onEditorReady?(editor: Editor | null): void;
  resolveImage?(src: string): Promise<string | null>;
}

function getMarkdown(editor: Editor): string {
  return (editor.storage.markdown as { getMarkdown(): string }).getMarkdown();
}

// Blank lines before / after the content (e.g. the empty line after the
// front matter, the final newline) are not part of the editor document:
// keep the original ones so an edit only changes what was edited.
function edges(markdown: string): { lead: string; trail: string } {
  return { lead: /^\s*\n/.exec(markdown)?.[0] ?? "", trail: /\n\s*$/.exec(markdown)?.[0] ?? "" };
}

function withEdges(markdown: string, e: { lead: string; trail: string }): string {
  const core = markdown.replace(/^\s*\n/, "").replace(/\n\s*$/, "");
  return core ? e.lead + core + e.trail : core;
}

function BubbleButton({ onClick, active, icon: Icon, label }: { onClick(): void; active?: boolean; icon: typeof Bold; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("flex h-7 w-7 items-center justify-center rounded text-surface-600 hover:bg-surface-100 dark:text-surface-300 dark:hover:bg-surface-800", active && "bg-surface-900 text-white hover:bg-surface-900 dark:bg-white dark:text-surface-900")}
    >
      <span className="inline-flex">
        <Icon className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}

export function MarkdownEditor({ value, onChange, helpers, pickLink, placeholder, editable = true, onEditorReady, resolveImage }: MarkdownEditorProps) {
  const { t } = useTranslation("editor");
  const lastEmitted = useRef<string>(value);
  const edgesRef = useRef(edges(value));
  const [inserter, setInserter] = useState(false);
  const resolveRef = useRef(resolveImage);
  resolveRef.current = resolveImage;
  const extensions = useMemo(
    () => editorExtensions({ placeholder: placeholder ?? t("placeholder"), resolveImage: (src) => resolveRef.current?.(src) ?? Promise.resolve(null) }),
    [placeholder, t],
  );
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions,
    content: toEditorMarkdown(value),
    editable,
    editorProps: { attributes: { class: "adoc-prose focus:outline-none min-h-[50vh] pb-32", spellcheck: "true" } },
    onUpdate: ({ editor, transaction }) => {
      // setEditable() & co emit "update" without a document change.
      if (!transaction.docChanged) return;
      const md = withEdges(getMarkdown(editor as Editor), edgesRef.current);
      lastEmitted.current = md;
      onChangeRef.current(md);
    },
  });

  // External value changes (another doc, source mode edits).
  useEffect(() => {
    if (!editor || value === lastEmitted.current) return;
    editor.commands.setContent(toEditorMarkdown(value), false);
    edgesRef.current = edges(value);
    lastEmitted.current = value;
  }, [editor, value]);

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable, false);
  }, [editor, editable]);

  useEffect(() => {
    if (!onEditorReady) return;
    onEditorReady((editor as Editor | null) ?? null);
    return () => onEditorReady(null);
  }, [editor, onEditorReady]);

  if (!editor) return null;

  const setLink = async () => {
    const previous = editor.getAttributes("link").href as string | undefined;
    const href = await pickLink(previous);
    if (href === null) return;
    if (href === "") editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  return (
    <div className="relative">
      <BubbleMenu
        editor={editor}
        tippyOptions={{ duration: 100 }}
        shouldShow={({ editor, from, to }) => from !== to && !editor.isActive("codeBlock") && !editor.isActive("rawBlock") && editor.isEditable}
        className="flex items-center gap-0.5 rounded-lg border border-surface-200 bg-white p-1 shadow-pop dark:border-surface-700 dark:bg-surface-900"
      >
        <BubbleButton label={t("format.bold")} onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} icon={Bold} />
        <BubbleButton label={t("format.italic")} onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} icon={Italic} />
        <BubbleButton label={t("format.strike")} onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} icon={Strikethrough} />
        <BubbleButton label={t("format.code")} onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive("code")} icon={Code} />
        <span className="mx-0.5 h-5 w-px bg-surface-200 dark:bg-surface-700" />
        <BubbleButton label={t("format.link")} onClick={() => void setLink()} active={editor.isActive("link")} icon={LinkIcon} />
        {editor.isActive("link") && <BubbleButton label={t("format.unlink")} onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()} icon={Unlink} />}
      </BubbleMenu>

      <FloatingMenu
        editor={editor}
        tippyOptions={{ duration: 100, placement: "left", onHidden: () => setInserter(false) }}
        shouldShow={({ editor, view, state }) => {
          if (!view.hasFocus() || !editor.isEditable) return false;
          const { $from } = state.selection;
          return $from.parent.isTextblock && $from.parent.content.size === 0 && editor.isActive("paragraph");
        }}
      >
        <div className="relative -ml-2">
          <button
            type="button"
            aria-label={t("insert.add")}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setInserter((v) => !v)}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-surface-300 bg-white text-surface-600 shadow-sm transition hover:border-surface-900 hover:text-surface-900 dark:border-surface-600 dark:bg-surface-900 dark:text-surface-300 dark:hover:border-surface-100"
          >
            <span className="inline-flex">
              <Plus className="h-4 w-4" />
            </span>
          </button>
          {inserter && (
            <div className="absolute left-0 top-9 z-30">
              <InsertMenu editor={editor as Editor} helpers={helpers} onDone={() => setInserter(false)} />
            </div>
          )}
        </div>
      </FloatingMenu>

      <EditorContent editor={editor} />
    </div>
  );
}
