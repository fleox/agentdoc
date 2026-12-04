// Admonition node (`:::note Title` … `:::`): a block container with a
// type and an optional title, edited in place (React node view) and
// serialized back to the Docusaurus directive syntax.

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { AlertTriangle, Flame, Info, Lightbulb, StickyNote, Trash2, type LucideIcon } from "lucide-react";
import { cn } from "../../../shared/lib/utils";
import { admonitionHead, ADMONITION_TYPES, decodeAttr } from "../markdown/convert";

type MarkdownState = { write(s: string): void; closeBlock(node: unknown): void; renderContent(node: unknown): void };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    admonition: {
      insertAdmonition: (type: string, title?: string) => ReturnType;
    };
  }
}

export const ADMONITION_STYLES: Record<string, { icon: LucideIcon; box: string; head: string }> = {
  note: { icon: StickyNote, box: "border-surface-300 bg-surface-50 dark:border-surface-600 dark:bg-surface-800/50", head: "text-surface-700 dark:text-surface-200" },
  tip: { icon: Lightbulb, box: "border-emerald-300 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10", head: "text-emerald-800 dark:text-emerald-200" },
  info: { icon: Info, box: "border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10", head: "text-sky-800 dark:text-sky-200" },
  warning: { icon: AlertTriangle, box: "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10", head: "text-amber-800 dark:text-amber-200" },
  caution: { icon: AlertTriangle, box: "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10", head: "text-amber-800 dark:text-amber-200" },
  danger: { icon: Flame, box: "border-red-300 bg-red-50 dark:border-red-500/40 dark:bg-red-500/10", head: "text-red-800 dark:text-red-200" },
};

function AdmonitionView({ node, updateAttributes, deleteNode, editor }: NodeViewProps) {
  const type = String(node.attrs.type || "note");
  const style = ADMONITION_STYLES[type] ?? ADMONITION_STYLES.note;
  const Icon = style.icon;
  const editable = editor.isEditable;
  return (
    <NodeViewWrapper className={cn("my-3 rounded-md border-l-4 px-3 py-2", style.box)} data-admonition={type}>
      <div className={cn("mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide", style.head)} contentEditable={false}>
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <select
          aria-label="Admonition type"
          disabled={!editable}
          value={type}
          onChange={(e) => updateAttributes({ type: e.target.value })}
          className="cursor-pointer appearance-none bg-transparent font-semibold uppercase outline-none"
        >
          {[...new Set([...ADMONITION_TYPES, type])].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input
          aria-label="Admonition title"
          disabled={!editable}
          value={String(node.attrs.title ?? "")}
          placeholder="Title"
          onChange={(e) => updateAttributes({ title: e.target.value })}
          className="min-w-0 flex-1 bg-transparent text-xs font-medium normal-case tracking-normal outline-none placeholder:text-current placeholder:opacity-40"
        />
        {editable && (
          <button type="button" aria-label="Remove" onClick={deleteNode} className="opacity-50 hover:opacity-100">
            <span className="inline-flex">
              <Trash2 className="h-3.5 w-3.5" />
            </span>
          </button>
        )}
      </div>
      <NodeViewContent className="admonition-content" />
    </NodeViewWrapper>
  );
}

// Without node view: headless round-trip check.
export const AdmonitionBase = Node.create({
  name: "admonition",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      type: { default: "note", parseHTML: (el) => el.getAttribute("data-admonition") || "note" },
      title: { default: "", parseHTML: (el) => decodeAttr(el.getAttribute("data-title")) },
      colons: { default: 3, parseHTML: (el) => Number(el.getAttribute("data-colons")) || 3 },
      bracket: { default: false, parseHTML: (el) => el.getAttribute("data-bracket") === "1" },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-admonition]" }];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-admonition": node.attrs.type, "data-title": encodeURIComponent(node.attrs.title ?? "") }), 0];
  },

  addCommands() {
    return {
      insertAdmonition:
        (type, title = "") =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { type, title }, content: [{ type: "paragraph" }] }),
    };
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: Record<string, unknown> }) {
          state.write(admonitionHead(String(node.attrs.type), String(node.attrs.title ?? "").trim(), Number(node.attrs.colons) || 3, !!node.attrs.bracket));
          state.closeBlock(node);
          state.renderContent(node);
          state.write(":".repeat(Math.max(3, Number(node.attrs.colons) || 3)));
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

export const Admonition = AdmonitionBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(AdmonitionView);
  },
});
