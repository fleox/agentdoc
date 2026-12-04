// Publish targets.
//
// `connectorPublishTarget` adapts a StorageConnector (S3 bucket, local
// folder, GitHub / GitLab / Cloudflare Pages repo…) to the PublishTarget
// used by publishSite. "files" connectors get uploads / deletes right
// away (a few in parallel); "commit" / "deployment" connectors (git
// hosts) get everything staged and applied by ONE commitBatch() in
// flush() — one commit, one Pages build per publish.
//
// `memoryPublishTarget` is an in-memory target for tests, previews and
// `agentdoc build --out` style dry runs.

import { bytesToBase64 } from "../shared/git/encoding";
import type { BatchOp, StorageConnector } from "../shared/storage/types";
import type { PublishTarget } from "../ops/contract";

export interface ConnectorTargetOptions {
  /** Public URL of the published site (reported back by publishSite). */
  siteUrl?: string;
  /** Path prefix inside the connector ("site/" when the site lives in a sub-folder of the bucket / repo). */
  prefix?: string;
  /** Parallel requests for "files" connectors (default 4). */
  concurrency?: number;
}

function putOp(path: string, content: string | Uint8Array): Extract<BatchOp, { type: "put" }> {
  return typeof content === "string" ? { type: "put", path, content } : { type: "put", path, content: bytesToBase64(content), encoding: "base64" };
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(size, items.length)) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}

export function connectorPublishTarget(connector: StorageConnector, opts: ConnectorTargetOptions = {}): PublishTarget {
  const prefix = opts.prefix ? opts.prefix.replace(/^\/+|\/+$/g, "") + "/" : "";
  const full = (p: string) => prefix + p.replace(/^\/+/, "");
  const concurrency = opts.concurrency ?? 4;

  if (connector.commitBatch && connector.model !== "files") {
    const staged = new Map<string, BatchOp>();
    return {
      id: connector.id,
      siteUrl: opts.siteUrl,
      async uploadMany(files) {
        for (const f of files) staged.set(full(f.path), putOp(full(f.path), f.content));
      },
      async deleteMany(paths) {
        for (const p of paths) staged.set(full(p), { type: "delete", path: full(p) });
        return { failed: [] };
      },
      async flush() {
        if (staged.size === 0) return;
        const ops = [...staged.values()];
        staged.clear();
        await connector.commitBatch!(ops);
      },
    };
  }

  return {
    id: connector.id,
    siteUrl: opts.siteUrl,
    async uploadMany(files) {
      await pool(files, concurrency, async (f) => {
        const op = putOp(full(f.path), f.content);
        await connector.put({ path: op.path, content: op.content, encoding: op.encoding });
      });
    },
    async deleteMany(paths) {
      const failed: string[] = [];
      await pool(paths, concurrency, async (p) => {
        try {
          await connector.delete(full(p));
        } catch {
          failed.push(p);
        }
      });
      return { failed: failed.sort() };
    },
  };
}

export interface MemoryPublishTarget extends PublishTarget {
  files: Map<string, string | Uint8Array>;
  /** Number of uploadMany calls (chunking checks). */
  uploadCalls: number;
  failDelete?: (path: string) => boolean;
  failUpload?: (path: string) => boolean;
}

export function memoryPublishTarget(id = "memory"): MemoryPublishTarget {
  const target: MemoryPublishTarget = {
    id,
    files: new Map(),
    uploadCalls: 0,
    async uploadMany(files) {
      target.uploadCalls++;
      for (const f of files) {
        if (target.failUpload?.(f.path)) throw new Error(`Upload failed: ${f.path}`);
        target.files.set(f.path, f.content);
      }
    },
    async deleteMany(paths) {
      const failed: string[] = [];
      for (const p of paths) {
        if (target.failDelete?.(p)) failed.push(p);
        else target.files.delete(p);
      }
      return { failed };
    },
  };
  return target;
}
