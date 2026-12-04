import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import type { PublishTarget } from "../../src/ops/contract";
import type { BatchOp, StorageConnector } from "../../src/shared/storage/types";
import { applyOps } from "./hosting";

// PublishTargets for the CLI: a storage connector (git repo, bucket,
// folder — git hosts get ONE commit per upload batch) or a plain folder of
// this computer (`build` / `publish --out`).
// TODO(contract): switch to src/publish/target.ts (connectorPublishTarget,
// agent B) once it lands — the interface is the same.

const toBase64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

export function connectorPublishTarget(connector: StorageConnector, opts: { id?: string; siteUrl?: string } = {}): PublishTarget {
  return {
    id: opts.id ?? connector.id,
    ...(opts.siteUrl ? { siteUrl: opts.siteUrl.replace(/\/+$/, "") } : {}),
    async uploadMany(files) {
      const ops: BatchOp[] = files.map((f) =>
        typeof f.content === "string" ? { type: "put", path: f.path, content: f.content } : { type: "put", path: f.path, content: toBase64(f.content), encoding: "base64" },
      );
      if (ops.length) await applyOps(connector, ops);
    },
    async deleteMany(paths) {
      if (!paths.length) return { failed: [] };
      if (connector.commitBatch) {
        try {
          await connector.commitBatch(paths.map((path) => ({ type: "delete" as const, path })));
          return { failed: [] };
        } catch {
          return { failed: [...paths] };
        }
      }
      const failed: string[] = [];
      for (const path of paths) {
        try {
          await connector.delete(path);
        } catch {
          failed.push(path);
        }
      }
      return { failed };
    },
  };
}

// Writes the files under `dir` (created). Paths can't escape it.
export function dirPublishTarget(dir: string): PublishTarget {
  const root = resolve(dir);
  const abs = (p: string) => {
    const file = resolve(root, p.replace(/^\/+/, ""));
    if (file !== root && !file.startsWith(root + sep)) throw new Error(`Path escapes the output folder: ${p}`);
    return file;
  };
  return {
    id: "folder",
    async uploadMany(files) {
      for (const f of files) {
        const file = abs(f.path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, f.content);
      }
    },
    async deleteMany(paths) {
      const failed: string[] = [];
      for (const p of paths) {
        try {
          rmSync(abs(p), { force: true });
        } catch {
          failed.push(p);
        }
      }
      return { failed };
    },
  };
}
