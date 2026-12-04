// Built-in safe MDX components (Docusaurus classic equivalents),
// rendered to static HTML. Interactive bits (tabs, copy buttons) are
// wired by the theme's tiny client script through data attributes.

import { plural } from "../../themes/strings";
import { escapeAttr, escapeHtml } from "../html";
import { attrBool, attrString, parseLiteral, type JsxValue } from "../markdown/jsx";
import type { DocCard, MdxComponentNode, MdxNode } from "../markdown/types";
import { registerMdxComponent, type MdxRenderApi } from "./registry";

// ─── Admonitions ─────────────────────────────────────────────────────────

const ADMONITION_ICONS: Record<string, string> = {
  note: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
  info: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
  secondary: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
  tip: '<path d="M9 21h6v-1H9v1zm3-19a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2z"/>',
  success: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-2 15-5-5 1.4-1.4L10 14.2l7.6-7.6L19 8l-9 9z"/>',
  warning: '<path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>',
  caution: '<path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>',
  important: '<path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>',
  danger: '<path d="M12 2 2 7v6c0 5 4.3 9.7 10 11 5.7-1.3 10-6 10-11V7L12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>',
};

const ADMONITION_TITLES: Record<string, string> = {
  note: "Note",
  tip: "Tip",
  info: "Info",
  warning: "Warning",
  caution: "Caution",
  danger: "Danger",
  important: "Important",
  success: "Success",
  secondary: "Note",
};

export function renderAdmonition(type: string, titleHtml: string | undefined, bodyHtml: string, strings: Record<string, string> = {}): string {
  const kind = type in ADMONITION_ICONS ? type : "note";
  const title = titleHtml ?? escapeHtml(strings[`theme.admonition.${kind}`] ?? ADMONITION_TITLES[kind]);
  // Docusaurus renders "caution" and "warning" alike.
  const variant = kind === "caution" ? "warning" : kind === "important" ? "info" : kind;
  return (
    `<div class="admonition admonition-${kind} admonition--${variant}">` +
    `<div class="admonition-heading"><span class="admonition-icon"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">${ADMONITION_ICONS[kind]}</svg></span>${title}</div>` +
    `<div class="admonition-content">${bodyHtml}</div></div>`
  );
}

registerMdxComponent("Admonition", {
  kind: "block",
  render(node, api) {
    const type = (attrString(node.attrs, "type") ?? "note").toLowerCase();
    const title = attrString(node.attrs, "title");
    return renderAdmonition(type, title === undefined ? undefined : api.renderInline(title), api.renderChildren(node.children), api.strings);
  },
});

// ─── Tabs ────────────────────────────────────────────────────────────────

interface TabSpec {
  value: string;
  label: string;
  isDefault: boolean;
  className?: string;
  children: MdxNode[];
}

function tabSpecs(node: MdxComponentNode, api: MdxRenderApi): TabSpec[] {
  const declared = new Map<string, string>();
  const values = node.attrs.values?.value;
  if (Array.isArray(values)) {
    for (const v of values as JsxValue[]) {
      if (v && typeof v === "object" && !Array.isArray(v) && typeof v.value === "string") {
        declared.set(v.value, typeof v.label === "string" ? v.label : v.value);
      }
    }
  }
  const tabs: TabSpec[] = [];
  for (const child of node.children) {
    if (child.type === "markdown" && !child.text.trim()) continue;
    if (child.type !== "component" || child.name !== "TabItem") {
      if (child.type === "component" || child.type === "markdown") {
        api.report({ rule: "unsupported-mdx", message: "<Tabs> children must all be <TabItem> elements", line: child.line });
      }
      continue;
    }
    const value = attrString(child.attrs, "value") ?? String(tabs.length);
    tabs.push({
      value,
      label: attrString(child.attrs, "label") ?? declared.get(value) ?? value,
      isDefault: attrBool(child.attrs, "default"),
      className: attrString(child.attrs, "className"),
      children: child.children,
    });
  }
  return tabs;
}

registerMdxComponent("Tabs", {
  kind: "block",
  render(node, api) {
    const tabs = tabSpecs(node, api);
    if (tabs.length === 0) return "";
    const groupId = attrString(node.attrs, "groupId");
    const qsAttr = node.attrs.queryString?.value;
    const queryKey = typeof qsAttr === "string" ? qsAttr : qsAttr === true ? groupId : undefined;
    const defaultValue = attrString(node.attrs, "defaultValue") ?? tabs.find((t) => t.isDefault)?.value ?? tabs[0].value;
    const id = api.uniqueId("tabs");
    const className = attrString(node.attrs, "className");
    let head = `<div class="tabs-container${className ? " " + escapeAttr(className) : ""}"${groupId ? ` data-group-id="${escapeAttr(groupId)}"` : ""}${queryKey ? ` data-query-key="${escapeAttr(queryKey)}"` : ""}>`;
    head += `<div role="tablist" aria-orientation="horizontal" class="tabs">`;
    let panels = "";
    tabs.forEach((tab, i) => {
      const selected = tab.value === defaultValue;
      const tabId = `${id}-tab-${i}`;
      const panelId = `${id}-panel-${i}`;
      head += `<button type="button" role="tab" id="${tabId}" aria-controls="${panelId}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}" class="tabs-item${selected ? " tabs-item--active" : ""}${tab.className ? " " + escapeAttr(tab.className) : ""}" data-value="${escapeAttr(tab.value)}">${escapeHtml(tab.label)}</button>`;
      panels += `<div role="tabpanel" id="${panelId}" aria-labelledby="${tabId}" class="tab-panel" data-value="${escapeAttr(tab.value)}"${selected ? "" : " hidden"}>${api.renderChildren(tab.children)}</div>`;
    });
    return `${head}</div><div class="tab-panels">${panels}</div></div>`;
  },
});

registerMdxComponent("TabItem", {
  kind: "block",
  childOf: ["Tabs"],
  render(node, api) {
    api.report({ rule: "unsupported-mdx", message: "<TabItem> outside <Tabs>", line: node.line });
    return api.renderChildren(node.children);
  },
});

// ─── Details ─────────────────────────────────────────────────────────────

function renderDetails(node: MdxComponentNode, api: MdxRenderApi): string {
  let summaryHtml: string | undefined;
  const rest: MdxNode[] = [];
  for (const child of node.children) {
    if (summaryHtml === undefined && child.type === "component" && child.name === "summary") {
      summaryHtml = renderSummaryContent(child, api);
    } else if (summaryHtml === undefined && child.type === "markdown" && /^\s*<summary[\s>]/i.test(child.text)) {
      // Attributes on <summary> (class, onclick…) are dropped: the content is what counts.
      const m = /^\s*<summary(?:\s[^>]*)?>([\s\S]*?)<\/summary>([\s\S]*)$/i.exec(child.text);
      if (m) {
        summaryHtml = api.renderInline(m[1].trim());
        if (m[2].trim()) rest.push({ ...child, text: m[2] });
      } else rest.push(child);
    } else rest.push(child);
  }
  const summaryAttr = attrString(node.attrs, "summary");
  if (summaryHtml === undefined && summaryAttr) summaryHtml = api.renderInline(summaryAttr);
  summaryHtml ??= escapeHtml(api.strings["theme.details.summary"] ?? "Details");
  const open = attrBool(node.attrs, "open") ? " open" : "";
  return `<details class="details"${open}><summary>${summaryHtml}</summary><div class="details-content">${api.renderChildren(rest)}</div></details>`;
}

function renderSummaryContent(node: MdxComponentNode, api: MdxRenderApi): string {
  const text = node.children
    .map((c) => (c.type === "markdown" ? c.text : ""))
    .join(" ")
    .trim();
  return api.renderInline(text);
}

registerMdxComponent("Details", { kind: "block", render: renderDetails });
registerMdxComponent("details", { kind: "block", render: renderDetails });
registerMdxComponent("summary", {
  kind: "block",
  childOf: ["details", "Details"],
  render(node, api) {
    return `<p><strong>${renderSummaryContent(node, api)}</strong></p>`;
  },
});

// ─── DocCardList ─────────────────────────────────────────────────────────

export function renderDocCards(cards: DocCard[], strings: Record<string, string> = {}): string {
  if (cards.length === 0) return "";
  const items = cards
    .map((card) => {
      // Docusaurus DocCard fallback icons (the category one has no variation selector).
      const icon = card.kind === "category" ? "🗃" : card.kind === "link" ? "🔗" : "📄️";
      const desc =
        card.description ??
        (card.kind === "category" && card.count !== undefined
          ? plural(strings["theme.docs.DocCard.categoryDescription.plurals"] ?? "1 item|{count} items", card.count)
          : undefined);
      return (
        `<article class="doc-card doc-card--${card.kind}"><a class="doc-card-link" href="${escapeAttr(card.href)}">` +
        `<h2 class="doc-card-title"><span class="doc-card-icon" aria-hidden="true">${icon}</span> ${escapeHtml(card.title)}</h2>` +
        (desc ? `<p class="doc-card-description">${escapeHtml(desc)}</p>` : "") +
        `</a></article>`
      );
    })
    .join("");
  return `<section class="doc-card-list">${items}</section>`;
}

registerMdxComponent("DocCardList", {
  kind: "block",
  render(_node, api) {
    return renderDocCards(api.docCards ?? [], api.strings);
  },
});

// ─── CodeBlock / Mermaid ─────────────────────────────────────────────────

/** Text content of a component whose children are `{`template`}` / `{"string"}` or plain text. */
export function literalChildren(node: MdxComponentNode): string {
  const text = node.children
    .map((c) => (c.type === "markdown" ? c.text : ""))
    .join("\n")
    .trim();
  if (text.startsWith("{") && text.endsWith("}")) {
    const parsed = parseLiteral(text.slice(1, -1).trim());
    if (parsed.ok && typeof parsed.value === "string") return parsed.value;
  }
  return text;
}

registerMdxComponent("CodeBlock", {
  kind: "block",
  render(node, api) {
    const lang = attrString(node.attrs, "language") ?? "";
    const title = attrString(node.attrs, "title");
    const info = [lang, title !== undefined ? `title="${title.replace(/"/g, "'")}"` : "", attrBool(node.attrs, "showLineNumbers") ? "showLineNumbers" : "", attrString(node.attrs, "metastring") ?? ""]
      .filter(Boolean)
      .join(" ");
    return api.renderCode(literalChildren(node), info);
  },
});

registerMdxComponent("Mermaid", {
  kind: "block",
  render(node, api) {
    const value = attrString(node.attrs, "value") ?? attrString(node.attrs, "chart") ?? literalChildren(node);
    return api.renderCode(value, "mermaid");
  },
});

// ─── Highlight (inline) ──────────────────────────────────────────────────

const SAFE_COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\(\s*[\d.\s,%]+\)|hsla?\(\s*[\d.\s,%deg]+\)|var\(--[\w-]+\))$/i;

registerMdxComponent("Highlight", {
  kind: "inline",
  inline(closing, attrs) {
    if (closing) return "</mark>";
    const color = typeof attrs.color === "string" ? attrs.color.replace(/^\{\s*['"]?|['"]?\s*\}$/g, "") : "";
    const style = color && SAFE_COLOR.test(color) ? ` style="background-color:${color};color:#fff"` : "";
    return `<mark class="mdx-highlight"${style}>`;
  },
});
