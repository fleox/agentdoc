# Connect an agent through MCP

The MCP server exposes the AgentDoc AI tools (list / read / search / create / update / move docs, sidebars, versions, translations, lint, preview, publish) plus three resources (`agentdoc://config`, `agentdoc://sidebars`, `agentdoc://lint`) and three prompts (`write_page`, `review_docs`, `translate_docs`).

Claude Code, for a registered site:

```bash
claude mcp add agentdoc -- python3 <skill dir>/scripts/agentdoc.py mcp --site acme-docs
```

For a local project folder use `--dir /abs/path/to/project`. Add `--read-only` to expose only the tools that don't write.

Claude Desktop / Cursor (`mcpServers` JSON):

```json
{ "mcpServers": { "agentdoc": { "command": "npx", "args": ["-y", "@fleox-agent-doc/agentdoc@0.1.0", "mcp", "--site", "acme-docs"] } } }
```

`publish_site` is a dry run unless called with `confirm: true`: the agent must show the plan first. The same tools are available without MCP: `python3 <skill dir>/scripts/agentdoc.py tools list --json` and `tools call <name> --input '{...}'`.
