---
title: Versions and translations
description: How AgentDoc stores released versions and translated pages, and how it detects outdated translations.
sidebar_position: 3
---

## Versions

The `docs/` folder is the **current** version — the working copy, published under `next/` once other versions exist. Releasing a version copies it:

```bash
agentdoc versions create 2.0
```

This writes `versioned_docs/version-2.0/`, `versioned_sidebars/version-2.0-sidebars.json` and adds `2.0` to `versions.json`. The newest released version is what readers see by default (`docs.lastVersion` changes that). Older versions can carry a banner (`unmaintained`) and can be removed with `versions delete`.

Each version is independent: fixing a typo in 1.0 means editing the 1.0 page (`--version 1.0`).

The first release also adds a version dropdown (`{ "type": "docsVersionDropdown", "position": "right" }`) to the navbar when it has none, so readers can switch; likewise adding a second locale adds a `localeDropdown`. Move or remove them in `navbar.items` like any other item.

Absolute links (`/docs/guides/install`) keep pointing at the URL they name: after a release, a link written in the current docs reaches the released page, and `lint` accepts any route of any version or locale.

## Translations

Every page exists per locale. A translation is a separate file under `i18n/<locale>/docusaurus-plugin-content-docs/current/` with the same path as its source. When AgentDoc saves a translation it records the hash of the source body; when the source changes, the translation becomes **stale**.

```bash
agentdoc locales status fr
```

reports each page as `missing`, `stale` or `upToDate`. Untranslated pages fall back to the default locale on the built site, so a partial translation can be published. The [translation guide](../guides/translations.md) shows the agent loop.
