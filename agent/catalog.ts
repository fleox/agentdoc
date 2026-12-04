// What `agentdoc options` tells an agent: where a docs project can live,
// where the built site (and the admin, under /admin/) can be published, the
// starting templates, and every field of an install plan. Ask the user
// where the CONTENT lives first (it is the source of truth), then where the
// site is published.

export interface FieldSpec {
  key: string;
  required: boolean;
  description: string;
  example?: string;
  default?: string | boolean;
}

export interface LocationSpec {
  id: "github" | "gitlab" | "s3" | "local-folder";
  connectorId: string;
  summary: string;
  goodFor: string;
  fields: FieldSpec[];
  credentialTypes: string[];
  notes: string[];
}

export interface HostingSpec {
  id: "github-pages" | "gitlab-pages" | "cloudflare-pages" | "s3" | "local-folder";
  connectorId: string;
  summary: string;
  cli: boolean;
  fields: FieldSpec[];
  credentialTypes: string[];
  notes: string[];
}

export interface TemplateSpec {
  id: "starter" | "empty" | "import";
  summary: string;
}

export const LOCATIONS: LocationSpec[] = [
  {
    id: "github",
    connectorId: "git-pages",
    summary: "A GitHub repository holding the Docusaurus-layout project (docs/, sidebars.json, agentdoc.config.json…). Every save is one commit.",
    goodFor: "Default for teams: reviewable history, pull requests, a GitHub Action can lint and publish on push. Public or private.",
    fields: [
      { key: "owner", required: true, description: "User or organisation.", example: "acme" },
      { key: "repo", required: true, description: "Repository.", example: "acme-docs" },
      { key: "branch", required: false, description: "Branch.", default: "main" },
      { key: "apiBaseUrl", required: false, description: "GitHub Enterprise API URL." },
    ],
    credentialTypes: ["github"],
    notes: ["An existing Docusaurus repository works as is: point the location at it and use template \"import\" (or none) — the files stay Docusaurus-compatible."],
  },
  {
    id: "gitlab",
    connectorId: "git-pages",
    summary: "A GitLab project holding the docs project.",
    goodFor: "Teams on GitLab (self-hosted too).",
    fields: [
      { key: "project", required: true, description: "Project path.", example: "acme/docs" },
      { key: "branch", required: false, description: "Branch.", default: "main" },
      { key: "apiBaseUrl", required: false, description: "Self-hosted GitLab API URL." },
    ],
    credentialTypes: ["gitlab"],
    notes: [],
  },
  {
    id: "s3",
    connectorId: "s3",
    summary: "An S3-compatible bucket (AWS S3, Cloudflare R2, OVHcloud, Scaleway, MinIO) holding the project files. Use a PRIVATE bucket (or prefix) for the sources.",
    goodFor: "No git account; the admin edits the files directly in the bucket.",
    fields: [
      { key: "endpoint", required: false, description: "S3 API endpoint (omit for AWS).", example: "https://s3.gra.io.cloud.ovh.net" },
      { key: "region", required: true, description: "Region.", example: "eu-west-3" },
      { key: "bucket", required: true, description: "Bucket name.", example: "acme-docs-src" },
      { key: "prefix", required: false, description: "Key prefix inside the bucket.", default: "" },
    ],
    credentialTypes: ["s3"],
    notes: ["The browser admin needs a CORS rule on the bucket for its origin: `agentdoc doctor` prints it."],
  },
  {
    id: "local-folder",
    connectorId: "local-folder",
    summary: "A folder on this computer (absolute path). The browser admin opens the same folder with its folder picker (Chrome / Edge).",
    goodFor: "Trying AgentDoc, or a project kept in a local git clone you commit yourself. Zero credentials. (`agentdoc init <dir>` is the shortcut without a plan.)",
    fields: [{ key: "path", required: true, description: "Absolute folder path (created if missing).", example: "/Users/me/acme-docs" }],
    credentialTypes: [],
    notes: ["Back the folder up or commit it: it is the only copy."],
  },
];

export const HOSTINGS: HostingSpec[] = [
  {
    id: "github-pages",
    connectorId: "git-pages",
    summary: "GitHub Pages: the built site is committed to a branch / folder served by Pages (free for public repos).",
    cli: true,
    fields: [
      { key: "owner", required: true, description: "User or organisation." },
      { key: "repo", required: true, description: "Repository served by Pages." },
      { key: "branch", required: false, description: 'Branch served by Pages. When the project lives in the SAME repo, use another branch ("gh-pages").', default: "main" },
      { key: "dir", required: false, description: 'Folder served ("" or "docs").', default: "" },
      { key: "siteUrl", required: false, description: "Public URL.", default: "https://<owner>.github.io/<repo>" },
    ],
    credentialTypes: ["github"],
    notes: ["Enable Pages on that branch / folder (Settings → Pages → Deploy from a branch).", "Set the site config url / baseUrl to match (e.g. baseUrl \"/<repo>/\" for project pages)."],
  },
  {
    id: "gitlab-pages",
    connectorId: "git-pages",
    summary: "GitLab Pages (a .gitlab-ci.yml publishing the folder is added when missing).",
    cli: true,
    fields: [
      { key: "project", required: true, description: "Project path." },
      { key: "branch", required: false, description: "Branch.", default: "main" },
      { key: "dir", required: false, description: "Folder published.", default: "public" },
      { key: "siteUrl", required: true, description: "Pages URL." },
    ],
    credentialTypes: ["gitlab"],
    notes: [],
  },
  {
    id: "cloudflare-pages",
    connectorId: "git-pages",
    summary: "Cloudflare Pages connected to a GitHub / GitLab repo (works with private repos on the free plan): the built site is committed, Cloudflare serves it.",
    cli: true,
    fields: [
      { key: "provider", required: false, description: "github | gitlab", default: "github" },
      { key: "owner", required: false, description: "GitHub owner." },
      { key: "repo", required: false, description: "GitHub repo." },
      { key: "project", required: false, description: "GitLab project." },
      { key: "branch", required: false, description: "Branch.", default: "main" },
      { key: "dir", required: false, description: "Folder of the built site.", default: "" },
      { key: "siteUrl", required: true, description: "The *.pages.dev or custom domain URL." },
    ],
    credentialTypes: ["github", "gitlab"],
    notes: ["Create the Pages project in the Cloudflare dashboard (no build command, output directory = the folder above)."],
  },
  {
    id: "s3",
    connectorId: "s3",
    summary: "An S3-compatible bucket with static website hosting (or a CDN in front).",
    cli: true,
    fields: [
      { key: "endpoint", required: false, description: "S3 API endpoint (omit for AWS)." },
      { key: "region", required: true, description: "Region." },
      { key: "bucket", required: true, description: "Bucket serving the site." },
      { key: "prefix", required: false, description: "Key prefix.", default: "" },
      { key: "siteUrl", required: true, description: "Public HTTPS URL of the bucket / CDN root.", example: "https://docs.acme.com" },
      { key: "publicRead", required: false, description: "Send x-amz-acl: public-read (OVH / Scaleway buckets without a bucket policy)." },
    ],
    credentialTypes: ["s3"],
    notes: ["Use HTTPS: the admin (served under /admin/) signs storage requests with WebCrypto, which browsers only allow on secure pages."],
  },
  {
    id: "local-folder",
    connectorId: "local-folder",
    summary: "A folder on this computer (serve it with `agentdoc serve --dir <folder>/admin` or any static server; copy it anywhere).",
    cli: true,
    fields: [
      { key: "path", required: true, description: "Absolute folder path." },
      { key: "siteUrl", required: false, description: "URL the folder is served at, if any.", example: "http://localhost:4173" },
    ],
    credentialTypes: [],
    notes: [],
  },
];

export const TEMPLATES: TemplateSpec[] = [
  { id: "starter", summary: "A small working site: intro, a getting-started tutorial, a how-to guide, a reference page, sidebars and a navbar (default)." },
  { id: "empty", summary: "Only agentdoc.config.json, an intro page and an autogenerated sidebar." },
  { id: "import", summary: "Import an existing Docusaurus site from a folder of this computer (project.importFrom)." },
];

export function findLocation(id: string): LocationSpec | undefined {
  return LOCATIONS.find((l) => l.id === id);
}

export function findHosting(id: string): HostingSpec | undefined {
  return HOSTINGS.find((h) => h.id === id);
}
