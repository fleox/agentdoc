// Raw block: MDX / HTML / JSX / tables / comments the visual editor does
// not model. The source is kept verbatim in an attribute and written back
// byte for byte; the node view shows a readable card and lets the user
// edit the source in place.

import { useEffect, useRef, useState } from "react";
import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Braces, ChevronRight, Code2, FileCode2, MessageSquare, Scissors, Sigma, Table2, Trash2 } from "lucide-react";
import i18n from "../../../i18n";
import { cn } from "../../../shared/lib/utils";
import { decodeAttr, type RawKind } from "../markdown/convert";

type MarkdownState = { write(s: string): void; closeBlock(node: unknown): void };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    rawBlock: {
      insertRawBlock: (kind: RawKind, source: string) => ReturnType;
    };
  }
}

const ICONS: Record<string, typeof Code2> = {
  "mdx-import": FileCode2,
  jsx: Braces,
  tabs: Braces,
  details: ChevronRight,
  html: Code2,
  comment: MessageSquare,
  truncate: Scissors,
  table: Table2,
  math: Sigma,
};

function tabLabels(source: string): string[] {
  return [...source.matchAll(/<TabItem\b[^>]*?(?:label="([^"]*)"|value="([^"]*)")[^>]*>/g)].map((m) => m[1] ?? m[2] ?? "");
}

// Read-only cell text with `code` and **bold** shown as such (preview only;
// the table source is kept byte for byte).
function Cell({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, i) =>
        part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (
          <code key={i} className="rounded bg-surface-100 px-1 font-mono text-[0.95em] dark:bg-surface-800">
            {part.slice(1, -1)}
          </code>
        ) : part.startsWith("**") && part.endsWith("**") && part.length > 3 ? (
          <strong key={i}>{part.slice(2, -2)}</strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

function TablePreview({ source }: { source: string }) {
  const rows = source
    .split("\n")
    .filter((l) => !/^\s*\|?\s*:?-{2,}/.test(l))
    .map((l) => l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim()));
  return (
    <table className="w-full border-collapse text-xs">
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={cn(i === 0 && "font-semibold")}>
            {r.map((c, j) => (
              <td key={j} className="border border-surface-200 px-2 py-1 dark:border-surface-700">
                <Cell text={c} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RawBlockView({ node, updateAttributes, deleteNode, editor, selected }: NodeViewProps) {
  const kind = String(node.attrs.kind || "html");
  const source = String(node.attrs.source ?? "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(source);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!editing) setDraft(source);
  }, [source, editing]);
  useEffect(() => {
    if (editing) ref.current?.focus();
  }, [editing]);
  const Icon = ICONS[kind] ?? Code2;
  const label = i18n.t(`editor:raw.${kind}`, { defaultValue: kind });
  const editable = editor.isEditable;

  if (kind === "truncate") {
    return (
      <NodeViewWrapper className="my-4 flex items-center gap-2 text-2xs uppercase tracking-wide text-surface-400" contentEditable={false} data-raw-block="truncate">
        <span className="h-px flex-1 border-t border-dashed border-surface-300 dark:border-surface-700" />
        <Scissors className="h-3 w-3" /> {label}
        <span className="h-px flex-1 border-t border-dashed border-surface-300 dark:border-surface-700" />
      </NodeViewWrapper>
    );
  }

  const commit = () => {
    setEditing(false);
    if (draft !== source) updateAttributes({ source: draft });
  };

  return (
    <NodeViewWrapper
      contentEditable={false}
      data-raw-block={kind}
      className={cn("my-3 rounded-md border bg-surface-50/70 dark:bg-surface-900/60", selected ? "border-accent-400 ring-1 ring-accent-400" : "border-surface-200 dark:border-surface-700")}
    >
      <div className="flex items-center gap-2 border-b border-surface-200 px-2.5 py-1 text-2xs font-medium uppercase tracking-wide text-surface-500 dark:border-surface-700">
        <Icon className="h-3.5 w-3.5" />
        <span className="flex-1">{label}</span>
        {editable && (
          <>
            <button type="button" className="rounded px-1.5 py-0.5 normal-case tracking-normal hover:bg-surface-200 dark:hover:bg-surface-800" onClick={() => (editing ? commit() : setEditing(true))}>
              {editing ? i18n.t("common.done") : i18n.t("common.edit")}
            </button>
            <button type="button" aria-label={i18n.t("common.delete")} className="rounded p-0.5 hover:bg-surface-200 dark:hover:bg-surface-800" onClick={deleteNode}>
              <span className="inline-flex">
                <Trash2 className="h-3.5 w-3.5" />
              </span>
            </button>
          </>
        )}
      </div>
      {editing ? (
        <textarea
          ref={ref}
          value={draft}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") commit();
          }}
          rows={Math.min(24, Math.max(3, draft.split("\n").length + 1))}
          className="block w-full resize-y bg-transparent p-2.5 font-mono text-xs leading-5 text-surface-800 outline-none dark:text-surface-100"
        />
      ) : (
        <div className="cursor-text p-2.5" onDoubleClick={() => editable && setEditing(true)}>
          {kind === "tabs" && (
            <div className="mb-2 flex flex-wrap gap-1">
              {tabLabels(source).map((l, i) => (
                <span key={i} className={cn("rounded border px-2 py-0.5 text-xs", i === 0 ? "border-surface-400 bg-white font-medium dark:bg-surface-800" : "border-surface-200 text-surface-500 dark:border-surface-700")}>
                  {l || `#${i + 1}`}
                </span>
              ))}
            </div>
          )}
          {kind === "table" ? <TablePreview source={source} /> : <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs leading-5 text-surface-700 dark:text-surface-300">{source}</pre>}
        </div>
      )}
    </NodeViewWrapper>
  );
}

// Without node view: headless round-trip check.
export const RawBlockBase = Node.create({
  name: "rawBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      kind: { default: "html", parseHTML: (el) => el.getAttribute("data-raw-block") || "html" },
      source: { default: "", parseHTML: (el) => decodeAttr(el.getAttribute("data-source")) },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-raw-block]" }];
  },

  renderHTML({ node }) {
    return ["div", { "data-raw-block": node.attrs.kind, "data-source": encodeURIComponent(node.attrs.source ?? "") }];
  },

  addCommands() {
    return {
      insertRawBlock:
        (kind, source) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { kind, source } }),
    };
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: Record<string, unknown> }) {
          state.write(String(node.attrs.source ?? ""));
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

export const RawBlock = RawBlockBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(RawBlockView);
  },
});
