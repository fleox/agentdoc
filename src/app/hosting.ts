// The hosting target of the built site (runtime config `hosting` = public
// settings, secrets per browser) → a PublishTarget for publishSite().

import type { PublishTarget } from "../ops/contract";
import { getHostingSecrets, getRuntimeConfig, saveLocalRuntimeConfig, setHostingSecrets, splitSecretSettings, type HostingConfig, type RuntimeConfig } from "../lib/runtimeConfig";
import { bytesToBase64 } from "../shared/git/encoding";
import { mapLimit } from "../shared/git/http";
import { instantiateStorageConnector, type StorageConfig } from "../shared/storage/registry";
import type { BatchOp, StorageConnector } from "../shared/storage/types";

export function hostingStorageConfig(config: RuntimeConfig | null = getRuntimeConfig()): StorageConfig | null {
  if (!config?.hosting) return null;
  return { connectorId: config.hosting.connectorId, settings: { ...config.hosting.settings, ...getHostingSecrets(config) } };
}

// Saves the hosting target: public part into the runtime config (this
// browser's copy — config.js must be re-uploaded for other browsers),
// secrets into this browser.
export function saveHosting(config: RuntimeConfig, hosting: { connectorId: string; settings: Record<string, unknown> } | null): RuntimeConfig {
  if (!hosting) {
    const { hosting: _drop, ...rest } = config;
    void _drop;
    saveLocalRuntimeConfig(rest as RuntimeConfig);
    return rest as RuntimeConfig;
  }
  const { publicSettings, secrets } = splitSecretSettings(hosting.settings);
  const next = { ...config, hosting: { connectorId: hosting.connectorId, settings: publicSettings } as HostingConfig };
  saveLocalRuntimeConfig(next);
  setHostingSecrets(next, secrets);
  return next;
}

function toPut(path: string, content: string | Uint8Array): BatchOp {
  return typeof content === "string" ? { type: "put", path, content, encoding: "utf-8" } : { type: "put", path, content: bytesToBase64(content), encoding: "base64" };
}

export function connectorPublishTarget(connector: StorageConnector, siteUrl?: string): PublishTarget {
  return {
    id: connector.id,
    siteUrl,
    async uploadMany(files) {
      if (connector.commitBatch) {
        await connector.commitBatch(files.map((f) => toPut(f.path, f.content)));
        return;
      }
      await mapLimit(files, 4, async (f) => {
        const op = toPut(f.path, f.content) as Extract<BatchOp, { type: "put" }>;
        await connector.put({ path: op.path, content: op.content, encoding: op.encoding });
      });
    },
    async deleteMany(paths) {
      const failed: string[] = [];
      if (connector.commitBatch) {
        try {
          await connector.commitBatch(paths.map((path) => ({ type: "delete", path })));
        } catch {
          failed.push(...paths);
        }
        return { failed };
      }
      await mapLimit(paths, 4, async (p) => {
        try {
          await connector.delete(p);
        } catch {
          failed.push(p);
        }
      });
      return { failed };
    },
  };
}

export function publishTargetFor(config: RuntimeConfig | null = getRuntimeConfig()): PublishTarget | null {
  const storage = hostingStorageConfig(config);
  if (!storage) return null;
  const connector = instantiateStorageConnector(storage.connectorId, storage.settings);
  const siteUrl = typeof storage.settings.siteUrl === "string" ? storage.settings.siteUrl : undefined;
  return connectorPublishTarget(connector, siteUrl);
}
