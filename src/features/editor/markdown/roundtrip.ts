// Lossless check of the visual editor: a document opens in the WYSIWYG
// only when Markdown → Tiptap → Markdown keeps its meaning (same HTML once
// both sides go through the same directive-aware conversion). Otherwise
// the editor opens it in source mode.

import { Editor, type AnyExtension } from "@tiptap/core";
import { marked } from "marked";
import { toEditorMarkdown } from "./convert";

function normalizeHtml(html: string): string {
  return html
    .replace(/>\s+</g, "><")
    .replace(/\s+/g, " ")
    .replace(/<(\/?)(strong|b)>/g, "<$1strong>")
    .replace(/<(\/?)(em|i)>/g, "<$1em>")
    // `[**x**](y)` ≡ `**[x](y)**`: one canonical mark nesting.
    .replace(/<a ([^>]*)><(strong|em)>((?:(?!<\/?(?:a|strong|em)[ >]).)*?)<\/\2><\/a>/g, "<$2><a $1>$3</a></$2>")
    .trim();
}

export function semanticKey(markdown: string): string {
  return normalizeHtml(marked.parse(toEditorMarkdown(markdown), { async: false, gfm: true }) as string);
}

export function semanticallyEqual(a: string, b: string): boolean {
  return semanticKey(a) === semanticKey(b);
}

// Markdown → editor → Markdown with a headless editor.
export function roundTrip(markdown: string, extensions: AnyExtension[]): string {
  const editor = new Editor({ extensions, content: toEditorMarkdown(markdown) });
  try {
    return (editor.storage.markdown as { getMarkdown(): string }).getMarkdown();
  } finally {
    editor.destroy();
  }
}

export function checkRoundTrip(markdown: string, extensions: AnyExtension[]): { ok: boolean; output: string } {
  try {
    const output = roundTrip(markdown, extensions);
    return { ok: semanticallyEqual(markdown, output), output };
  } catch {
    return { ok: false, output: markdown };
  }
}
