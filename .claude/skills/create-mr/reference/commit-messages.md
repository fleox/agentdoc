# Commit messages (AgentDoc)

Conventional Commits with a scope:

```
<type>(<scope>): <subject — what changed for the user, ≤ 72 chars when possible>

<body — why the change, what reviewers must know, wrapped at ~80>
```

Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `ci`.

## Scopes

| Scope | Area |
|---|---|
| `core`, `routes`, `sidebar`, `links` | `src/core/` |
| `docs-fs`, `data` | `src/data/` (the Docusaurus layout backend and stores) |
| `docs`, `versions`, `locales`, `blog`, `pages`, `assets`, `redirects`, `lint`, `import`, `export` | engine areas in `src/ops/` |
| `publish`, `themes`, `markdown`, `search` | `src/publish/`, `src/themes/` |
| `admin`, `editor`, `settings`, `setup` | the admin (`src/app/`, `src/features/`) |
| `cli`, `mcp`, `tools`, `reference` | `agent/`, `src/ai/` |
| `skills`, `hermes` | `plugin/skills/`, `hermes/` |
| `extensions`, `appearance` | `src/extensions/`, `external/`, `src/appearance/` |
| `fixtures` | `fixtures/` (Docusaurus sample + goldens) — usually with type `test` |
| `website` | `website/` (AgentDoc's own docs) |
| `release` | `ci(release)` for `.github/workflows/release.yml`, `chore(release)` for version bumps / changelog |

## Examples

```
feat(lint): report anchors that no heading defines
fix(publish): keep files of the admin folder out of stale deletes
feat(cli): translate --to <locale> gives agents a translation work list
docs(website): guide to publishing from GitHub Actions
ci(release): skip the GitHub Release when it already exists
```

Rules:

- Subject in the imperative or as a noun phrase describing the outcome, no
  trailing period, no backticks.
- No Claude attribution (no `Co-Authored-By`, no "Generated with").
- One feature per commit, with its tests, docs, skills and changelog entry.
