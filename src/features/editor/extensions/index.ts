// The editor's extension set (shared by the visible editor and the
// headless round-trip check).

import type { AnyExtension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "tiptap-markdown";
import { Admonition, AdmonitionBase } from "./Admonition";
import { CodeBlockMeta } from "./CodeBlockMeta";
import { RawBlock, RawBlockBase } from "./RawBlock";

export function editorExtensions(opts: { placeholder?: string; headless?: boolean } = {}): AnyExtension[] {
  return [
    StarterKit.configure({ codeBlock: false }),
    CodeBlockMeta,
    Link.configure({ openOnClick: false, autolink: false, linkOnPaste: true }),
    Image.configure({ inline: true }),
    ...(opts.headless ? [] : [Placeholder.configure({ placeholder: opts.placeholder ?? "" })]),
    opts.headless ? AdmonitionBase : Admonition,
    opts.headless ? RawBlockBase : RawBlock,
    Markdown.configure({ html: true, tightLists: true, bulletListMarker: "-", linkify: false, breaks: false, transformPastedText: true, transformCopiedText: false }),
  ];
}
