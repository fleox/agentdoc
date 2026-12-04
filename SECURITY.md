# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub Security Advisories ("Report a vulnerability" on the repository's Security tab), or by opening an issue asking for a private contact if advisories are unavailable. Don't include exploit details in public issues. We aim to acknowledge within 72 hours.

## Security model

AgentDoc has no server: the admin runs in the user's browser and the CLI on the user's computer. The trust boundaries are:

- **Storage you own** (git repository, bucket, folder) holds the Docusaurus project as plain files (`docs-fs` backend) — documentation is usually public. For private docs, the optional journal backend encrypts every file client-side: passphrase → PBKDF2-SHA256 (600 000 iterations, per-dataset salt) → AES-256-GCM, payloads gzipped first. `keyinfo.json` (public) holds the salt, iteration count and an encrypted check value only.
- **Secrets** (storage keys, git tokens, passphrases, the Claude API key) stay in the browser's localStorage (scoped per dataset) or in `~/.agentdoc/credentials.json` (mode 0600, re-tightened on read). They never go into `config.js`, the data, plans or logs; the CLI never prints them.
- **The hosted admin** is public static code plus a `config.js` with public settings only. `buildConfigJsSource()` strips secret-looking keys before writing it.
- **Roles** (admin / editor / viewer) are enforced by the engine in every front door. Anyone holding the storage keys (and the passphrase of an encrypted journal) has full access: per-user enforcement against a malicious client is the job of the storage itself (repository permissions, bucket policies).

- **Content is never executed.** Markdown / MDX is rendered by a safe component registry; raw HTML goes through a sanitizer (no `<script>`, event handlers, `<iframe>` / `<object>` / `<form>`, `javascript:` / `vbscript:` / `data:text/html` URLs, `style` with `url()`), and every config / front matter URL (logo, favicon, edit links, social image) is checked the same way. `src/publish/security.test.ts` builds a site from hostile content and asserts nothing executable comes out. Mermaid diagrams render in the reader's browser with `securityLevel: "strict"`. Mermaid is loaded from jsDelivr only on pages that have a diagram, pinned to an exact version and checked with Subresource Integrity (`<script integrity="sha384-…" crossorigin="anonymous">`, `MERMAID_URL` / `MERMAID_INTEGRITY` in `src/themes/default/client.ts`): a modified file is refused by the browser and the diagram stays as text. The self-contained `mermaid.min.js` build is used because the ESM build loads its chunks with `import()`, which SRI cannot cover. Readers' browsers still contact jsDelivr on those pages.
- **`agentdoc import docusaurus` executes the site's `docusaurus.config.*` and `sidebars.*`** in Node (TypeScript stripped, imports replaced by inert stubs) to read their real values, as `docusaurus build` would. This is not a sandbox: only import repositories you trust. `--no-eval` (or `"evalConfig": false` in an install plan) reads them with a static parser and runs no code from the repository — the safe path for untrusted repositories.

## What users should do

- Keep write access to the docs repository / bucket limited to the people who edit the docs; publish the built site to its own hosting target.
- Scope keys to the docs repositories / buckets only; rotate them if a device is lost.
- Save the passphrase in a password manager (`agentdoc credentials copy` / `verify`).
- Serve the admin over HTTPS.
- Import Docusaurus repositories you did not write with `--no-eval`.
- Git keeps history: removing a page does not erase it from the repository; rewriting git history is the only way to erase content there.

## Supported versions

Security fixes go to the latest release; check with `npx -y @fleox-agent-doc/agentdoc@latest status` and redeploy the admin.
