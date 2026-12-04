// Blocks of the "+" inserter / Insert menu. Each block runs a Tiptap
// command; the ones needing input (image, doc link, code block) ask the
// host through `helpers`.

import type { Editor } from "@tiptap/core";
import {
  AlertTriangle,
  Braces,
  ChevronRight,
  Code2,
  Flame,
  Heading2,
  Heading3,
  ImageIcon,
  Info,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Minus,
  Network,
  Quote,
  StickyNote,
  Table2,
  type LucideIcon,
} from "lucide-react";

export interface BlockHelpers {
  pickImage(): Promise<{ src: string; alt: string } | null>;
  pickDocLink(): Promise<{ href: string; title: string } | null>;
  askCode(): Promise<{ language: string; title: string } | null>;
}

export interface BlockDef {
  id: string;
  label: string; // editor:blocks.<id>
  icon: LucideIcon;
  group: "text" | "callouts" | "media" | "mdx";
  keywords?: string;
  run(editor: Editor, helpers: BlockHelpers): void | Promise<void>;
}

const TABS = `<Tabs>
  <TabItem value="first" label="First" default>

Content of the first tab.

  </TabItem>
  <TabItem value="second" label="Second">

Content of the second tab.

  </TabItem>
</Tabs>`;

const DETAILS = `<details>
<summary>Click to expand</summary>

Hidden content.

</details>`;

const TABLE = `| Column | Column |
| ------ | ------ |
| Cell   | Cell   |`;

const MERMAID = "graph TD;\n  A[Start] --> B[End];";

const admonition = (type: string, icon: LucideIcon): BlockDef => ({
  id: `admonition-${type}`,
  label: `editor:blocks.admonition.${type}`,
  icon,
  group: "callouts",
  keywords: `admonition callout ${type}`,
  run: (e) => void e.chain().focus().insertAdmonition(type).run(),
});

export const BLOCKS: BlockDef[] = [
  { id: "h2", label: "editor:blocks.h2", icon: Heading2, group: "text", keywords: "heading title", run: (e) => void e.chain().focus().setHeading({ level: 2 }).run() },
  { id: "h3", label: "editor:blocks.h3", icon: Heading3, group: "text", keywords: "heading subtitle", run: (e) => void e.chain().focus().setHeading({ level: 3 }).run() },
  { id: "bullet", label: "editor:blocks.bullet", icon: List, group: "text", keywords: "list ul", run: (e) => void e.chain().focus().toggleBulletList().run() },
  { id: "ordered", label: "editor:blocks.ordered", icon: ListOrdered, group: "text", keywords: "list ol numbered", run: (e) => void e.chain().focus().toggleOrderedList().run() },
  { id: "quote", label: "editor:blocks.quote", icon: Quote, group: "text", keywords: "blockquote", run: (e) => void e.chain().focus().toggleBlockquote().run() },
  {
    id: "code",
    label: "editor:blocks.code",
    icon: Code2,
    group: "text",
    keywords: "code snippet fence",
    run: async (e, h) => {
      const res = await h.askCode();
      if (!res) return;
      const meta = res.title.trim() ? `title="${res.title.trim().replace(/"/g, "'")}"` : null;
      e.chain().focus().insertContent({ type: "codeBlock", attrs: { language: res.language.trim() || null, meta } }).run();
    },
  },
  { id: "divider", label: "editor:blocks.divider", icon: Minus, group: "text", keywords: "hr rule separator", run: (e) => void e.chain().focus().setHorizontalRule().run() },
  admonition("note", StickyNote),
  admonition("tip", Lightbulb),
  admonition("info", Info),
  admonition("warning", AlertTriangle),
  admonition("danger", Flame),
  {
    id: "image",
    label: "editor:blocks.image",
    icon: ImageIcon,
    group: "media",
    keywords: "picture asset",
    run: async (e, h) => {
      const img = await h.pickImage();
      if (img) e.chain().focus().setImage({ src: img.src, alt: img.alt }).run();
    },
  },
  {
    id: "doclink",
    label: "editor:blocks.doclink",
    icon: Link2,
    group: "media",
    keywords: "link page reference",
    run: async (e, h) => {
      const link = await h.pickDocLink();
      if (link) e.chain().focus().insertContent({ type: "text", text: link.title, marks: [{ type: "link", attrs: { href: link.href } }] }).run();
    },
  },
  { id: "table", label: "editor:blocks.table", icon: Table2, group: "media", keywords: "grid", run: (e) => void e.chain().focus().insertRawBlock("table", TABLE).run() },
  { id: "mermaid", label: "editor:blocks.mermaid", icon: Network, group: "media", keywords: "diagram chart", run: (e) => void e.chain().focus().insertContent({ type: "codeBlock", attrs: { language: "mermaid" }, content: [{ type: "text", text: MERMAID }] }).run() },
  { id: "tabs", label: "editor:blocks.tabs", icon: Braces, group: "mdx", keywords: "tabs tabitem", run: (e) => void e.chain().focus().insertRawBlock("tabs", TABS).run() },
  { id: "details", label: "editor:blocks.details", icon: ChevronRight, group: "mdx", keywords: "collapse accordion summary", run: (e) => void e.chain().focus().insertRawBlock("details", DETAILS).run() },
];

export const BLOCK_GROUPS: BlockDef["group"][] = ["text", "callouts", "media", "mdx"];
