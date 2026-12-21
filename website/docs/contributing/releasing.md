---
title: Releasing
description: How a new AgentDoc version is released — version bump, changelog, skills, Hermes and npm.
sidebar_position: 2
---

Releases are published automatically from GitHub: pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`, which publishes `@fleox/agentdoc` to npm with [trusted publishing](https://docs.npmjs.com/trusted-publishers) (no npm token stored anywhere, provenance attached) and creates the GitHub Release.

1. Add an entry to `changelog.json` (newest first): `version`, `date`, `breaking`, `changes`, `actions` (for example `deploy-admin` when hosted admins should be updated). It becomes the GitHub Release notes.
2. On an up-to-date `main`, bump the version:

   ```bash
   npm version minor   # or patch / major
   ```

   The `version` script syncs the version into the plugin manifest, every skill's `metadata.version` and pinned commands, the README and the docs, rebuilds, and regenerates the Hermes skills; `npm version` commits it all and creates the tag.
3. Regenerate the CLI reference of this site when commands changed:

   ```bash
   node dist/agent/agentdoc.mjs reference from-cli-help "node dist/agent/agentdoc.mjs help" --into reference/cli --dir website --yes
   ```

4. Check: `npm run typecheck && npm test && npm run check:skills && npm run check:hermes`.
5. Push the commit and the tag:

   ```bash
   git push --follow-tags
   ```

   The release workflow checks that the tag matches `package.json`, runs the tests, the build, the skills / Hermes checks and a smoke test of the packed CLI, then publishes to npm and creates the GitHub Release. Both steps are skipped when already done, so re-running the workflow is safe.
6. Verify: `npx -y @fleox/agentdoc@<version> version --json`. Users update the skills with `/plugin marketplace update agentdoc`, and hosted admins with `agentdoc deploy-admin`.
