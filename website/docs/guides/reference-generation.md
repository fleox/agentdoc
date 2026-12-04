---
title: Generate reference docs
description: Generate API reference pages from an OpenAPI document and CLI reference pages from a CLI's JSON help, idempotently.
sidebar_position: 7
---

Reference pages that mirror a machine-readable source should be generated, not written by hand.

## From an OpenAPI document

```bash
agentdoc reference from-openapi openapi.yaml --into reference/api
agentdoc reference from-openapi openapi.yaml --into reference/api --yes
```

It accepts OpenAPI 3.x and Swagger 2.0, in JSON or YAML, and writes an overview page (servers, authentication, endpoint groups), one page per tag (each operation with parameters, request body and responses) and a schemas page.

## From a CLI's help

```bash
agentdoc reference from-cli-help "mycli help" --into reference/cli --yes
```

The source is a JSON file or a command printing `{ name, version, commands: [...] }` — the `help --json` format of AgentDoc, AgentCRM and AgentCMS. The [CLI reference](../reference/cli/index.md) of this site is generated this way.

## How regeneration behaves

- Without `--yes`, the command prints the plan: pages to create, update, unchanged.
- Generated pages carry `agentdoc_generated` in their front matter. Only those are updated.
- A hand-written page at a generated path is never overwritten (`kept`), and nothing is ever deleted: pages the source no longer produces are listed as `stale`.
- All changes are one write — one commit on a git repository.

Run it in CI on a schedule to keep the reference in sync with the source.
