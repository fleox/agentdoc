---
title: agentdoc import
description: Import an existing Docusaurus site (docs, _category_ files,
  sidebars, versions, i18n, blog, pages, static files, docusaurus.config) into a
  local AgentDoc…
sidebar_position: 27
sidebar_label: import
agentdoc_generated: "cli-help: agentdoc"
---
Import an existing Docusaurus site (docs, _category_ files, sidebars, versions, i18n, blog, pages, static files, docusaurus.config) into a local AgentDoc project folder or a registered site. Unknown config / front matter keys are kept verbatim; the report lists what is not modeled. docusaurus.config / sidebars are EXECUTED in Node (their imports stubbed) to read the real values — only on a repository you trust; --no-eval reads them with a static parser and runs no code from the repository (use it for anything you did not write).

```bash
agentdoc import docusaurus <src-dir> (--into <dir> | --site <alias>) [--dry-run] [--overwrite --yes] [--no-eval]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`docusaurus`](#import-docusaurus) | Import a Docusaurus project folder. | yes |

### import docusaurus {#import-docusaurus}

Import a Docusaurus project folder.

```bash
agentdoc import docusaurus <src-dir> --into <dir> [--dry-run]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--into` | string | Local folder of the new AgentDoc project (created). |
| `--dry-run` |  | Report what would be imported; write nothing. |
| `--overwrite` |  | Replace the content of a non-empty target (needs --yes). |
| `--no-eval` |  | Don't execute docusaurus.config / sidebars: static parse only, no code from the repository runs (the safe choice for untrusted repositories). |
| `--yes` |  | Apply — only after the user confirmed the plan. |
