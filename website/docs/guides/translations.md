---
title: Translate your docs
description: Add a language and translate pages with an agent, batch by batch, keeping translations up to date.
sidebar_position: 6
---

## Add the language

```bash
agentdoc locales add fr --label French
```

## Translate with an agent

The `translate` command gives the agent a batch of work: the pages missing (or outdated) in the target language, with their source text.

```bash
agentdoc translate --to fr --limit 5 --json
```

Each item has the `source` page, its `title`, the translatable front matter, the Markdown `body` and the exact command to save the result. The agent translates each item and saves it:

```bash
agentdoc locales save fr --source current:en:guides/install.md --title "Installer" --body @install.fr.md
```

It runs `translate` again until `remaining` is 0, then checks the result with `agentdoc lint --locale fr`.

What must not be translated: code blocks and inline code, link targets, heading anchors, admonition keywords, component names and front matter keys.

## Keep translations fresh

When a source page changes, its translation becomes stale:

```bash
agentdoc locales status fr --pending
agentdoc translate --to fr --only-stale --json
```

Untranslated or stale pages are still published (missing pages fall back to the default language), so you can translate progressively.
