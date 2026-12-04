// Soft line breaks (a single newline inside a paragraph). Markdown renders
// them as a space, so tiptap-markdown used to drop them: after any edit in
// the visual editor, a hand-wrapped paragraph came back as one long line
// (diff noise on every wrapped paragraph). This inline atom keeps them:
// markdown-it's `softbreak` renders a marker span, the node shows as a
// space (what readers see) and serializes back to a newline.

import { Node } from "@tiptap/core";

type MarkdownIt = {
  renderer: { rules: Record<string, ((...args: never[]) => string) | undefined> };
  __agentdocSoftBreak?: boolean;
};
type MarkdownState = { write(s: string): void };
type PmNode = { type: { name?: string } | unknown; isText?: boolean; text?: string | null };
type PmParent = { childCount: number; child(i: number): PmNode };

const MARKER = '<span data-soft-break=""></span>';

// Text that would start a block (list, heading, quote, fence, HTML block,
// setext underline, table row…) if it began a line: there, the newline is
// written as a space (same rendering) so the paragraph keeps its meaning
// even after the text that follows the break was edited.
const BLOCK_START = /^\s*(?:[-+*>|<]|#{1,6}(?:\s|$)|\d{1,9}[.)](?:\s|$)|`{3}|~{3}|[=-]+\s*$|:::)/;

export function softBreakOutput(next: PmNode | null): "\n" | " " {
  if (next && (next.type as { name?: string })?.name === "image") return "\n";
  if (!next || !next.isText || !next.text) return " ";
  return BLOCK_START.test(next.text) ? " " : "\n";
}

export const SoftBreak = Node.create({
  name: "softBreak",
  inline: true,
  group: "inline",
  atom: true,
  selectable: false,

  parseHTML() {
    // Before every other inline rule (spans of pasted HTML have no marker).
    return [{ tag: "span[data-soft-break]", priority: 1000 }];
  },

  renderHTML() {
    return ["span", { "data-soft-break": "", contenteditable: "false" }, " "];
  },

  renderText() {
    return " ";
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, _node: PmNode, parent: PmParent, index: number) {
          state.write(softBreakOutput(index + 1 < parent.childCount ? parent.child(index + 1) : null));
        },
        parse: {
          setup(md: MarkdownIt) {
            if (md.__agentdocSoftBreak) return;
            md.__agentdocSoftBreak = true;
            md.renderer.rules.softbreak = (() => MARKER) as never;
          },
        },
      },
    };
  },
});
