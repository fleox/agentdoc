// docs-fs backend: the Docusaurus project as plain files over a storage
// connector (git repo, local folder, bucket). Stub — implemented separately.

import type { RuntimeConfig } from "../../lib/runtimeConfig";
import type { BackendOptions } from "../registry";
import type { DataStore } from "../types";

export async function createDocsFsStore(_config: RuntimeConfig, _opts: BackendOptions = {}): Promise<DataStore> {
  throw new Error("docs-fs backend not implemented yet");
}
