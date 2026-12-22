#!/usr/bin/env bash
# Prepares the throw-away folders of the REAL Claude Code sessions recorded for the
# README and the film (session-*.tape), from the PUBLISHED plugin and package.
#   .github/demos/sessions/setup.sh            (from anywhere; idempotent, wipes /tmp/ad-session-*)
# Needs Node >= 20, claude (Claude Code, logged in), jq, perl.
#
# - /tmp/ad-session-migrate/acme-docs : the fictional "Acme Widgets" Docusaurus 3 site
#   (fixtures/docusaurus-sample) + a small blog (acme-extra/), as a team would have it.
# - /tmp/ad-session-write/acme-docs, /tmp/ad-session-release/acme-docs : the same site,
#   already moved to AgentDoc with the CLI (what the migrate session produces), so each
#   session starts from a known state.
# Every folder gets .claude/settings.json: the agentdoc marketplace (github fleox/agentdoc)
# and plugin enabled at project scope, permission mode "auto", the CLI and file tools
# pre-approved. Caches live under /tmp and /tmp/ad-demo-bin wraps zsh / ls so no path
# under the owner's home and no account name shows on screen.
set -euo pipefail
VERSION="${AGENTDOC_DEMO_VERSION:-0.1.1}"
PKG="@fleox/agentdoc@$VERSION"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
SAMPLE="$ROOT/fixtures/docusaurus-sample"
EXTRA="$ROOT/.github/demos/acme-extra"
export npm_config_cache=/tmp/ad-npm-cache npm_config_update_notifier=false npm_config_fund=false npm_config_audit=false
export CLAUDE_CODE_PLUGIN_CACHE_DIR=/tmp/ad-demo-plugins
cd /tmp   # never inside this repository: npx would resolve the local package

# Wrappers: Claude Code's shell and ls without the account name.
mkdir -p /tmp/ad-demo-bin
printf '#!/bin/sh\nexec /bin/zsh -f -o shwordsplit "$@"\n' > /tmp/ad-demo-bin/zsh
printf '#!/bin/sh\nexec /bin/ls -g -o "$@"\n' > /tmp/ad-demo-bin/ls
chmod +x /tmp/ad-demo-bin/zsh /tmp/ad-demo-bin/ls

ad() { npx -y "$PKG" "$@"; }
ad version >/dev/null   # warm the npx cache: nothing downloads while recording

# The Docusaurus source site: sample + blog.
source_site() {
  cp -R "$SAMPLE" "$1"
  cp -R "$EXTRA/blog" "$1/blog"
  perl -0pi -e "s/blog: false,/blog: { showReadingTime: true, authorsMapPath: 'authors.yml' },/; s/(label: 'Docs',\n        \},)/\$1\n        { to: '\/blog', label: 'Blog', position: 'left' },/" "$1/docusaurus.config.ts"
}

settings() {
  mkdir -p "$1/.claude"
  cat > "$1/.claude/settings.json" <<JSON
{
  "extraKnownMarketplaces": { "agentdoc": { "source": { "source": "github", "repo": "fleox/agentdoc" } } },
  "enabledPlugins": { "agentdoc@agentdoc": true },
  "permissions": {
    "defaultMode": "auto",
    "allow": [
      "Bash(npx -y $PKG:*)", "Bash(npx -y @fleox/agentdoc:*)", "Bash(npx @fleox/agentdoc:*)",
      "Bash(ls:*)", "Bash(cat:*)", "Bash(mkdir:*)", "Bash(cp:*)", "Bash(head:*)", "Bash(grep:*)", "Bash(find:*)", "Bash(jq:*)",
      "Read", "Write", "Edit", "Glob", "Grep"
    ]
  }
}
JSON
  (cd "$1" && claude plugin marketplace add fleox/agentdoc --scope project >/dev/null 2>&1 || true
   cd "$1" && claude plugin install agentdoc@agentdoc --scope project >/dev/null 2>&1 || true)
}

rm -rf /tmp/ad-session-migrate /tmp/ad-session-write /tmp/ad-session-release
for s in migrate write release; do mkdir -p "/tmp/ad-session-$s"; done

# 1. migrate: the Docusaurus site as is.
source_site /tmp/ad-session-migrate/acme-docs
settings /tmp/ad-session-migrate

# 2-3. write / release: already on AgentDoc (same look as the migrate session asks for).
for s in write release; do
  d="/tmp/ad-session-$s"
  source_site "$d/docusaurus-src"
  (cd "$d" && ad import docusaurus docusaurus-src --into acme-docs --json >/dev/null)
  rm -rf "$d/docusaurus-src"
  (cd "$d/acme-docs" && ad appearance preset violet --yes --json >/dev/null 2>&1 || true)
  settings "$d"
done
echo "sessions ready: /tmp/ad-session-{migrate,write,release}"
