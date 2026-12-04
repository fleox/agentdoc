---
title: Contributing
description: Set up the AgentDoc repository, run the checks and follow the maintenance rules.
sidebar_position: 1
---

## Set up

```bash
git clone https://github.com/fleox/agentdoc.git
cd agentdoc
npm install --legacy-peer-deps
npm run dev        # admin at http://localhost:5180
```

## Checks

```bash
npm run typecheck
npm test
npm run build      # dist/admin + dist/agent/agentdoc.mjs + dist/version.json
npm run check:skills
npm run check:hermes
```

CI runs all of them. Tests never touch the network.

## Rules

The rules are in `AGENTS.md` and `CLAUDE.md` at the root of the repository. In short:

- business logic only in `src/ops/`; the admin, CLI, MCP and assistant call it;
- AI tools declared once in `src/ai/tools.ts`;
- every CLI command supports `--json` with one `{ ok, data }` object and plans destructive changes unless `--yes`;
- skills in `plugin/skills/` are English and pinned to the release; Hermes skills are generated (`npm run hermes:build`);
- this documentation site lives in `website/` and is an AgentDoc project — use AgentDoc to edit it.
