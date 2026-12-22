# "migrate" demo for the README (demo-migrate.gif) and the film: a REAL Claude Code session with
# the agentdoc plugin (marketplace fleox/agentdoc, plugin and CLI @fleox/agentdoc@0.1.1).
# Not reproducible as is: the recording is reviewed, then the agent's work is sped up with
# a visible label (compose.sh). Prepare with setup.sh, then trust.tape (once), then:
#   vhs .github/demos/sessions/session-migrate.tape
# Every frame is OCR-checked for /Users paths and the account name before composing.

Output "/tmp/ad-rec/migrate.mp4"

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
Type "alias claude='claude --setting-sources project,local' && export PS1='\[\e[38;5;141m\]❯\[\e[0m\] ' && cd /tmp/ad-session-migrate && clear"
Enter
Sleep 500ms
Show

Type "claude"
Enter
Wait+Screen@60s /auto mode on/
Sleep 2s

Type `Our docs are a Docusaurus site in acme-docs/. Move them to AgentDoc in site/, fix whatever lint finds, give the site a violet look with the Inter font, then publish it to the public/ folder so I can open it. Go ahead without asking.`
Sleep 1s
Enter
Sleep 1000s
