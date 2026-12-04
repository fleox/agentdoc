---
title: Use AgentDoc from Claude Code
description: Install the AgentDoc skills in Claude Code and let your agent create, write, review and publish documentation.
sidebar_position: 2
---

AgentDoc ships Claude Code skills that teach the agent how to install a site, write good documentation and publish safely.

## Install the skills

In Claude Code:

```text
/plugin marketplace add fleox/agentdoc
/plugin install agentdoc@agentdoc
```

Five skills are installed:

| Skill | The agent uses it to |
|---|---|
| `agentdoc-install` | create a site or migrate a Docusaurus one |
| `agentdoc-manage` | check, repair and update sites, set up CI publishing and MCP |
| `agentdoc-write` | write, restructure, review, translate and publish docs |
| `agentdoc-admin` | change config, versions, locales, blog, pages, redirects |
| `agentdoc-extensions` | pick a theme (preview) |

## Ask for what you want

- "Create a documentation site for this repository and publish it to GitHub Pages."
- "Document the new `--dry-run` flag."
- "Review the getting-started section and fix the broken links."
- "Translate the docs into French."

The agent runs `agentdoc` commands with `--json`. Before anything destructive or site-wide — moving pages, releasing a version, changing the config, publishing — it shows you a plan and waits for your agreement.

## Secrets stay out of the chat

When a token or a key is needed, the agent asks you to store it in your own terminal:

```text
! npx -y @fleox-agent-doc/agentdoc@0.1.0 credentials set github:acme
```

The value is typed at a hidden prompt and saved in `~/.agentdoc/credentials.json` (readable only by you). It is never written in a plan, a project file or the published site.

## Connect the MCP server

For tools instead of shell commands:

```bash
claude mcp add agentdoc -- npx -y @fleox-agent-doc/agentdoc@0.1.0 mcp --dir /path/to/project
```

See [AI tools and MCP](../reference/ai-tools.md).
