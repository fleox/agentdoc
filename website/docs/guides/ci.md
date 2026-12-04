---
title: Publish from GitHub Actions
description: Lint every pull request and publish the main branch automatically with a GitHub Actions workflow.
sidebar_position: 8
---

This workflow lints the docs on every pull request and publishes the main branch to GitHub Pages. Save it as `.github/workflows/agentdoc.yml` in the repository that holds the project.

```yaml title=".github/workflows/agentdoc.yml"
name: Docs

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: docs-${{ github.ref }}
  cancel-in-progress: true

env:
  PROJECT_DIR: .
  AGENTDOC: npx -y @fleox-agent-doc/agentdoc@0.1.0

jobs:
  docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Lint
        run: $AGENTDOC lint --dir "$PROJECT_DIR" --min-severity warning
      - name: Build
        run: $AGENTDOC publish --dir "$PROJECT_DIR" --out site --yes
      - if: github.event_name != 'pull_request'
        uses: actions/upload-pages-artifact@v3
        with:
          path: site
      - if: github.event_name != 'pull_request'
        id: deployment
        uses: actions/deploy-pages@v4
```

- Set `PROJECT_DIR` when the project is in a subfolder (this repository uses `website`).
- `lint` fails the job on errors, so broken links never reach the site.
- To publish to a bucket instead, register the site in the job and store its key from repository secrets with `agentdoc credentials set s3:ci --from-env AWS_ACCESS_KEY_ID,AWS_SECRET_ACCESS_KEY`.
