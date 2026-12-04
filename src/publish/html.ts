// HTML helpers shared by the Markdown pipeline, the components and the
// file plan. Pure string functions: no DOM, so they run unchanged in the
// browser (admin preview), Vitest and the bundled CLI.

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Escapes for a double-quoted attribute value. */
export function escapeAttr(value: string): string {
  return value.replace(/[&<>"]/g, (c) => ESCAPES[c]);
}

/** Decodes the few entities that matter for URL / text inspection. */
export function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);?/g, (_, n: string) => safeFromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);?/gi, (_, n: string) => safeFromCodePoint(parseInt(n, 16)))
    .replace(/&(quot|apos|lt|gt|nbsp|amp);/g, (_, name: string) =>
      ({ quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", amp: "&" })[name] ?? "",
    );
}

function safeFromCodePoint(n: number): string {
  try {
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  } catch {
    return "";
  }
}

/** Strips tags and collapses whitespace: HTML → plain text (excerpts, search, llms). */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|button|svg)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/?(p|div|li|ul|ol|h[1-6]|blockquote|pre|tr|td|th|table|br|hr|figure|figcaption|section|article|aside|details|summary)\b[^>]*>/gi, " ")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** Safe URL for href / src: relative, http(s), mailto, tel, anchors; data:image only when `allowDataImage`. */
export function isSafeUrl(url: string, allowDataImage = false): boolean {
  // eslint-disable-next-line no-control-regex
  const normalized = decodeEntities(url).replace(/[\u0000- \u007f]+/g, "").toLowerCase();
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(normalized);
  if (!scheme) return true;
  if (["http", "https", "mailto", "tel"].includes(scheme[1])) return true;
  if (allowDataImage && /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml);/.test(normalized)) return true;
  return false;
}
