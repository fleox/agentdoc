// Where things live (mirror of AgentCRM setup/services/locations.ts and
// cms-ia hostingOptions): the content locations of the docs project and
// the hosting targets of the built site, with their form fields.

export interface FieldDef {
  key: string;
  type: "text" | "password" | "select" | "checkbox";
  options?: string[];
  placeholder?: string;
  // Has a help text (setup:fields.<key>Help).
  help?: boolean;
  required?: boolean;
  show?: (s: Record<string, unknown>) => boolean;
}

// ─── Content (where the Docusaurus project lives) ────────────────────────

export type ContentLocationId = "github" | "gitlab" | "local-folder" | "browser";

export const CONTENT_FIELDS: Record<ContentLocationId, FieldDef[]> = {
  github: [
    { key: "owner", type: "text", placeholder: "my-company", required: true },
    { key: "repo", type: "text", placeholder: "docs", required: true },
    { key: "branch", type: "text", placeholder: "main", required: true },
    { key: "root", type: "text", placeholder: "(repo root)", help: true },
    { key: "token", type: "password", required: true, help: true },
    { key: "apiBaseUrl", type: "text", placeholder: "https://api.github.com" },
  ],
  gitlab: [
    { key: "project", type: "text", placeholder: "group/docs", required: true },
    { key: "branch", type: "text", placeholder: "main", required: true },
    { key: "root", type: "text", placeholder: "(repo root)", help: true },
    { key: "token", type: "password", required: true, help: true },
    { key: "apiBaseUrl", type: "text", placeholder: "https://gitlab.com/api/v4" },
  ],
  "local-folder": [],
  browser: [],
};

export const CONTENT_PRESETS: Record<ContentLocationId, Record<string, unknown>> = {
  github: { provider: "github", branch: "main" },
  gitlab: { provider: "gitlab", branch: "main" },
  "local-folder": { handleKey: "data-folder" },
  browser: {},
};

// ─── Hosting (where the built site is published) ─────────────────────────

export type HostingOptionId = "none" | "github-pages" | "gitlab-pages" | "cloudflare-pages" | "s3" | "local-folder" | "zip";

export interface HostingOption {
  id: HostingOptionId;
  connectorId: string | null;
  preset: Record<string, unknown>;
}

export const HOSTING_OPTIONS: HostingOption[] = [
  { id: "github-pages", connectorId: "git-pages", preset: { host: "github-pages", provider: "github", branch: "gh-pages" } },
  { id: "gitlab-pages", connectorId: "git-pages", preset: { host: "gitlab-pages", provider: "gitlab", branch: "main", dir: "public" } },
  { id: "cloudflare-pages", connectorId: "git-pages", preset: { host: "cloudflare-pages", provider: "github", branch: "main" } },
  { id: "s3", connectorId: "s3", preset: { region: "auto", forcePathStyle: true } },
  { id: "local-folder", connectorId: "local-folder", preset: { handleKey: "publish-target" } },
  { id: "zip", connectorId: "browser-mirror", preset: {} },
  { id: "none", connectorId: null, preset: {} },
];

export function hostingOption(id: string): HostingOption {
  return HOSTING_OPTIONS.find((o) => o.id === id) ?? HOSTING_OPTIONS[HOSTING_OPTIONS.length - 1];
}

export function hostingOptionFor(connectorId: string | null | undefined, settings: Record<string, unknown>): HostingOption {
  if (!connectorId) return hostingOption("none");
  if (connectorId === "git-pages") return hostingOption(String(settings.host ?? "github-pages"));
  return HOSTING_OPTIONS.find((o) => o.connectorId === connectorId) ?? hostingOption("none");
}

export const HOSTING_FIELDS: Record<Exclude<HostingOptionId, "none">, FieldDef[]> = {
  "github-pages": [
    { key: "owner", type: "text", placeholder: "my-company", required: true },
    { key: "repo", type: "text", placeholder: "docs", required: true },
    { key: "branch", type: "text", placeholder: "gh-pages", required: true },
    { key: "dir", type: "text", placeholder: "(root)", help: true },
    { key: "token", type: "password", help: true },
    { key: "siteUrl", type: "text", placeholder: "https://my-company.github.io/docs", required: true, help: true },
  ],
  "gitlab-pages": [
    { key: "project", type: "text", placeholder: "group/docs", required: true },
    { key: "branch", type: "text", placeholder: "main", required: true },
    { key: "token", type: "password", help: true },
    { key: "siteUrl", type: "text", placeholder: "https://group.gitlab.io/docs", required: true, help: true },
  ],
  "cloudflare-pages": [
    { key: "provider", type: "select", options: ["github", "gitlab"] },
    { key: "owner", type: "text", placeholder: "my-company", show: (s) => s.provider !== "gitlab", required: true },
    { key: "repo", type: "text", placeholder: "docs-site", show: (s) => s.provider !== "gitlab", required: true },
    { key: "project", type: "text", placeholder: "group/docs-site", show: (s) => s.provider === "gitlab", required: true },
    { key: "branch", type: "text", placeholder: "main", required: true },
    { key: "dir", type: "text", placeholder: "(root)", help: true },
    { key: "token", type: "password", help: true },
    { key: "siteUrl", type: "text", placeholder: "https://docs.pages.dev", required: true, help: true },
  ],
  s3: [
    { key: "endpoint", type: "text", placeholder: "https://<ACCOUNT_ID>.r2.cloudflarestorage.com", help: true },
    { key: "region", type: "text", placeholder: "auto", required: true },
    { key: "bucket", type: "text", required: true },
    { key: "prefix", type: "text", placeholder: "(bucket root)" },
    { key: "accessKeyId", type: "text", required: true },
    { key: "secretAccessKey", type: "password", required: true },
    { key: "siteUrl", type: "text", placeholder: "https://docs.example.com", required: true, help: true },
    { key: "forcePathStyle", type: "checkbox" },
    { key: "publicRead", type: "checkbox", help: true },
  ],
  "local-folder": [{ key: "siteUrl", type: "text", placeholder: "http://localhost:8080", help: true }],
  zip: [{ key: "siteUrl", type: "text", placeholder: "https://docs.example.com", help: true }],
};

export function missingRequired(fields: FieldDef[], settings: Record<string, unknown>): string[] {
  return fields
    .filter((f) => f.required && (!f.show || f.show(settings)))
    .filter((f) => typeof settings[f.key] !== "string" || !(settings[f.key] as string).trim())
    .map((f) => f.key);
}

export function describeHosting(connectorId: string, s: Record<string, unknown>): string {
  if (connectorId === "s3") return [s.endpoint ? String(s.endpoint).replace(/^https?:\/\//, "") : `s3.${s.region}`, s.bucket].filter(Boolean).join(" · ");
  if (connectorId === "git-pages") return s.provider === "gitlab" ? `gitlab · ${s.project}@${s.branch}` : `github · ${s.owner}/${s.repo}@${s.branch}`;
  if (connectorId === "local-folder") return "local folder";
  if (connectorId === "browser-mirror") return "ZIP";
  return connectorId;
}
