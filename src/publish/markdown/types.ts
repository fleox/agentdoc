// Shared types of the Markdown / safe-MDX pipeline.

import type { JsxAttr } from "./jsx";

export type MdxNode =
  | { type: "markdown"; text: string; line: number }
  | { type: "directive"; name: string; title?: string; children: MdxNode[]; line: number }
  | {
      type: "component";
      name: string;
      attrs: Record<string, JsxAttr>;
      children: MdxNode[];
      /** Source of the opening tag (messages, inert rendering). */
      raw: string;
      selfClosing: boolean;
      line: number;
    }
  | { type: "truncate"; line: number };

export type MdxComponentNode = Extract<MdxNode, { type: "component" }>;

export interface MarkdownIssue {
  rule: "unsupported-mdx" | "broken-link" | "broken-image" | "mdx-import" | "markdown";
  message: string;
  line?: number;
}

export interface TocEntry {
  id: string;
  text: string;
  level: number;
}

/** A card of a DocCardList / generated index. */
export interface DocCard {
  title: string;
  href: string;
  description?: string;
  kind: "doc" | "category" | "link";
  /** Number of items of a category card. */
  count?: number;
}

/** Theme strings the Markdown output itself needs (admonition titles, copy button…). */
export type MarkdownStrings = Record<string, string>;
