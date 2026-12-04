# Install plans

A plan is one JSON object. It never contains secrets: credentials are referenced by account id (`github:acme`, `s3:main`) after the user stored them with `credentials set`. `python3 <skill dir>/scripts/agentdoc.py options --json` prints every field.

| Field | Required | Meaning |
|---|---|---|
| `alias` | yes | Name of the site on this computer (lower-case letters, digits, dashes). |
| `name` | no | Display name. |
| `project.location` | yes | `{ type, settings, credential }`: `github`, `gitlab`, `s3` or `local-folder`. |
| `project.root` | no | Folder of the project inside the repository / bucket (default: the root). |
| `project.template` | no | `starter` (default), `empty` or `import` - only used when the location holds no project. |
| `project.importFrom` | with `import` | Absolute path of a Docusaurus site on this computer. |
| `project.evalConfig` | no | With `import`: execute `docusaurus.config` / `sidebars` to read them (default `true`, the user's own site). `false` for a repository the user did not write: static parse, no code from it runs. |
| `project.title`, `project.url`, `project.locale` | no | Site title, production URL (default: the hosting URL), default locale. |
| `hosting` | no | `{ type, settings, credential, adminFolder }` or `false`. |
| `admin` | no | Upload the browser admin to `<site>/<adminFolder>/` (default true when hosted). |
| `user` | no | Email of the user the CLI acts as (projects with users). |

## Examples

GitHub repository, published to GitHub Pages from the `gh-pages` branch:

```json
{
  "alias": "acme-docs",
  "project": { "location": { "type": "github", "settings": { "owner": "acme", "repo": "docs", "branch": "main" }, "credential": "github:acme" }, "title": "Acme Docs" },
  "hosting": { "type": "github-pages", "settings": { "owner": "acme", "repo": "docs", "branch": "gh-pages" }, "credential": "github:acme" }
}
```

Pages for a project repository live under `https://<owner>.github.io/<repo>/`: the install sets the site `url` and `baseUrl` from that address.

Adopt an existing Docusaurus repository in place (nothing is overwritten):

```json
{
  "alias": "legacy-docs",
  "project": { "location": { "type": "github", "settings": { "owner": "acme", "repo": "website" }, "credential": "github:acme" } },
  "hosting": { "type": "s3", "settings": { "region": "eu-west-3", "bucket": "docs-acme-com", "siteUrl": "https://docs.acme.com" }, "credential": "s3:main" }
}
```

Folders only (no credentials):

```json
{
  "alias": "local-docs",
  "project": { "location": { "type": "local-folder", "settings": { "path": "/Users/me/docs-src" } }, "template": "starter" },
  "hosting": { "type": "local-folder", "settings": { "path": "/Users/me/docs-site" } }
}
```

Import a Docusaurus site into a new private bucket, published by Cloudflare Pages from a repository:

```json
{
  "alias": "acme-docs",
  "project": { "location": { "type": "s3", "settings": { "region": "auto", "endpoint": "https://<account>.r2.cloudflarestorage.com", "bucket": "acme-docs-src" }, "credential": "s3:r2" }, "template": "import", "importFrom": "/Users/me/website" },
  "hosting": { "type": "cloudflare-pages", "settings": { "owner": "acme", "repo": "docs-site", "siteUrl": "https://docs.acme.com" }, "credential": "github:acme" }
}
```

## Errors

- `invalid-plan` (exit 2): a field is missing or wrong - the message names it.
- `check-failed`: an access test failed - fix the token permissions / names and run the dry run again.
- `site-exists`: the alias is taken - pick another or `site forget` it.
