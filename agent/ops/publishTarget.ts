import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import type { PublishTarget } from "../../src/ops/contract";
import { connectorPublishTarget as sharedConnectorTarget } from "../../src/publish/target";
import type { StorageConnector } from "../../src/shared/storage/types";

// PublishTargets for the CLI: a storage connector (git repo, bucket,
// folder — git hosts get ONE commit per publish: uploads and deletes are
// staged and applied by flush()) or a plain folder of this computer
// (`build` / `publish --out`).

export function connectorPublishTarget(connector: StorageConnector, opts: { id?: string; siteUrl?: string } = {}): PublishTarget {
  const target = sharedConnectorTarget(connector, opts.siteUrl ? { siteUrl: opts.siteUrl.replace(/\/+$/, "") } : {});
  return { ...target, id: opts.id ?? connector.id, ...(opts.siteUrl ? { siteUrl: opts.siteUrl.replace(/\/+$/, "") } : {}) };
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
