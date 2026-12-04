// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import {
  buildConfigJsSource,
  datasetId,
  forgetSecrets,
  getConnectorSecrets,
  getGitToken,
  getHostingSecrets,
  getPassphrase,
  getRuntimeConfig,
  LOCAL_RUNTIME_CONFIG_KEY,
  parseRuntimeConfig,
  resetRuntimeConfigCache,
  saveLocalRuntimeConfig,
  setConnectorSecrets,
  setGitToken,
  setHostingSecrets,
  setPassphrase,
  setRuntimeConfigOverride,
  splitSecretSettings,
  type RuntimeConfig,
} from "./runtimeConfig";

const journal: RuntimeConfig = {
  backend: "journal",
  journal: { connectorId: "s3", settings: { bucket: "docs", region: "eu-west-3" }, root: "agentdoc", encrypted: true },
};

const docsFs: RuntimeConfig = {
  backend: "docs-fs",
  connector: "git-pages",
  settings: { provider: "github", owner: "acme", repo: "docs", branch: "main" },
  root: "website",
  hosting: { connectorId: "s3", settings: { bucket: "docs-site", region: "auto" } },
};

afterEach(() => {
  window.__AGENTDOC_CONFIG__ = undefined;
  localStorage.clear();
  resetRuntimeConfigCache();
  setRuntimeConfigOverride(undefined);
});

describe("runtimeConfig", () => {
  it("prefers config.js over localStorage; the override wins over both", () => {
    saveLocalRuntimeConfig({ backend: "local" });
    expect(getRuntimeConfig()?.backend).toBe("local");
    window.__AGENTDOC_CONFIG__ = docsFs;
    resetRuntimeConfigCache();
    expect(getRuntimeConfig()?.backend).toBe("docs-fs");
    setRuntimeConfigOverride(journal);
    expect(getRuntimeConfig()?.backend).toBe("journal");
  });

  it("rejects incomplete or unknown configs", () => {
    expect(parseRuntimeConfig({ backend: "journal", journal: { settings: {} } })).toBeNull();
    expect(parseRuntimeConfig({ backend: "docs-fs", settings: {} })).toBeNull();
    expect(parseRuntimeConfig({ backend: "git-json", git: { provider: "github", owner: "a", repo: "b" } })).toBeNull();
    expect(parseRuntimeConfig({ backend: "firebase", firebase: { apiKey: "k", projectId: "p" } })).toBeNull();
    expect(parseRuntimeConfig({ backend: "nope" })).toBeNull();
    expect(parseRuntimeConfig(null)).toBeNull();
  });

  it("normalises roots, defaults encryption on, keeps a valid hosting only", () => {
    const c = parseRuntimeConfig({ backend: "journal", journal: { connectorId: "s3", settings: {}, root: "/docs/" }, hosting: { settings: {} } });
    expect(c).toEqual({ backend: "journal", journal: { connectorId: "s3", settings: {}, root: "docs", encrypted: true } });
    expect(parseRuntimeConfig({ backend: "docs-fs", connector: "local-folder", root: "/" })).toEqual({ backend: "docs-fs", connector: "local-folder", settings: {} });
    expect(parseRuntimeConfig({ ...docsFs, root: "/website/", name: "Acme docs" })).toEqual({ ...docsFs, name: "Acme docs" });
  });

  it("never serialises secrets into config.js or localStorage (data and hosting)", () => {
    const leaky = {
      ...docsFs,
      settings: { ...docsFs.settings, token: "GHP_SECRET" },
      hosting: { connectorId: "s3", settings: { bucket: "b", accessKeyId: "AKID", secretAccessKey: "SKEY" } },
    } as RuntimeConfig;
    const src = buildConfigJsSource(leaky);
    expect(src).toContain("window.__AGENTDOC_CONFIG__ =");
    for (const secret of ["GHP_SECRET", "AKID", "SKEY"]) expect(src).not.toContain(secret);
    expect(src).toContain('"bucket": "b"');
    saveLocalRuntimeConfig(leaky);
    expect(localStorage.getItem(LOCAL_RUNTIME_CONFIG_KEY)).not.toContain("SKEY");
    expect(localStorage.getItem(LOCAL_RUNTIME_CONFIG_KEY)).not.toContain("GHP_SECRET");
    expect(splitSecretSettings({ bucket: "b", token: "t" })).toEqual({ publicSettings: { bucket: "b" }, secrets: { token: "t" } });
  });

  it("scopes secrets per dataset and forgets them", () => {
    setConnectorSecrets(journal, { secretAccessKey: "SK" });
    setPassphrase(journal, "pw");
    expect(getConnectorSecrets(journal)).toEqual({ secretAccessKey: "SK" });
    expect(getPassphrase(journal)).toBe("pw");
    const other = { ...journal, journal: { ...journal.journal, root: "other" } } as RuntimeConfig;
    expect(getPassphrase(other)).toBeNull();
    expect(datasetId(docsFs)).not.toBe(datasetId({ ...docsFs, root: "other" } as RuntimeConfig));

    setHostingSecrets(docsFs, { accessKeyId: "a", secretAccessKey: "s" });
    setGitToken(docsFs.backend === "docs-fs" ? docsFs.settings : {}, " ghp_x ");
    expect(getHostingSecrets(docsFs)).toEqual({ accessKeyId: "a", secretAccessKey: "s" });
    expect(getGitToken({ provider: "github", owner: "acme", repo: "docs" })).toBe("ghp_x");
    expect([...Object.keys(localStorage)].every((k) => k.startsWith("agentdoc.secrets:"))).toBe(true);
    forgetSecrets(docsFs);
    expect(getHostingSecrets(docsFs)).toEqual({});
    expect(getGitToken({ provider: "github", owner: "acme", repo: "docs" })).toBeNull();
  });
});
