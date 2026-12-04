import { describe, expect, it } from "vitest";
import { buildRuntimeConfig, contentConnector, hostingConfigOf, SetupError, validateInput, type InstallInput } from "./installers";

const base: InstallInput = {
  content: { locationId: "github", settings: { owner: "acme", repo: "docs", branch: "main", root: "/website/", token: "ghp_secret" } },
  hosting: { optionId: "github-pages", settings: { owner: "acme", repo: "docs", branch: "gh-pages", siteUrl: "https://acme.github.io/docs", token: "ghp_host" }, deployAdmin: true, folder: "admin" },
  project: { title: "Acme Docs", template: "starter", locale: "en" },
};

describe("setup installers", () => {
  it("builds a docs-fs runtime config without secrets", () => {
    const { config, secrets } = buildRuntimeConfig(base);
    expect(config).toMatchObject({ backend: "docs-fs", connector: "git-pages", root: "website", name: "Acme Docs", settings: { provider: "github", owner: "acme", repo: "docs", branch: "main" } });
    expect(JSON.stringify(config)).not.toContain("ghp_");
    expect(secrets).toEqual({ token: "ghp_secret" });
    expect(hostingConfigOf(base.hosting)).toEqual({
      publicPart: { connectorId: "git-pages", settings: { host: "github-pages", provider: "github", branch: "gh-pages", owner: "acme", repo: "docs", siteUrl: "https://acme.github.io/docs" } },
      secrets: { token: "ghp_host" },
    });
  });

  it("maps This browser to the local backend", () => {
    const { config } = buildRuntimeConfig({ ...base, content: { locationId: "browser", settings: {} }, hosting: { optionId: "none", settings: {}, deployAdmin: false, folder: "" } });
    expect(config).toEqual({ backend: "local", name: "Acme Docs" });
    expect(contentConnector({ locationId: "browser", settings: {} })).toBeNull();
  });

  it("reports missing fields", () => {
    expect(() => validateInput({ ...base, content: { locationId: "gitlab", settings: { branch: "main" } } })).toThrow(SetupError);
  });
});
