// Test helpers for the extension system (not imported by production code).

import type { ExtensionKind, ExtensionPackage } from "./types";

// A minimal valid package (module by default).
export function fakePackage(id: string, opts: { kind?: ExtensionKind; version?: string; code?: string; apiVersion?: string; style?: string; client?: string } = {}): ExtensionPackage {
  return {
    manifest: {
      id,
      kind: opts.kind ?? "module",
      name: id
        .split("-")
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" "),
      version: opts.version ?? "1.0.0",
      apiVersion: opts.apiVersion ?? "1.0.0",
      description: `The ${id} extension.`,
      entry: "bundle.js",
      ...(opts.style !== undefined ? { style: "style.css" as const } : {}),
      ...(opts.client !== undefined ? { client: "client.js" as const } : {}),
    },
    files: {
      "bundle.js": opts.code ?? `export default { id: ${JSON.stringify(id)}, apiVersion: "1.0.0" };\n`,
      ...(opts.style !== undefined ? { "style.css": opts.style } : {}),
      ...(opts.client !== undefined ? { "client.js": opts.client } : {}),
    },
  };
}
