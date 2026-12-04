// Safe MDX component registry (CLAUDE.md hard rule 6).
//
// A component is a pure function from its parsed node (attributes as
// inert literals, children as an MDX tree) to static HTML. Nothing from
// the document is ever evaluated. Built-ins live in ./builtins.ts;
// extensions add their own with `registerMdxComponent()`.

import type { JsxAttr } from "../markdown/jsx";
import type { DocCard, MarkdownIssue, MarkdownStrings, MdxComponentNode, MdxNode } from "../markdown/types";

export interface MdxRenderApi {
  /** Renders child nodes (Markdown, directives, components) to HTML. */
  renderChildren(nodes: MdxNode[]): string;
  /** Renders a Markdown string (block level). */
  renderMarkdown(text: string): string;
  /** Renders a Markdown string inline (no wrapping <p>). */
  renderInline(text: string): string;
  /** Renders a code block exactly like a fenced one. */
  renderCode(code: string, info: string): string;
  /** Reports a problem (shown by build warnings / lint). */
  report(issue: MarkdownIssue): void;
  /** Deterministic id unique in the document (tabs, details…). */
  uniqueId(prefix: string): string;
  /** Cards of the current category (DocCardList). */
  docCards?: DocCard[];
  strings: MarkdownStrings;
  /** Marks the page as needing the mermaid runtime. */
  useMermaid(): void;
}

export type MdxBlockRenderer = (node: MdxComponentNode, api: MdxRenderApi) => string;

export interface MdxComponentDef {
  /** "block": `<Name>` on its own line(s), children parsed as MDX. "inline": inside a paragraph. */
  kind: "block" | "inline";
  render?: MdxBlockRenderer;
  /** Inline components: replacement for the opening / closing tag. */
  inline?: (closing: boolean, attrs: Record<string, string | true>) => string;
  /** Child-only element handled by its parent (TabItem, summary): no standalone rendering. */
  childOf?: string[];
}

const registry = new Map<string, MdxComponentDef>();

/** Registers (or replaces) a component. A bare function registers a block component. */
export function registerMdxComponent(name: string, renderer: MdxBlockRenderer | MdxComponentDef): void {
  registry.set(name, typeof renderer === "function" ? { kind: "block", render: renderer } : renderer);
}

export function unregisterMdxComponent(name: string): void {
  registry.delete(name);
}

export function getMdxComponent(name: string): MdxComponentDef | undefined {
  return registry.get(name);
}

export function listMdxComponents(): string[] {
  return [...registry.keys()].sort();
}

export type { JsxAttr };
