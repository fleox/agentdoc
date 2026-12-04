// Lockstep guard for the extension runtime (mirror of AgentCRM's):
//   1. (vitest) the value exports of `runtimeApi` (src/extensions/runtime.ts),
//      of the stub public/runtime/agentdoc-runtime.js and of the public
//      typings types/agentdoc-runtime.d.ts are identical; the generated
//      third-party stubs export every name of the installed packages.
//   2. (tsc) every real core export is assignable to its curated
//      declaration and the key contract types are mutually assignable —
//      changing a real signature breaks `npm run typecheck` until the .d.ts
//      follows.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { RUNTIME_GLOBAL, RUNTIME_MODULES } from "./api";
import { ADMIN_RUNTIME_KEYS, coreRuntimeApi, extendRuntime, installRuntime, runtimeApi, type AdminRuntimeKey, type CoreRuntimeApi } from "./runtime";
import type * as Curated from "../../types/agentdoc-runtime";
import type { SiteAppearance as RealAppearance } from "../appearance/types";
import type { ComponentDefinition as RealComponents, ExtensionManifest as RealManifest, ModuleDefinition as RealModule, ThemeDefinition as RealTheme } from "./types";
import type { BaseProps, DocTemplateProps, PageHead, SiteChrome, ThemeTemplates } from "../themes/types";
import type { MdxComponentDef, MdxRenderApi } from "../publish/components/registry";
import type { MdxNode } from "../publish/markdown/types";
import type { ExtraFilesHookInfo, MarkdownHookInfo, PageHookInfo } from "../core/pluginRegistry";

const root = resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

function stubExports(src: string): Set<string> {
  const names = new Set([...src.matchAll(/^export const (\w+)\s*=/gm)].map((m) => m[1]));
  for (const m of src.matchAll(/^export const \{([^}]*)\}\s*=/gm)) for (const n of m[1].split(",")) if (n.trim()) names.add(n.trim());
  return names;
}

function curatedExports(src: string): Set<string> {
  return new Set([...src.matchAll(/^export (?:declare )?(?:const|let|var|function|class|enum) (\w+)/gm)].map((m) => m[1]));
}

const diff = (a: Set<string>, b: Set<string>) => [...a].filter((x) => !b.has(x)).sort();

describe("@agent-doc/runtime value exports", () => {
  const runtime = new Set(Object.keys(runtimeApi));
  const stub = stubExports(read("public/runtime/agentdoc-runtime.js"));
  const curated = curatedExports(read("types/agentdoc-runtime.d.ts"));

  it("has the core and admin exports", () => {
    expect(runtime.size).toBe(Object.keys(coreRuntimeApi).length + ADMIN_RUNTIME_KEYS.length);
    expect(runtime.size).toBeGreaterThan(60);
  });

  it("stub = runtimeApi", () => {
    expect({ missingFromStub: diff(runtime, stub), notInRuntime: diff(stub, runtime) }).toEqual({ missingFromStub: [], notInRuntime: [] });
  });

  it("d.ts = runtimeApi", () => {
    expect({ missingFromDts: diff(runtime, curated), notInRuntime: diff(curated, runtime) }).toEqual({ missingFromDts: [], notInRuntime: [] });
  });

  it("installs the global with every stubbed module", () => {
    const g = installRuntime();
    expect((globalThis as Record<string, unknown>)[RUNTIME_GLOBAL]).toBe(g);
    for (const spec of Object.keys(RUNTIME_MODULES)) {
      if (spec === "@agent-doc/runtime") continue;
      expect(g.modules[spec as keyof typeof g.modules], spec).toBeTruthy();
    }
  });

  it("extendRuntime only accepts admin keys", () => {
    expect(() => extendRuntime({ nope: 1 } as never)).toThrow(/not an admin runtime key/);
    extendRuntime({ cn: (...c: unknown[]) => c.filter(Boolean).join(" ") });
    expect(typeof runtimeApi.cn).toBe("function");
    extendRuntime({ cn: undefined });
  });

  it.each(Object.entries(RUNTIME_MODULES).filter(([s]) => s !== "@agent-doc/runtime"))("stub of %s exports every name of the package", async (spec, file) => {
    const mod = (await import(spec)) as Record<string, unknown>;
    const names = new Set(Object.keys(mod).filter((k) => k !== "default" && /^[A-Za-z_$][\w$]*$/.test(k)));
    const stubNames = stubExports(read(`public/runtime/${file}`));
    expect(diff(names, stubNames), `run: node scripts/gen-runtime-stubs.mjs`).toEqual([]);
  });
});

// ─── Compile-time checks (never executed) ──────────────────────────────

// Every real core value must fit its curated declaration.
export function _curatedFromReal(r: CoreRuntimeApi): Omit<typeof Curated, AdminRuntimeKey> {
  return { ...r };
}

type Mutual<R, C> = [R] extends [C] ? ([C] extends [R] ? true : { error: "curated → real fails"; curated: C }) : { error: "real → curated fails"; real: R };
type Expect<T extends true> = T;
type SameKeys<R, C> = [Exclude<keyof R, keyof C>, Exclude<keyof C, keyof R>] extends [never, never] ? true : { error: "key sets differ"; missingFromDts: Exclude<keyof R, keyof C>; notInReal: Exclude<keyof C, keyof R> };
type Same<R, C> = Mutual<R, C> extends true ? SameKeys<R, C> : Mutual<R, C>;

export type _MutualChecks = [
  Expect<Same<RealAppearance, Curated.SiteAppearance>>,
  Expect<Same<RealManifest, Curated.ExtensionManifest>>,
  Expect<Same<SiteChrome, Curated.SiteChrome>>,
  Expect<Same<PageHead, Curated.PageHead>>,
  Expect<Same<DocTemplateProps, Curated.DocTemplateProps>>,
  Expect<Same<MdxNode, Curated.MdxNode>>,
  Expect<Same<MdxComponentDef, Curated.MdxComponentDef>>,
  Expect<Same<Omit<PageHookInfo, "ctx">, Omit<Curated.PageHookInfo, "ctx">>>,
  Expect<Same<Omit<MarkdownHookInfo, "ctx">, Omit<Curated.MarkdownHookInfo, "ctx">>>,
  Expect<Same<Omit<ExtraFilesHookInfo, "ctx">, Omit<Curated.ExtraFilesHookInfo, "ctx">>>,
];

// Definitions written against the curated types are accepted by the loader.
export function _curatedThemeFitsReal(def: Curated.ThemeDefinition): RealTheme {
  return def as unknown as RealTheme;
}
export function _curatedComponentsFitReal(def: Curated.ComponentDefinition): RealComponents {
  return def as unknown as RealComponents;
}
export function _curatedModuleFitsReal(def: Curated.ModuleDefinition): RealModule {
  return def as unknown as RealModule;
}
// Curated render API / templates are what the publisher passes.
export function _realRenderApiFitsCurated(api: MdxRenderApi): Curated.MdxRenderApi {
  return api;
}
export function _realTemplatesFitCurated(t: ThemeTemplates, b: BaseProps): [Curated.ThemeTemplates, Curated.BaseProps] {
  return [t, b];
}
