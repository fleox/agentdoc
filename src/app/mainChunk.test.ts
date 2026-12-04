// Keeps the admin's main chunk lean: walks the STATIC import graph from
// src/main.tsx (type-only imports and dynamic import() excluded, like the
// bundler's entry chunk) and checks the heavy parts stay lazy — the AI tool
// catalog, the renderer + themes, the extension runtime and JSZip.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const STATIC_IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^"'`;]*?\s+from\s+)?["']([^"']+)["']/gm;

function resolveLocal(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (/\.(ts|tsx)$/.test(candidate) && existsSync(candidate)) return candidate;
  }
  return null;
}

function staticGraph(entry: string): { files: Map<string, string | null>; packages: Map<string, string> } {
  const files = new Map<string, string | null>([[entry, null]]);
  const packages = new Map<string, string>();
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift()!;
    const source = readFileSync(file, "utf8");
    for (const m of source.matchAll(STATIC_IMPORT)) {
      const spec = m[1];
      if (spec.startsWith(".")) {
        const target = resolveLocal(file, spec);
        if (target && !files.has(target)) {
          files.set(target, file);
          queue.push(target);
        }
      } else if (!packages.has(spec)) packages.set(spec, file);
    }
  }
  return { files, packages };
}

function chain(files: Map<string, string | null>, file: string): string {
  const out: string[] = [];
  for (let f: string | null | undefined = file; f; f = files.get(f)) out.unshift(relative(ROOT, f));
  return out.join(" → ");
}

describe("admin main chunk", () => {
  const { files, packages } = staticGraph(join(ROOT, "src/main.tsx"));

  it("sees the whole shell (sanity)", () => {
    expect(files.has(join(ROOT, "src/app/App.tsx"))).toBe(true);
    expect(files.has(join(ROOT, "src/features/customize/ExtensionHost.tsx"))).toBe(true);
  });

  it.each([
    "src/ai/tools.ts",
    "src/ops/publish.ts",
    "src/ops/index.ts",
    "src/publish/build.ts",
    "src/publish/render.tsx",
    "src/themes/index.ts",
    "src/extensions/runtime.ts",
    "src/extensions/registry.ts",
    "src/extensions/package.ts",
  ])("does not statically import %s", (path) => {
    const file = join(ROOT, path);
    expect(files.has(file) ? chain(files, file) : null).toBeNull();
  });

  it("does not statically import jszip", () => {
    expect(packages.has("jszip") ? chain(files, packages.get("jszip")!) : null).toBeNull();
  });
});
