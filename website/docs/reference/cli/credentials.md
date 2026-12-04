---
title: agentdoc credentials
description: Store, list, copy, verify or remove access keys per account
  (&lt;type>:&lt;name>; types.
sidebar_position: 7
sidebar_label: credentials
agentdoc_generated: "cli-help: agentdoc"
---

Store, list, copy, verify or remove access keys per account (&lt;type>:&lt;name>; types: s3, github, gitlab, passphrase, anthropic) in ~/.agentdoc/credentials.json (0600). `set` reads the secret from --from-env, --from-gh, --from-aws-profile, --generate (passphrases) or a hidden prompt the USER types in.

```bash
agentdoc credentials <set|list|remove|copy|verify|types> [<type>:<name>] [--from-env VAR[,VAR]] [--from-gh] [--from-aws-profile <name>] [--generate]
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`set`](#credentials-set) | Store a credential (hidden prompt unless a --from-* source is given). | yes |
| [`list`](#credentials-list) | Accounts stored on this computer (field names only) and the sites using them. |  |
| [`remove`](#credentials-remove) | Delete a stored credential. | yes |
| [`copy`](#credentials-copy) | Put a secret on the clipboard without printing it (save the passphrase in a password manager). |  |
| [`verify`](#credentials-verify) | The USER pastes the value from their password manager at a hidden prompt: proves the saved copy is right. |  |
| [`types`](#credentials-types) | Credential types, their fields and where to create them. |  |

### credentials set {#credentials-set}

Store a credential (hidden prompt unless a --from-* source is given).

```bash
agentdoc credentials set <type>:<name> [--from-env VAR[,VAR]] [--from-gh] [--from-aws-profile <p>] [--generate]
```

### credentials list {#credentials-list}

Accounts stored on this computer (field names only) and the sites using them.

```bash
agentdoc credentials list
```

### credentials remove {#credentials-remove}

Delete a stored credential.

```bash
agentdoc credentials remove <type>:<name>
```

### credentials copy {#credentials-copy}

Put a secret on the clipboard without printing it (save the passphrase in a password manager).

```bash
agentdoc credentials copy <type>:<name> [--field <f>]
```

### credentials verify {#credentials-verify}

The USER pastes the value from their password manager at a hidden prompt: proves the saved copy is right.

```bash
agentdoc credentials verify <type>:<name> [--field <f>]
```

### credentials types {#credentials-types}

Credential types, their fields and where to create them.

```bash
agentdoc credentials types
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--from-env` | string | Read the value(s) from these environment variables (comma-separated, in field order — s3: KEY_ID,SECRET). |
| `--from-gh` |  | github: take the token of the signed-in GitHub CLI (gh auth token). |
| `--from-aws-profile` | string | s3: import the key pair of this aws CLI profile. |
| `--generate` |  | passphrase: generate a strong random passphrase. |
| `--field` | string | copy / verify: which field (default: the first). |
