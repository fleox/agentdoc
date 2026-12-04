---
title: agentdoc site
description: The registry of docs sites this computer drives
  (~/.agentdoc/sites.json, no secrets).
sidebar_position: 8
sidebar_label: site
agentdoc_generated: "cli-help: agentdoc"
---

The registry of docs sites this computer drives (~/.agentdoc/sites.json, no secrets): list, show, add an existing site, choose the default, rename, forget (local only — nothing is deleted online), attach credentials.

```bash
agentdoc site <list|show|add|use|rename|forget|credentials|runtime> [args] [--admin-url <url>] [--data-credential <acct>] [--hosting-credential <acct>] [--passphrase-credential <acct>] [--user <email>]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`list`](#site-list) | Registered docs sites (* = default). |  |
| [`show`](#site-show) | One site's record (backend, location, hosting, credential accounts, CLI user). |  |
| [`add`](#site-add) | Register a docs site set up elsewhere: reads its config.js (backend, project location, hosting). | yes |
| [`use`](#site-use) | Default site for commands without --site. | yes |
| [`rename`](#site-rename) | Rename an alias. | yes |
| [`forget`](#site-forget) | Remove from this computer's registry (nothing is deleted online). | yes |
| [`credentials`](#site-credentials) | Attach / change the accounts a site uses ("" removes one). | yes |
| [`runtime`](#site-runtime) | Replace the runtime config this computer uses for a site (same backend and project only; e.g. add a hosting target). | yes |

### site list {#site-list}

Registered docs sites (* = default).

```bash
agentdoc site list
```

### site show {#site-show}

One site's record (backend, location, hosting, credential accounts, CLI user).

```bash
agentdoc site show [<alias>]
```

### site add {#site-add}

Register a docs site set up elsewhere: reads its config.js (backend, project location, hosting).

```bash
agentdoc site add <alias> (--admin-url <url> | --runtime <json|@file>) [--data-credential …] [--hosting-credential …] [--passphrase-credential …] [--data-path <folder>] [--user <email>]
```

### site use {#site-use}

Default site for commands without --site.

```bash
agentdoc site use <alias>
```

### site rename {#site-rename}

Rename an alias.

```bash
agentdoc site rename <from> <to>
```

### site forget {#site-forget}

Remove from this computer's registry (nothing is deleted online).

```bash
agentdoc site forget <alias>
```

### site credentials {#site-credentials}

Attach / change the accounts a site uses ("" removes one).

```bash
agentdoc site credentials <alias> [--data-credential <acct>] [--hosting-credential <acct>] [--passphrase-credential <acct>] [--user <email>]
```

### site runtime {#site-runtime}

Replace the runtime config this computer uses for a site (same backend and project only; e.g. add a hosting target).

```bash
agentdoc site runtime <alias> --runtime <json|@file>
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Site alias (show / credentials). |
| `--admin-url` | string | add: URL of the hosted admin, e.g. https://docs.acme.com/admin/. |
| `--runtime` | string | add / runtime: the runtime config (config.js object) as JSON or @file, when the admin isn't hosted. |
| `--data-credential` | string | Account of the docs project location (git token, S3 keys). |
| `--hosting-credential` | string | Account used to write to the admin hosting. |
| `--passphrase-credential` | string | Passphrase account of an encrypted dataset. |
| `--data-path` | string | add: folder of this computer holding a local-folder project. |
| `--user` | string | Email of the user the CLI acts as (default: the store identity / first admin). |
