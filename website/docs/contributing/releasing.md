---
title: Releasing
description: How a new AgentDoc version is released — version bump, changelog, skills, Hermes and npm.
sidebar_position: 2
---

1. Add an entry to `changelog.json` (newest first): `version`, `date`, `breaking`, `changes`, `actions` (for example `deploy-admin` when hosted admins should be updated).
2. Bump the version:

   ```bash
   npm version minor
   ```

   The `version` script syncs the version into the plugin manifest, every skill's `metadata.version` and pinned commands, the README and the docs, rebuilds, and regenerates the Hermes skills.
3. Regenerate the CLI reference of this site:

   ```bash
   node dist/agent/agentdoc.mjs reference from-cli-help "node dist/agent/agentdoc.mjs help" --into reference/cli --dir website --yes
   ```

4. Check: `npm run typecheck && npm test && npm run check:skills && npm run check:hermes`.
5. Push the tag: the release workflow publishes the npm package. Users update the skills with `/plugin marketplace update agentdoc`, and hosted admins with `agentdoc deploy-admin`.
