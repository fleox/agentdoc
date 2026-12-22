# "write" demo for the README (demo-write.gif) and the film: a REAL Claude Code session with
# the agentdoc plugin (marketplace fleox/agentdoc, plugin and CLI @fleox/agentdoc@0.1.1).
# Not reproducible as is: the recording is reviewed, then the agent's work is sped up with
# a visible label (compose.sh). Prepare with setup.sh, then trust.tape (once), then:
#   vhs .github/demos/sessions/session-write.tape
# Every frame is OCR-checked for /Users paths and the account name before composing.

Output "/tmp/ad-rec/write.mp4"

Set Shell "bash"
Set FontSize 20
Set Width 1600
Set Height 900
Set Padding 20
Set Theme "Catppuccin Mocha"
Set TypingSpeed 35ms
Set WindowBar Colorful

Hide
Type `export BASH_SILENCE_DEPRECATION_WARNING=1; unset $(compgen -e | grep -E '^CLAUDE'); export PATH=/tmp/ad-demo-bin:$PATH SHELL=/tmp/ad-demo-bin/zsh CLAUDE_CODE_SHELL=/tmp/ad-demo-bin/zsh CLAUDE_CODE_PLUGIN_CACHE_DIR=/tmp/ad-demo-plugins npm_config_cache=/tmp/ad-npm-cache npm_config_update_notifier=false TMPDIR=/tmp`
Enter
Type "alias claude='claude --setting-sources project,local' && export PS1='\[\e[38;5;141m\]❯\[\e[0m\] ' && cd /tmp/ad-session-write && clear"
Enter
Sleep 500ms
Show

Type "claude"
Enter
Wait+Screen@60s /auto mode on/
Sleep 2s

Type `Acme Widgets 2.1 adds webhooks: signed POST requests (HMAC-SHA256 in an X-Acme-Signature header), events widget.created, widget.updated, widget.deleted and source.failed, retried 5 times with exponential backoff. Document them in acme-docs/: a how-to guide to receive and verify webhooks and a reference page of the event types, linked from the guides index. Lint, then build a preview into preview/. Go ahead without asking.`
Sleep 1s
Enter
Sleep 800s
