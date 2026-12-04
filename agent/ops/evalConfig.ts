import * as nodeModule from "node:module";

// Evaluates a Docusaurus config / sidebars module (docusaurus.config.ts|js,
// sidebars.ts|js) in Node, WITHOUT its dependencies, so `import
// docusaurus` gets the real object instead of a best-effort parse:
//
//   - TypeScript is stripped with node:module stripTypeScriptTypes (Node
//     22.13+ / 23.2+), else with a small regex transform that covers what
//     Docusaurus configs use (`import type`, `const x: T =`, `satisfies T`,
//     `as T`);
//   - every import / require of a package resolves to an inert stub (a
//     callable Proxy): `prismThemes.github` or `require.resolve('x')` work,
//     their values just don't survive the JSON round trip;
//   - ESM (`export default`) and CommonJS (`module.exports =`) both work;
//     an exported (async) function is called.
//
// The result is plain JSON (functions and stubs dropped). It is the user's
// own project, evaluated on their computer like Docusaurus itself would.
// The bundle stays self-contained: no esbuild / typescript at runtime.

export interface EvalResult {
  value: unknown;
  warnings: string[];
}

type Stripper = (code: string, opts?: { mode?: "strip" | "transform" }) => string;

export function stripTypes(code: string): string {
  const native = (nodeModule as unknown as { stripTypeScriptTypes?: Stripper }).stripTypeScriptTypes;
  if (typeof native === "function") {
    try {
      // "strip" mode keeps positions and refuses enums / namespaces.
      return withoutExperimentalWarning(() => native(code, { mode: "strip" }));
    } catch {
      /* fall through to the regex transform */
    }
  }
  return regexStripTypes(code);
}

// Node prints "ExperimentalWarning: stripTypeScriptTypes is an experimental
// feature" on the first call. Scoped silence: only that warning, only
// during the call (process.emitWarning is restored right after; no global
// warning filter is installed).
export function withoutExperimentalWarning<T>(fn: () => T): T {
  const original = process.emitWarning;
  process.emitWarning = function (this: unknown, warning: string | Error, ...rest: unknown[]) {
    const text = typeof warning === "string" ? warning : warning?.message ?? "";
    const type = typeof rest[0] === "string" ? rest[0] : (rest[0] as { type?: string } | undefined)?.type ?? (warning instanceof Error ? warning.name : "");
    if (type === "ExperimentalWarning" && /stripTypeScriptTypes|Type Stripping/i.test(text)) return;
    return (original as (...a: unknown[]) => void).call(process, warning, ...rest);
  } as typeof process.emitWarning;
  try {
    return fn();
  } finally {
    process.emitWarning = original;
  }
}

// Small, conservative TS → JS transform for config files.
export function regexStripTypes(code: string): string {
  return code
    .replace(/^\s*import\s+type\s[^;]*;?\s*$/gm, "")
    .replace(/^\s*export\s+type\s[^;]*;?\s*$/gm, "")
    .replace(/import\s*\{([^}]*)\}\s*from/g, (_m, names: string) => `import {${names.split(",").filter((n) => !/^\s*type\s/.test(n)).join(",")}} from`)
    .replace(/\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[A-Za-z_$][\w$.]*(?:<[^=;]*?>)?(?:\[\])?\s*=/g, "$1 $2 =")
    .replace(/\s+satisfies\s+[A-Za-z_$][\w$.]*(?:<[^>]*>)?/g, "")
    .replace(/\s+as\s+const\b/g, "")
    .replace(/\s+as\s+[A-Z][\w$.]*(?:<[^>]*>)?(?:\[\])?/g, "")
    .replace(/\(\s*([A-Za-z_$][\w$]*)\s*:\s*[A-Za-z_$][\w$.]*(?:<[^>]*>)?\s*\)/g, "($1)");
}

// A value standing for any module: every property is a stub too, calling
// it returns a stub, and it serialises to nothing.
function stub(name: string): unknown {
  const fn = function () {
    return undefined;
  };
  return new Proxy(fn, {
    get(_t, prop) {
      if (prop === Symbol.toPrimitive) return () => name;
      if (prop === "toJSON") return () => undefined;
      if (prop === "then") return undefined;
      if (prop === "default" || prop === "__esModule") return prop === "__esModule" ? true : stub(name);
      if (prop === "resolve") return (spec: string) => spec;
      return stub(`${name}.${String(prop)}`);
    },
    apply() {
      return stub(`${name}()`);
    },
  });
}

function makeRequire(): ((id: string) => unknown) & { resolve: (id: string) => string } {
  const req = ((id: string) => stub(id)) as ((id: string) => unknown) & { resolve: (id: string) => string };
  req.resolve = (id: string) => id;
  return req;
}

// ESM import declarations → stub bindings (imports are hoisted, so they can
// all become top-of-function consts).
export function rewriteImports(code: string): { code: string; isEsm: boolean } {
  let isEsm = false;
  let out = code.replace(/^\s*import\s+([\s\S]*?)\s+from\s+(['"])([^'"]+)\2\s*;?/gm, (_m, clause: string, _q, spec: string) => {
    isEsm = true;
    const parts: string[] = [];
    const c = clause.trim();
    const ns = /^\*\s+as\s+([\w$]+)$/.exec(c);
    if (ns) return `const ${ns[1]} = __stub(${JSON.stringify(spec)});`;
    const braces = /\{([\s\S]*)\}/.exec(c);
    const def = c.replace(/\{[\s\S]*\}/, "").replace(/,/g, "").trim();
    if (def) parts.push(`const ${def} = __stub(${JSON.stringify(spec)});`);
    if (braces) {
      const names = braces[1].split(",").map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/\s+as\s+/, ": "));
      if (names.length) parts.push(`const { ${names.join(", ")} } = __stub(${JSON.stringify(spec)});`);
    }
    return parts.join(" ");
  });
  out = out.replace(/^\s*import\s+(['"])[^'"]+\1\s*;?/gm, () => {
    isEsm = true;
    return "";
  });
  if (/^\s*export\s+default\s/m.test(out)) {
    isEsm = true;
    out = out.replace(/^\s*export\s+default\s+/m, "__exports.default = ");
  }
  out = out.replace(/^\s*export\s+(const|let|var|function|async function)\s+/gm, (_m, kw: string) => {
    isEsm = true;
    return `${kw} `;
  });
  return { code: out, isEsm };
}

function toJson(value: unknown): unknown {
  const seen = new WeakSet<object>();
  return JSON.parse(
    JSON.stringify(value, (_k, v: unknown) => {
      if (typeof v === "function") return undefined;
      if (v && typeof v === "object") {
        if (seen.has(v)) return undefined;
        seen.add(v);
      }
      return v;
    }) ?? "null",
  );
}

// Evaluates the module source. `filename` decides TS stripping.
export async function evaluateConfigModule(source: string, filename: string): Promise<EvalResult> {
  const warnings: string[] = [];
  const js = /\.(ts|mts|cts|tsx)$/.test(filename) ? stripTypes(source) : source;
  const { code } = rewriteImports(js);
  const module = { exports: {} as unknown };
  const exportsObj: Record<string, unknown> = {};
  const fakeProcess = { env: { ...process.env }, cwd: () => process.cwd(), platform: process.platform, versions: process.versions };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function("require", "module", "exports", "__exports", "__stub", "__dirname", "__filename", "process", `"use strict";\n${code}\n`);
  try {
    fn(makeRequire(), module, module.exports, exportsObj, stub, "/", filename, fakeProcess);
  } catch (err) {
    throw new Error(`${filename}: evaluation failed: ${(err as Error).message}`);
  }
  let value: unknown = "default" in exportsObj ? exportsObj.default : module.exports;
  if (value && typeof value === "object" && "default" in (value as object) && Object.keys(value as object).length === 1) value = (value as { default: unknown }).default;
  if (typeof value === "function") value = await (value as () => unknown)();
  else if (value && typeof (value as Promise<unknown>).then === "function") value = await value;
  if (value === undefined || value === null || (typeof value === "object" && !Object.keys(value as object).length)) warnings.push(`${filename}: the module exported nothing usable.`);
  return { value: toJson(value), warnings };
}

// First existing name of a set of candidates in a file map.
export function findFirst(files: Map<string, unknown>, names: string[]): string | undefined {
  return names.find((n) => files.has(n));
}

export const CONFIG_NAMES = ["docusaurus.config.ts", "docusaurus.config.mts", "docusaurus.config.js", "docusaurus.config.mjs", "docusaurus.config.cjs"];
export const SIDEBARS_NAMES = ["sidebars.ts", "sidebars.js", "sidebars.mjs", "sidebars.cjs", "sidebars.json"];

// Evaluates the config and sidebars of a Docusaurus file set. Failures
// become warnings (the importer then falls back to parseDocusaurusConfig).
export async function evaluateDocusaurus(files: Map<string, string | Uint8Array>): Promise<{ evaluated: { config?: unknown; sidebars?: unknown }; warnings: string[] }> {
  const warnings: string[] = [];
  const evaluated: { config?: unknown; sidebars?: unknown } = {};
  const cfgName = findFirst(files, CONFIG_NAMES);
  if (cfgName) {
    try {
      const r = await evaluateConfigModule(String(files.get(cfgName)), cfgName);
      evaluated.config = r.value;
      warnings.push(...r.warnings);
    } catch (err) {
      warnings.push(`${(err as Error).message} — falling back to a static parse.`);
    }
  }
  const sbName = findFirst(files, SIDEBARS_NAMES);
  if (sbName) {
    try {
      if (sbName.endsWith(".json")) evaluated.sidebars = JSON.parse(String(files.get(sbName)));
      else {
        const r = await evaluateConfigModule(String(files.get(sbName)), sbName);
        evaluated.sidebars = r.value;
        warnings.push(...r.warnings);
      }
    } catch (err) {
      warnings.push(`${(err as Error).message} — falling back to a static parse.`);
    }
  }
  return { evaluated, warnings };
}
