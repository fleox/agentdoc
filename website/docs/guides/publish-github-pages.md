---
title: Publish to GitHub Pages
description: Publish an AgentDoc site to GitHub Pages from your computer or from a GitHub Actions workflow.
sidebar_position: 3
---

There are two ways: let a GitHub Actions workflow build and deploy on every push (recommended for a project in a GitHub repository), or publish from the CLI to a Pages branch.

## From GitHub Actions

1. In the repository, open **Settings**, **Pages** and choose **GitHub Actions** as the source.
2. Set the site URL in the config. For a project site at `https://<owner>.github.io/<repo>/`:

   ```bash
   agentdoc config set --set url=https://acme.github.io --set baseUrl=/docs/ --yes
   ```

3. Add the workflow from the [CI guide](./ci.md) and push.

## From the CLI

Install the site with a `github-pages` hosting. When the content lives in the same repository, publish to another branch:

```json title="plan.json"
{
  "alias": "acme-docs",
  "project": { "location": { "type": "github", "settings": { "owner": "acme", "repo": "docs" }, "credential": "github:acme" } },
  "hosting": { "type": "github-pages", "settings": { "owner": "acme", "repo": "docs", "branch": "gh-pages" }, "credential": "github:acme" }
}
```

```bash
agentdoc credentials set github:acme
agentdoc install --plan plan.json --dry-run
agentdoc install --plan plan.json
agentdoc publish --site acme-docs
agentdoc publish --site acme-docs --yes
```

Then select the `gh-pages` branch in **Settings**, **Pages**. The token needs **Contents: read and write** on the repository.
