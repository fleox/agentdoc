// The editor's extension set (shared by the visible editor and the
// headless round-trip check).

import type { AnyExtension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Code from "@tiptap/extension-code";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "tiptap-markdown";
import { Admonition, AdmonitionBase } from "./Admonition";
import { CodeBlockMeta } from "./CodeBlockMeta";
import { RawBlock, RawBlockBase } from "./RawBlock";
import { SoftBreak } from "./SoftBreak";

export interface EditorExtensionOptions {
  placeholder?: string;
  headless?: boolean;
  // Displayable URL of an image reference (the Markdown src is kept as is).
  resolveImage?(src: string): Promise<string | null>;
}

// Image whose <img> shows the resolved asset (object URL) while the node
// keeps the original Markdown src.
function imageExtension(resolve?: EditorExtensionOptions["resolveImage"]) {
  const base = Image.configure({ inline: true });
  if (!resolve) return base;
  return base.extend({
    addNodeView() {
      return ({ node }) => {
        const img = document.createElement("img");
        const apply = (n: typeof node) => {
          img.alt = (n.attrs.alt as string) ?? "";
          if (n.attrs.title) img.title = n.attrs.title as string;
          const src = (n.attrs.src as string) ?? "";
          img.dataset.src = src;
          void resolve(src).then((url) => {
            if (img.dataset.src === src) img.src = url ?? src;
          });
        };
        apply(node);
        return {
          dom: img,
          update: (next) => {
            if (next.type !== node.type) return false;
            apply(next);
            return true;
          },
        };
      };
    },
  });
}

export function editorExtensions(opts: EditorExtensionOptions = {}): AnyExtension[] {
  return [
    StarterKit.configure({ codeBlock: false, code: false }),
    // Inline code combines with bold / italic / links (`**`x`**`, `[`x`](y)`
    // are everywhere in real docs); Tiptap's default excludes every mark.
    // Lowest priority = innermost mark: `[`x`](y)`, never `` `[x](y)` ``.
    Code.extend({ excludes: "", priority: 80 }),
    CodeBlockMeta,
    // Mark nesting on output: bold / italic (100) > link (90) > code (80),
    // i.e. `**[`x`](y)**`. `[**x**](y)` reads the same and is treated as
    // equal by the round-trip check.
    // Tiptap's default URI check rejects relative links such as
    // `tutorial/page.md` (a character-class range bug that excludes "/"):
    // accept every href except script / data URLs.
    Link.extend({ priority: 90 }).configure({
      openOnClick: false,
      autolink: false,
      linkOnPaste: true,
      isAllowedUri: (url) => !/^\s*(javascript|vbscript|data):/i.test(url),
    }),
    imageExtension(opts.headless ? undefined : opts.resolveImage),
    // Hand-wrapped paragraphs keep their line breaks (no diff noise).
    SoftBreak,
    ...(opts.headless ? [] : [Placeholder.configure({ placeholder: opts.placeholder ?? "" })]),
    opts.headless ? AdmonitionBase : Admonition,
    opts.headless ? RawBlockBase : RawBlock,
    Markdown.configure({ html: true, tightLists: true, bulletListMarker: "-", linkify: false, breaks: false, transformPastedText: true, transformCopiedText: false }),
  ];
}
