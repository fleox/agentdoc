# Hidden run that accepts Claude Code's workspace trust dialog in each session folder
# (run once after setup.sh): vhs .github/demos/sessions/trust.tape
Output "/tmp/ad-rec/trust.gif"
Set Shell "bash"
Set Width 1200
Set Height 700
Type `unset $(compgen -e | grep -E '^CLAUDE'); export CLAUDE_CODE_PLUGIN_CACHE_DIR=/tmp/ad-demo-plugins npm_config_cache=/tmp/ad-npm-cache`
Enter
Type "cd /tmp/ad-session-migrate && claude --setting-sources project,local"
Enter
Sleep 6s
Down
Sleep 300ms
Enter
Sleep 6s
Type "/exit"
Enter
Sleep 3s
Type "cd /tmp/ad-session-write && claude --setting-sources project,local"
Enter
Sleep 6s
Down
Sleep 300ms
Enter
Sleep 6s
Type "/exit"
Enter
Sleep 3s
Type "cd /tmp/ad-session-release && claude --setting-sources project,local"
Enter
Sleep 6s
Down
Sleep 300ms
Enter
Sleep 6s
Type "/exit"
Enter
Sleep 3s
