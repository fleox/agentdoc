---
title: Write docs with an agent
description: How an AI agent writes, reviews and publishes AgentDoc documentation safely, through skills, the CLI or MCP.
sidebar_position: 2
---

AgentDoc is designed so an agent can do the documentation work and you keep control of what gets published.

## Give the agent the right tools

- **Claude Code:** install the skills (`/plugin marketplace add fleox/agentdoc`). The `agentdoc-write` skill teaches page types, structure, style and the publish rules.
- **Any MCP client:** `agentdoc mcp --site <alias>` (or `--dir <project>`) exposes the [AI tools](../reference/ai-tools.md), the site config, sidebars and lint report as resources, and three prompts: `write_page`, `review_docs`, `translate_docs`.
- **Scripts and other agents:** every CLI command answers one JSON object with `--json`.

## Set the style guide

Put the rules your writers follow in the site config — the agent reads them before writing, and lint enforces the mechanical ones:

```bash
agentdoc config set --patch '{"styleGuide":{"notes":"Audience: backend developers. Second person, present tense.","forbiddenTerms":[{"term":"simply"}],"requireDescription":true,"maxTitleLength":60}}' --yes
```

## The loop the agent follows

1. Read the style guide, the structure and the closest existing pages; search before creating a page.
2. Choose the page type (tutorial, how-to, reference, explanation) and its place; propose the outline.
3. Write the page with relative `.md` links.
4. Run `lint` and fix every error.
5. Preview the rendering when needed (`build_preview` tool).
6. Show the publish plan and publish only after your yes.

## Guard rails

- Commands that move, delete, release a version, change the config or publish print a plan unless called with `--yes`.
- `publish` refuses to run while lint reports errors.
- The `publish_site` tool is a dry run unless called with `confirm: true`.
- Secrets never go through the conversation: they are stored with `credentials set` in your own terminal.
