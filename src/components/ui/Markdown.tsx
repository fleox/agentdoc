import { useMemo } from "react";
import { Marked, type Tokens } from "marked";
import DOMPurify from "dompurify";
import { cn } from "../../shared/lib/utils";

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Short user markdown in the admin UI (descriptions, notes) — NOT the
// docs renderer (src/publish/ renders pages). Images: `https://` only;
// anything else (http:, data:, javascript:…) is dropped to its alt text.
const md = new Marked({ async: false, gfm: true, breaks: true });
md.use({
  renderer: {
    image({ href, text, title }: Tokens.Image): string {
      const alt = escapeAttr(text ?? "");
      if (/^https:\/\//i.test(href ?? "")) return `<img src="${escapeAttr(href)}" alt="${alt}"${title ? ` title="${escapeAttr(title)}"` : ""} loading="lazy" referrerpolicy="no-referrer">`;
      return alt;
    },
  },
});

// Raw <img> tags in the source: same rule (only https: survives).
function restrictImages(html: string): string {
  if (typeof document === "undefined" || !html.includes("<img")) return html;
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  for (const img of [...tpl.content.querySelectorAll("img")]) {
    const src = img.getAttribute("src");
    if (!src || !/^https:\/\//i.test(src)) img.replaceWith(document.createTextNode(img.getAttribute("alt") ?? ""));
  }
  return tpl.innerHTML;
}

// Renders user markdown sanitised by DOMPurify.
export function renderMarkdown(source: string): string {
  const html = md.parse(source ?? "") as string;
  const purify = typeof window !== "undefined" ? DOMPurify : null;
  if (!purify || typeof purify.sanitize !== "function") return html.replace(/<script[\s\S]*?<\/script>/gi, "");
  return restrictImages(purify.sanitize(html, { USE_PROFILES: { html: true } }));
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  return (
    <div
      className={cn(
        "markdown break-words text-sm leading-relaxed text-surface-700 dark:text-surface-200",
        "[&_a]:text-accent-700 [&_a]:underline dark:[&_a]:text-accent-300 [&_blockquote]:border-l-2 [&_blockquote]:border-surface-200 [&_blockquote]:pl-3 [&_blockquote]:text-surface-500",
        "[&_code]:rounded [&_code]:bg-surface-100 [&_code]:px-1 [&_code]:text-[12px] dark:[&_code]:bg-surface-800 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:font-semibold",
        "[&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-surface-100 [&_pre]:p-2 dark:[&_pre]:bg-surface-800 [&_ul]:list-disc [&_ul]:pl-5",
        "[&_img]:my-1.5 [&_img]:max-h-80 [&_img]:max-w-full [&_img]:rounded-md [&_img]:border [&_img]:border-surface-200 dark:[&_img]:border-surface-700",
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
