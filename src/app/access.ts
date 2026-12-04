// Does this browser still miss what it needs to open the docs project
// (git token, folder grant, storage keys)? Then the login screen slot is
// shown instead of failing on the first request. The journal backend
// already maps this to identity() === null; docs-fs is checked here.
import { missingJournalAccess } from "../data/journal/access";
import { getConnectorSecrets, getGitToken, type RuntimeConfig } from "../lib/runtimeConfig";

export async function missingDataAccess(config: RuntimeConfig): Promise<string[]> {
  if (config.backend !== "docs-fs") return [];
  const settings: Record<string, unknown> = { ...config.settings, ...getConnectorSecrets(config) };
  if (config.connector === "git-pages" && !settings.token) settings.token = getGitToken(config.settings) ?? "";
  return missingJournalAccess(config.connector, settings).catch(() => []);
}
