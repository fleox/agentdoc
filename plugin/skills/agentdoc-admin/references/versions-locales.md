# Versions and locales

## Versions

- `current` is the working copy in `docs/`. `versions create <name>` snapshots it into `versioned_docs/version-<name>/` (+ sidebars) like `docusaurus docs:version`; the newest released version becomes what readers see by default, and `current` is served under `/next/`.
- Cut a version when a product release changes behaviour that older users still need documented. Do not version for every patch.
- Fix a typo in an old version by editing that version: `docs update <ref> --version 1.0 ...`.
- `versions update <name> --banner unmaintained` marks an old version; `versions delete` removes its files and URLs (plan first; add redirects if needed).

## Locales and the translation loop

1. `locales add <code> --label <name>` (e.g. `fr`).
2. `translate --to <code> --limit 5` returns a batch of docs to translate with their source `body`, translatable `frontMatter`, and the exact `save` command for each.
3. Translate each item (keep code, link targets, anchors and component names), write the translated body to a temporary file, then `locales save <code> --source <source> --title <translated title> --body @file`.
4. Repeat `translate` until `remaining` is 0. `translate --to <code> --only-stale` refreshes translations whose source changed since (the source hash is recorded).
5. `lint --locale <code>` checks the translated pages.

`locales status <code>` gives the coverage (missing / stale / up to date) at any time. Untranslated pages fall back to the default locale when built.
