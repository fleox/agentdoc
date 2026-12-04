# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub Security Advisories ("Report a vulnerability" on the repository's Security tab), or by opening an issue asking for a private contact if advisories are unavailable. Don't include exploit details in public issues. We aim to acknowledge within 72 hours.

## Security model

AgentDoc has no server: the admin runs in the user's browser and the CLI on the user's computer. The trust boundaries are:

- **Storage you own** (git repository, bucket, folder) holds the Docusaurus project as plain files (`docs-fs` backend) — documentation is usually public. For private docs, the optional journal backend encrypts every file client-side: passphrase → PBKDF2-SHA256 (600 000 iterations, per-dataset salt) → AES-256-GCM, payloads gzipped first. `keyinfo.json` (public) holds the salt, iteration count and an encrypted check value only.
- **Secrets** (storage keys, git tokens, passphrases, the Claude API key) stay in the browser's localStorage (scoped per dataset) or in `~/.agentdoc/credentials.json` (mode 0600, re-tightened on read). They never go into `config.js`, the data, plans or logs; the CLI never prints them.
- **The hosted admin** is public static code plus a `config.js` with public settings only. `buildConfigJsSource()` strips secret-looking keys before writing it.
- **Roles** (admin / editor / viewer) are enforced by the engine in every front door. Anyone holding the storage keys (and the passphrase of an encrypted journal) has full access: per-user enforcement against a malicious client is the job of the storage itself (repository permissions, bucket policies).

## What users should do

- Keep write access to the docs repository / bucket limited to the people who edit the docs; publish the built site to its own hosting target.
- Scope keys to the docs repositories / buckets only; rotate them if a device is lost.
- Save the passphrase in a password manager (`agentdoc credentials copy` / `verify`).
- Serve the admin over HTTPS.
- Git keeps history: removing a page does not erase it from the repository; rewriting git history is the only way to erase content there.

## Supported versions

Security fixes go to the latest release; check with `npx -y @fleox-agent-doc/agentdoc@latest status` and redeploy the admin.
