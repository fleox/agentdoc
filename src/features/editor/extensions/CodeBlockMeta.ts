// Code block that keeps the fence meta (`title="x.js"`, `{1,3-5}`,
// `showLineNumbers`) Docusaurus uses: markdown-it's fence renderer is
// patched to carry it as data-meta, serialized back after the language.

import CodeBlock from "@tiptap/extension-code-block";
import { fenceFor } from "../markdown/convert";

type MarkdownIt = {
  renderer: { rules: Record<string, ((...args: never[]) => string) | undefined> };
  __agentdocFenceMeta?: boolean;
};
type MarkdownState = { write(s: string): void; text(s: string, escape?: boolean): void; ensureNewLine(): void; closeBlock(node: unknown): void };

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export const CodeBlockMeta = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      meta: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-meta"),
        renderHTML: (attrs: Record<string, unknown>) => (attrs.meta ? { "data-meta": attrs.meta } : {}),
      },
    };
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: Record<string, unknown>; textContent: string }) {
          const fence = fenceFor(node.textContent);
          const info = [node.attrs.language, node.attrs.meta].filter(Boolean).join(" ");
          state.write(`${fence}${info}\n`);
          state.text(node.textContent, false);
          state.ensureNewLine();
          state.write(fence);
          state.closeBlock(node);
        },
        parse: {
          setup(this: { options: { languageClassPrefix?: string } }, md: MarkdownIt & { set(o: Record<string, unknown>): void }) {
            md.set({ langPrefix: this.options.languageClassPrefix ?? "language-" });
            if (md.__agentdocFenceMeta) return;
            md.__agentdocFenceMeta = true;
            const original = md.renderer.rules.fence as unknown as (tokens: { info: string }[], idx: number, ...rest: unknown[]) => string;
            md.renderer.rules.fence = ((tokens: { info: string }[], idx: number, ...rest: unknown[]) => {
              const html = original(tokens, idx, ...rest);
              const info = (tokens[idx].info ?? "").trim();
              const lang = info.split(/\s+/)[0] ?? "";
              const meta = info.slice(lang.length).trim();
              return meta ? html.replace(/^<pre/, `<pre data-meta="${escapeAttr(meta)}"`) : html;
            }) as never;
          },
          updateDOM(element: HTMLElement) {
            element.innerHTML = element.innerHTML.replace(/\n<\/code><\/pre>/g, "</code></pre>");
          },
        },
      },
    };
  },
});
