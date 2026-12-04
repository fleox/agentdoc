// Tiny, inert JSX tag reader for the safe MDX subset. Nothing here is
// ever evaluated: attribute expressions are parsed as JSON-like
// literals (strings, numbers, booleans, null, arrays, objects with bare
// or quoted keys, template strings without `${}`); anything else is kept
// as its source text and reported as unsupported by the caller.

export type JsxValue = string | number | boolean | null | JsxValue[] | { [key: string]: JsxValue };

export interface JsxAttr {
  /** Parsed value; `true` for a bare attribute. */
  value: JsxValue | undefined;
  /** Source text of the value (for messages). */
  source: string;
  /** The value is a `{expression}` we could not parse as a literal. */
  unsupported?: boolean;
}

export interface JsxTag {
  name: string;
  attrs: Record<string, JsxAttr>;
  selfClosing: boolean;
  closing: boolean;
  /** Index just after the closing `>` of the tag in the input. */
  end: number;
}

const NAME_RE = /[A-Za-z][\w.:-]*/y;

/** Reads a JSX tag starting at `start` (which must point at `<`). Returns null when it is not a complete tag. */
export function readJsxTag(input: string, start: number): JsxTag | null {
  if (input[start] !== "<") return null;
  let i = start + 1;
  let closing = false;
  if (input[i] === "/") {
    closing = true;
    i++;
  }
  NAME_RE.lastIndex = i;
  const nameMatch = NAME_RE.exec(input);
  if (!nameMatch) return null;
  const name = nameMatch[0];
  i = NAME_RE.lastIndex;
  const attrs: Record<string, JsxAttr> = {};
  for (;;) {
    while (i < input.length && /\s/.test(input[i])) i++;
    if (i >= input.length) return null;
    const c = input[i];
    if (c === ">") return { name, attrs, selfClosing: false, closing, end: i + 1 };
    if (c === "/" && input[i + 1] === ">") return { name, attrs, selfClosing: true, closing, end: i + 2 };
    if (c === "{") {
      // Spread attribute `{...props}`: skipped, flagged.
      const close = matchBrace(input, i);
      if (close < 0) return null;
      attrs[`{${input.slice(i + 1, close).trim()}}`] = { value: undefined, source: input.slice(i, close + 1), unsupported: true };
      i = close + 1;
      continue;
    }
    const attrName = /[^\s"'>/=]+/y;
    attrName.lastIndex = i;
    const am = attrName.exec(input);
    if (!am) return null;
    i = attrName.lastIndex;
    while (i < input.length && /\s/.test(input[i])) i++;
    if (input[i] !== "=") {
      attrs[am[0]] = { value: true, source: "" };
      continue;
    }
    i++;
    while (i < input.length && /\s/.test(input[i])) i++;
    const q = input[i];
    if (q === '"' || q === "'") {
      const close = input.indexOf(q, i + 1);
      if (close < 0) return null;
      attrs[am[0]] = { value: input.slice(i + 1, close), source: input.slice(i, close + 1) };
      i = close + 1;
    } else if (q === "{") {
      const close = matchBrace(input, i);
      if (close < 0) return null;
      const source = input.slice(i + 1, close);
      const parsed = parseLiteral(source);
      attrs[am[0]] = parsed.ok ? { value: parsed.value, source } : { value: undefined, source, unsupported: true };
      i = close + 1;
    } else {
      const bare = /[^\s"'=<>`]+/y;
      bare.lastIndex = i;
      const bm = bare.exec(input);
      if (!bm) return null;
      attrs[am[0]] = { value: bm[0], source: bm[0] };
      i = bare.lastIndex;
    }
  }
}

/** Index of the `}` matching the `{` at `start` (strings and templates skipped), or -1. */
export function matchBrace(input: string, start: number): number {
  let depth = 0;
  for (let i = start; i < input.length; i++) {
    const c = input[i];
    if (c === '"' || c === "'" || c === "`") {
      const close = skipString(input, i);
      if (close < 0) return -1;
      i = close;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function skipString(input: string, start: number): number {
  const q = input[start];
  for (let i = start + 1; i < input.length; i++) {
    if (input[i] === "\\") {
      i++;
      continue;
    }
    if (input[i] === q) return i;
  }
  return -1;
}

/** Parses a JS literal expression without evaluating anything. */
export function parseLiteral(source: string): { ok: true; value: JsxValue } | { ok: false } {
  const p = new LiteralParser(source);
  try {
    const value = p.value();
    p.ws();
    if (p.i !== source.length) return { ok: false };
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
}

class LiteralParser {
  i = 0;
  constructor(private s: string) {}

  ws(): void {
    for (;;) {
      while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
      if (this.s.startsWith("//", this.i)) {
        const nl = this.s.indexOf("\n", this.i);
        this.i = nl < 0 ? this.s.length : nl + 1;
      } else if (this.s.startsWith("/*", this.i)) {
        const end = this.s.indexOf("*/", this.i + 2);
        if (end < 0) throw new Error("comment");
        this.i = end + 2;
      } else return;
    }
  }

  value(): JsxValue {
    this.ws();
    const c = this.s[this.i];
    if (c === "[") return this.array();
    if (c === "{") return this.object();
    if (c === '"' || c === "'" || c === "`") return this.string();
    const num = /-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy;
    num.lastIndex = this.i;
    const nm = num.exec(this.s);
    if (nm) {
      this.i = num.lastIndex;
      return Number(nm[0]);
    }
    for (const [word, v] of [["true", true], ["false", false], ["null", null]] as const) {
      if (this.s.startsWith(word, this.i) && !/[\w$]/.test(this.s[this.i + word.length] ?? "")) {
        this.i += word.length;
        return v;
      }
    }
    throw new Error("unsupported");
  }

  string(): string {
    const q = this.s[this.i];
    const end = skipString(this.s, this.i);
    if (end < 0) throw new Error("string");
    const raw = this.s.slice(this.i + 1, end);
    if (q === "`" && raw.includes("${")) throw new Error("template");
    this.i = end + 1;
    return raw.replace(/\\(u\{?[0-9a-fA-F]+\}?|.)/gs, (_, e: string) => {
      if (e.startsWith("u")) return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ""), 16));
      return ({ n: "\n", t: "\t", r: "\r" } as Record<string, string>)[e] ?? e;
    });
  }

  array(): JsxValue[] {
    this.i++;
    const out: JsxValue[] = [];
    for (;;) {
      this.ws();
      if (this.s[this.i] === "]") {
        this.i++;
        return out;
      }
      out.push(this.value());
      this.ws();
      if (this.s[this.i] === ",") this.i++;
      else if (this.s[this.i] !== "]") throw new Error("array");
    }
  }

  object(): { [key: string]: JsxValue } {
    this.i++;
    const out: { [key: string]: JsxValue } = {};
    for (;;) {
      this.ws();
      if (this.s[this.i] === "}") {
        this.i++;
        return out;
      }
      let key: string;
      const c = this.s[this.i];
      if (c === '"' || c === "'") key = this.string();
      else {
        const id = /[A-Za-z_$][\w$]*/y;
        id.lastIndex = this.i;
        const m = id.exec(this.s);
        if (!m) throw new Error("key");
        key = m[0];
        this.i = id.lastIndex;
      }
      this.ws();
      if (this.s[this.i] !== ":") throw new Error("colon");
      this.i++;
      out[key] = this.value();
      this.ws();
      if (this.s[this.i] === ",") this.i++;
      else if (this.s[this.i] !== "}") throw new Error("object");
    }
  }
}

/** Attribute as string (string / number values), else undefined. */
export function attrString(attrs: Record<string, JsxAttr>, name: string): string | undefined {
  const v = attrs[name]?.value;
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return undefined;
}

/** Attribute as boolean: bare / `{true}` / "true". */
export function attrBool(attrs: Record<string, JsxAttr>, name: string): boolean {
  const v = attrs[name]?.value;
  return v === true || v === "true";
}
