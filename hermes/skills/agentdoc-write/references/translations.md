# Translating docs

Translations are separate files (`i18n/<locale>/docusaurus-plugin-content-docs/current/<path>`). Each saved translation records the hash of its source, so AgentDoc knows when the source changed (`stale`).

## The loop

1. `translate --to <locale> --limit 5 --json` returns `items` with `source`, `title`, `frontMatter` (translatable keys only), `body` and a ready `save` command, plus `remaining`.
2. For each item, translate:
   - the title, `description`, `sidebar_label`, `keywords`;
   - the prose, list items, table cells, image alt text, link TEXT, admonition titles.
3. Keep exactly: code blocks and inline code, URLs and link targets, heading anchors `{#id}` (add one when a translated heading would change an anchor that other pages link to), admonition keywords (`:::tip`), component names and props, front matter keys, product names.
4. Write the body to a file and save: `locales save <locale> --source <source> --title "<title>" --body @file.md --json` (or the `save_translation` tool).
5. Run `translate` again until `remaining` is 0, then `lint --locale <locale> --json`.

Sidebar category labels are translated per locale too: `categories list --locale <locale> --json` shows them, and `categories set <dir> --locale <locale> --label "<translated label>" --json` sets one (it writes the folder's `_category_.json` under `i18n/<locale>/…`; add `--description` for a generated index). Translate the categories of the section you translated, or the sidebar mixes languages.

`translate --to <locale> --only-stale` lists only pages whose source changed: re-translate the changed parts (compare with the current translation from `docs get <ref> --locale <locale>`).

Untranslated pages fall back to the default locale on the built site, so a partial translation is publishable.
