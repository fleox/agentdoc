---
name: agentdoc-extensions
description: (Preview) Customise how an AgentDoc documentation site looks and which components its pages can use - choose and configure the built-in themes, and learn the planned extension model (themes and safe MDX components packaged as extensions). Use when the user asks for a custom design, a new theme, or a component AgentDoc does not support yet.
license: SEE LICENSE IN LICENSE
compatibility: Requires Node.js 20+. Extension packaging is a preview - the commands below are the supported subset today.
metadata:
  version: "0.1.0"
  repository: "https://github.com/fleox/agentdoc"
allowed-tools: Bash Read Write
---

# AgentDoc extensions (preview)

**Language:** talk to the user in their language; keep commands and files in English.

AgentDoc renders sites itself (no Docusaurus / webpack build) with a theme and a registry of SAFE components: arbitrary JSX, `import` lines and swizzled React components are never executed. This keeps publishing possible from a browser or a CI job without a Node build, and keeps pages safe.

## What works today

- **Themes:** `default` (Docusaurus classic look) and `minimal`. Switch with `npx -y @fleox-agent-doc/agentdoc@0.1.0 config set --set theme.id=minimal --json` (plan, then `--yes`), preview with `serve`.
- **Color mode, navbar, footer, logo, announcement bar:** site config (skill `agentdoc-admin`).
- **Components available in pages:** `Tabs` / `TabItem` (with `groupId`), `details`, `Admonition` and `:::note|tip|info|warning|danger` directives, `DocCardList`, `CodeBlock`, mermaid code fences, `Highlight`.

## When the user wants more

1. Check whether Markdown + admonitions + tabs can express it (they usually can) - see the `agentdoc-write` skill.
2. If a page needs a component AgentDoc lacks, `lint` reports it as `unsupported-mdx` and the page renders it inertly. Note it for the user rather than inventing workarounds with raw HTML.
3. Custom themes and component packs will be installable as extensions in a later release (the same model as AgentCRM / AgentCMS extensions: a validated bundle, never arbitrary code in content). Until then, `export docusaurus <out-dir>` gives a plain Docusaurus project for designs AgentDoc cannot produce.

Do not edit generated files or the published site by hand: the next publish overwrites them.
