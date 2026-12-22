#!/usr/bin/env bash
# Prepares the throw-away folders the README terminal demo tapes use (cli, mcp), from the
# PUBLISHED package (never the repository build: inside the repo, npx would resolve the
# local package). Idempotent: wipes and rebuilds /tmp/ad-cli-demo/work every time
# (render.sh runs it before each tape).
#   .github/demos/setup.sh
# Needs Node >= 20, jq, perl.
set -euo pipefail
VERSION="${AGENTDOC_DEMO_VERSION:-0.1.1}"
PKG="@fleox/agentdoc@$VERSION"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEMO=/tmp/ad-cli-demo
export npm_config_cache="$DEMO/npm-cache"
export npm_config_update_notifier=false npm_config_fund=false npm_config_audit=false

mkdir -p "$DEMO"
cd "$DEMO"
rm -rf work timing.log claude-home
mkdir -p work claude-home
ad() { npx -y "$PKG" "$@"; }
ad version >/dev/null   # warm the npx cache so nothing downloads while recording

cd work
# cli.tape: the fictional "Acme Widgets" Docusaurus site (golden-test sample + a small blog).
cp -R "$ROOT/fixtures/docusaurus-sample" acme-docs
cp -R "$ROOT/.github/demos/acme-extra/blog" acme-docs/blog
perl -0pi -e "s/blog: false,/blog: { showReadingTime: true, authorsMapPath: 'authors.yml' },/; s/(label: 'Docs',\n        \},)/\$1\n        { to: '\/blog', label: 'Blog', position: 'left' },/" acme-docs/docusaurus.config.ts

# mcp.tape: the same site on AgentDoc, and a raw JSON-RPC session with the jq filter that
# prints the answers.
cp -R acme-docs mcp-src
ad import docusaurus mcp-src --into docs --json >/dev/null
rm -rf mcp-src
(cd docs && ad appearance preset violet --yes --json >/dev/null)
cat > docs/session.jsonl <<'JSON'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"demo","version":"1.0"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_docs","arguments":{"query":"cache","limit":3}}}
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"lint_docs","arguments":{}}}
JSON
cat > docs/show.jq <<'JQ'
if .id == 1 then {id, server: .result.serverInfo}
elif .id == 2 then {id, tools: (.result.tools | length), names: ([.result.tools[].name][0:6] + ["…"])}
elif .id == 3 then {id, hits: (.result.content[0].text | fromjson | .hits | map({title, permalink}))}
else {id, lint: (.result.content[0].text | fromjson | .stats)} end
JQ

# The tapes source this (hidden): it logs when each npx command starts ("s") and when the
# prompt comes back ("e"), so render.sh can find the waits to speed up. t0 = when it is
# sourced (the tape shows the terminal ~0.5 s later).
cat > "$DEMO/timing.sh" <<'SH'
AD_LOG=/tmp/ad-cli-demo/timing.log
rm -f "$AD_LOG"
ad_now() { perl -MTime::HiRes=time -e 'printf "%.2f", time'; }
trap 'case $BASH_COMMAND in npx*|agentdoc*) echo "$(ad_now) s" >> "$AD_LOG";; esac' DEBUG
PROMPT_COMMAND='echo "$(ad_now) e" >> "$AD_LOG"'
echo "$(ad_now) t0" >> "$AD_LOG"
SH
echo "demo projects ready in $DEMO/work"
