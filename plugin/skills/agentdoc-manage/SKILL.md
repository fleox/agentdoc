---
name: agentdoc-manage
description: Check, repair and update existing AgentDoc documentation sites - list the sites this computer manages, register one set up elsewhere, run the health check (credentials, project access, lint, published site, hosted admin, config.js without secrets), detect newer AgentDoc releases and redeploy the browser admin, set up publishing from CI (GitHub Action) and connect agents through MCP. Use when the user asks about one of their AgentDoc sites, says something is broken, or wants to update or automate publishing.
license: SEE LICENSE IN LICENSE
compatibility: Requires Node.js 20+ and network access to the sites' storage and hosting.
metadata:
  version: "0.1.0"
  repository: "https://github.com/fleox/agentdoc"
allowed-tools: Bash Read Write
---

# Manage AgentDoc sites

**Language:** talk to the user in their language; keep commands and files in English.

Every command is `npx -y @fleox-agent-doc/agentdoc@0.1.0 <command> --json` and prints ONE JSON object (`ok`, `data` / `error.code`, `error.message`, `error.hint`). Act on `error.hint`. `needsConfirmation: true` = a plan: nothing changed, show it and re-run with `--yes` after the user agrees.

## 1. Overview first

```bash
npx -y @fleox-agent-doc/agentdoc@0.1.0 status --json
npx -y @fleox-agent-doc/agentdoc@0.1.0 site list --json
```

`status` compares this tool (= these skills) with the latest npm release and every hosted admin with this release, and gives `advice`. Follow it:

- a newer AgentDoc exists: offer to update the skills first (Claude Code: `/plugin marketplace update agentdoc`, then `/reload-plugins`);
- a site's admin is older: offer `deploy-admin` (plan, then `--yes`);
- a hosted admin is newer than this tool: update the tool, never downgrade.

Several sites and no default: ask the user which one, then pass `--site <alias>` (or `site use <alias>`). A folder can pin its site with an `agentdoc.site.json` file: `{ "site": "<alias>" }`. Inside a local project folder (one holding `agentdoc.config.json`) commands work on that folder without `--site`; elsewhere use `--dir <folder>`.

## 2. Health check

```bash
npx -y @fleox-agent-doc/agentdoc@0.1.0 doctor --site acme-docs --json
```

Each check is `ok`, `warn`, `fail` or `skip` with a `fix`. Typical fixes:

| Check | Fix |
|---|---|
| `credential-*` fail | The user stores the account in their own terminal: in Claude Code `! npx -y @fleox-agent-doc/agentdoc@0.1.0 credentials set <account>`. Never ask for the secret in the chat. |
| `project-access` fail | Wrong token scope / expired token / renamed repo or bucket - read the message, then `site credentials <alias> --data-credential <account>`. |
| `lint` fail | Run `lint` and fix the errors (skill `agentdoc-write`). Publishing is refused while there are errors. |
| `hosting` warn | Publish (`publish --site <alias>`), then check the Pages / bucket website settings. |
| `admin`, `admin-version`, `config-js` | `deploy-admin --site <alias>` (plan), then with `--yes`. |
| `config-js` publishes secrets | Revoke those keys immediately, then redeploy the admin. |

## 3. Register a site set up elsewhere

```bash
npx -y @fleox-agent-doc/agentdoc@0.1.0 site add acme-docs --admin-url https://docs.acme.com/admin/ --json
npx -y @fleox-agent-doc/agentdoc@0.1.0 site credentials acme-docs --data-credential github:acme --json
```

`site add` reads the public `config.js` of the hosted admin (where the project lives, where the site is published). Attach the stored credential accounts afterwards. A local-folder project needs `--data-path <folder>`.

## 4. Update the hosted admin

```bash
npx -y @fleox-agent-doc/agentdoc@0.1.0 deploy-admin --site acme-docs --json
npx -y @fleox-agent-doc/agentdoc@0.1.0 deploy-admin --site acme-docs --yes --json
```

The plan lists the version change and the changelog entries (`changes.breaking`, `actions`): summarise them for the user before applying. `--all` updates every hosted site. Downgrades are refused.

## 5. Publish automatically from CI

For a project in a GitHub repository, the workflow in references/github-action.yml lints on every pull request and publishes on every push to the main branch (and once a day, for scheduled reference regeneration). Copy it to `.github/workflows/agentdoc.yml` in the docs repository and adapt the publish step:

- publishing to GitHub Pages from Actions: `publish --out site --yes` then the standard `actions/upload-pages-artifact` + `actions/deploy-pages` steps (in the template);
- publishing to a bucket: register the site in CI with `site add` + `credentials set s3:ci --from-env AWS_ACCESS_KEY_ID,AWS_SECRET_ACCESS_KEY` from repository secrets.

Show the file to the user and let them commit it; never put a secret in it (use repository secrets).

## 6. Connect agents (MCP)

```bash
claude mcp add agentdoc -- npx -y @fleox-agent-doc/agentdoc@0.1.0 mcp --site acme-docs
```

`--read-only` hides the tools that write. See the install skill's references/mcp.md for other clients.

## 7. Housekeeping

- `site rename`, `site use`, `site forget` (local registry only, nothing is deleted online).
- `credentials list` shows accounts (never values); `credentials remove <account>` deletes one from this computer.
- Sites registry: `~/.agentdoc/sites.json`; credentials: `~/.agentdoc/credentials.json` (mode 0600). Never print or copy their content into the chat.
