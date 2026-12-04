# AgentDoc for Hermes Agent

Skills and Python scripts that let [Hermes Agent](https://hermes-agent.nousresearch.com) (and any agent that prefers Python) create, write, translate and publish AgentDoc documentation sites — Docusaurus-compatible, 100% static, no server.

| Skill | Use it to |
|---|---|
| [`agentdoc-install`](skills/agentdoc-install/SKILL.md) | create a docs site or migrate a Docusaurus one (content location + hosting + credentials) |
| [`agentdoc-manage`](skills/agentdoc-manage/SKILL.md) | check, repair, register and update existing sites; CI publishing; MCP |
| [`agentdoc-write`](skills/agentdoc-write/SKILL.md) | write, restructure, review, translate and publish docs |
| [`agentdoc-admin`](skills/agentdoc-admin/SKILL.md) | config, navbar / footer, versions, locales, blog, pages, assets, redirects |
| [`agentdoc-extensions`](skills/agentdoc-extensions/SKILL.md) | themes and components (preview) |

## Install

```bash
hermes skills install fleox/agentdoc/hermes/skills/agentdoc-write
```

Or from a clone, in `~/.hermes/config.yaml`:

```yaml
skills:
  external_dirs:
    - /path/to/agentdoc/hermes/skills
```

## Requirements

- **Python 3.9+** — standard library only.
- **Node.js 20.6+** — the engine is the [`@fleox-agent-doc/agentdoc`](https://www.npmjs.com/package/@fleox-agent-doc/agentdoc) npm package, run with `npx` and pinned to the skills' version. `AGENTDOC_CMD` overrides it (e.g. `AGENTDOC_CMD="node /path/to/agentdoc/dist/agent/agentdoc.mjs"`).

## The scripts

Every skill ships `scripts/agentdoc.py`, a dependency-free wrapper of the CLI (adds `--json`, prints the CLI's JSON object, keeps its exit code):

```python
import sys; sys.path.insert(0, "<skill dir>/scripts")
from agentdoc import run, needs_confirmation, AgentdocError

docs = run("docs", "list", site="acme-docs")["docs"]
plan = run("publish", site="acme-docs")
if needs_confirmation(plan):
    ...  # show plan["plan"] to the user, then run("publish", "--yes", site="acme-docs")
```

`agentdoc-write` also ships `scripts/translate_batch.py` (next batch of pages to translate / save one translation from a file).

## Maintenance

`hermes/skills/` is GENERATED from `plugin/skills/` and `hermes/python/` by `npm run hermes:build`; CI runs `npm run check:hermes` (freshness + `hermes/tests`). Never edit `hermes/skills/` by hand.
