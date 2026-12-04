// The hosting target of the built site (runtime config `hosting` = public
// settings, secrets per browser) → a PublishTarget for publishSite().

import type { PublishTarget } from "../ops/contract";
import { getHostingSecrets, getRuntimeConfig, saveLocalRuntimeConfig, setHostingSecrets, splitSecretSettings, type HostingConfig, type RuntimeConfig } from "../lib/runtimeConfig";
import { connectorPublishTarget as sharedConnectorTarget } from "../publish/target";
import { instantiateStorageConnector, type StorageConfig } from "../shared/storage/registry";
import type { StorageConnector } from "../shared/storage/types";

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

// Git hosts: uploads and deletes are staged and applied by flush() — ONE
// commit (one Pages build) per publish. Buckets / folders: direct writes.
export function connectorPublishTarget(connector: StorageConnector, siteUrl?: string): PublishTarget {
  return sharedConnectorTarget(connector, siteUrl ? { siteUrl } : {});
}

export function publishTargetFor(config: RuntimeConfig | null = getRuntimeConfig()): PublishTarget | null {
  const storage = hostingStorageConfig(config);
  if (!storage) return null;
  const connector = instantiateStorageConnector(storage.connectorId, storage.settings);
  const siteUrl = typeof storage.settings.siteUrl === "string" ? storage.settings.siteUrl : undefined;
  return connectorPublishTarget(connector, siteUrl);
}
