// Whitelist HTML sanitizer that needs no DOM.
//
// DOMPurify needs a window: available in the admin, but the CLI bundle
// would have to ship an emulated DOM just for it. The Markdown pipeline
// only lets raw HTML through in small fragments (marked `html` tokens),
// everything else is produced by our own renderers, so a strict tag /
// attribute whitelist over a tag tokenizer is enough and behaves the
// same everywhere. Anything not on the list is dropped (tags) or
// escaped (capitalised JSX the component registry does not know).

import { escapeAttr, escapeHtml, isSafeUrl } from "../html";

const ALLOWED_TAGS = new Set([
  "a", "abbr", "address", "b", "bdi", "bdo", "blockquote", "br", "caption", "cite", "code", "col", "colgroup", "dd", "del",
  "details", "dfn", "div", "dl", "dt", "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img",
  "ins", "kbd", "li", "mark", "ol", "p", "picture", "pre", "q", "rp", "rt", "ruby", "s", "samp", "small", "source", "span",
  "strong", "sub", "summary", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "time", "tr", "u", "ul", "var",
  "video", "audio", "track", "wbr", "center", "font",
]);

/** Elements removed together with their content. */
const DROP_WITH_CONTENT = new Set(["script", "style", "template", "iframe", "object", "embed", "noscript", "textarea", "select", "title", "head", "math", "svg"]);

const VOID_TAGS = new Set(["br", "col", "hr", "img", "source", "track", "wbr"]);

const GLOBAL_ATTRS = new Set(["id", "class", "title", "lang", "dir", "role", "hidden", "tabindex"]);
const TAG_ATTRS: Record<string, string[]> = {
  a: ["href", "target", "rel", "name", "download"],
  img: ["src", "alt", "width", "height", "loading", "srcset", "sizes", "decoding"],
  source: ["src", "srcset", "type", "media", "sizes"],
  video: ["src", "controls", "width", "height", "poster", "autoplay", "muted", "loop", "playsinline", "preload"],
  audio: ["src", "controls", "autoplay", "muted", "loop", "preload"],
  track: ["src", "kind", "srclang", "label", "default"],
  td: ["colspan", "rowspan", "align", "valign", "scope"],
  th: ["colspan", "rowspan", "align", "valign", "scope"],
  col: ["span", "width"],
  colgroup: ["span"],
  ol: ["start", "type", "reversed"],
  li: ["value"],
  details: ["open"],
  time: ["datetime"],
  q: ["cite"],
  blockquote: ["cite"],
  del: ["cite", "datetime"],
  ins: ["cite", "datetime"],
  p: ["align"],
  div: ["align"],
  table: ["align", "width"],
  font: ["color"],
};
const URL_ATTRS = new Set(["href", "src", "poster", "cite"]);

export interface SanitizeOptions {
  /** Rewrites href / src values (doc links, asset paths) before the safety check. */
  rewriteUrl?: (url: string, attr: string, tag: string) => string;
  /** Called with the raw tag text of a capitalised (JSX) tag the registry does not handle. */
  onUnknownJsx?: (tag: string) => void;
  /** Called for a JSX expression attribute (`style={{…}}`) that is dropped (only literals are kept). */
  onDroppedExpression?: (tag: string, attr: string) => void;
  /** Inline component hook: returns replacement HTML for a tag, or undefined to fall through. */
  inlineComponent?: (name: string, closing: boolean, attrs: Record<string, string | true>) => string | undefined;
}

const TOKEN_RE =
  /<!--[\s\S]*?(?:-->|$)|<(\/?)([A-Za-z][\w.:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\}|[^\s"'=<>`]+))?)*)\s*(\/?)>|<|[^<]+/g;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\{(?:[^{}]|\{[^{}]*\})*\})|([^\s"'=<>`]+)))?/g;

export function parseHtmlAttrs(source: string): Record<string, string | true> {
  const out: Record<string, string | true> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(source))) {
    const value = m[2] ?? m[3] ?? m[4] ?? m[5];
    out[m[1]] = value === undefined ? true : value;
  }
  return out;
}

export function sanitizeHtml(html: string, opts: SanitizeOptions = {}): string {
  let out = "";
  let dropping: string | null = null;
  let dropDepth = 0;
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(html))) {
    const token = m[0];
    if (token.startsWith("<!--")) continue; // comments never reach the page
    if (token === "<") {
      if (!dropping) out += "&lt;";
      continue;
    }
    if (m[2] === undefined) {
      if (!dropping) out += token.replace(/>/g, "&gt;");
      continue;
    }
    const closing = m[1] === "/";
    const rawName = m[2];
    const name = rawName.toLowerCase();
    if (dropping) {
      if (name === dropping) dropDepth += closing ? -1 : m[4] ? 0 : 1;
      if (dropDepth <= 0) dropping = null;
      continue;
    }
    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !m[4]) {
        dropping = name;
        dropDepth = 1;
      }
      continue;
    }
    const attrs = parseHtmlAttrs(m[3] ?? "");
    if (/^[A-Z]/.test(rawName) || rawName.includes(".")) {
      const replaced = opts.inlineComponent?.(rawName, closing, attrs);
      if (replaced !== undefined) {
        out += replaced;
      } else {
        opts.onUnknownJsx?.(token);
        out += escapeHtml(token);
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;
    if (closing) {
      if (!VOID_TAGS.has(name)) out += `</${name}>`;
      continue;
    }
    out += `<${name}${renderAttrs(name, attrs, opts)}>`;
  }
  return out;
}

function renderAttrs(tag: string, attrs: Record<string, string | true>, opts: SanitizeOptions): string {
  let out = "";
  const allowed = TAG_ATTRS[tag] ?? [];
  for (const [rawKey, rawValue] of Object.entries(attrs)) {
    let key = rawKey.toLowerCase();
    if (typeof rawValue === "string" && rawValue.startsWith("{") && !/^\{\s*(?:"[^"]*"|'[^']*'|\d+(?:\.\d+)?)\s*\}$/.test(rawValue)) {
      opts.onDroppedExpression?.(tag, rawKey);
      continue;
    }
    if (key === "classname") key = "class";
    if (key === "htmlfor") continue;
    const ok = GLOBAL_ATTRS.has(key) || allowed.includes(key) || /^aria-[a-z-]+$/.test(key) || /^data-[a-z0-9-]+$/.test(key);
    if (!ok) continue;
    if (rawValue === true) {
      out += ` ${key}`;
      continue;
    }
    if (rawValue.startsWith("{")) {
      // JSX expression attribute: only plain string / number literals survive.
      const literal = /^\{\s*(?:"([^"]*)"|'([^']*)'|(\d+(?:\.\d+)?))\s*\}$/.exec(rawValue);
      if (!literal) continue;
      out += ` ${key}="${escapeAttr(literal[1] ?? literal[2] ?? literal[3])}"`;
      continue;
    }
    let value = rawValue;
    if (URL_ATTRS.has(key)) {
      if (opts.rewriteUrl) value = opts.rewriteUrl(value, key, tag);
      if (!isSafeUrl(value, tag === "img" || tag === "source")) continue;
    }
    if (key === "srcset") {
      const candidates = value.split(",").map((c) => c.trim());
      if (candidates.some((c) => !isSafeUrl(c.split(/\s+/)[0] ?? ""))) continue;
    }
    if (key === "target") {
      out += ` target="${escapeAttr(value)}"`;
      if (!("rel" in attrs) && value === "_blank") out += ' rel="noopener noreferrer"';
      continue;
    }
    out += ` ${key}="${escapeAttr(value)}"`;
  }
  return out;
}
