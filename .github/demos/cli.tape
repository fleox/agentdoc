# "From Docusaurus to a static site in the terminal" demo for the README: the published
# agentdoc CLI in a throw-away folder prepared by setup.sh — import a Docusaurus site, lint
# it, move the glossary under Reference (plan, then --yes: inbound links rewritten, redirect added), build.
#   .github/demos/render.sh cli   (from the repository root; needs vhs, ttyd, ffmpeg, jq)
Output .github/assets/demo-cli.gif

Set Shell "bash"
Set FontSize 18
Set Width 1200
Set Height 680
Set Padding 24
Set Theme "Catppuccin Mocha"
Set TypingSpeed 30ms
Set WindowBar Colorful

Hide
Type "export TMPDIR=/tmp BASH_SILENCE_DEPRECATION_WARNING=1 npm_config_cache=/tmp/ad-cli-demo/npm-cache npm_config_update_notifier=false PS1='\[\e[38;5;141m\]❯\[\e[0m\] ' && cd /tmp/ad-cli-demo/work && source /tmp/ad-cli-demo/timing.sh && clear"
Enter
Sleep 500ms
Show

Set TypingSpeed 15ms
Type "alias agentdoc='npx -y @fleox/agentdoc@0.1.1'"
Set TypingSpeed 30ms
Sleep 300ms
Enter
Sleep 500ms

Type "agentdoc import docusaurus acme-docs --into docs-site && cd docs-site"
Sleep 300ms
Enter
Wait@120s /❯ ?$/
Sleep 2500ms

Type "agentdoc lint"
Sleep 300ms
Enter
Wait@120s /❯ ?$/
Sleep 3500ms

Type "clear"
Enter
Sleep 600ms
Type "agentdoc docs move glossary 04-reference/glossary.md"
Sleep 300ms
Enter
Wait@120s /❯ ?$/
Sleep 3000ms

Type "agentdoc docs move glossary 04-reference/glossary.md --yes"
Sleep 300ms
Enter
Wait@120s /❯ ?$/
Sleep 2000ms

Type "agentdoc build --out ../public"
Sleep 300ms
Enter
Wait@120s /❯ ?$/
Sleep 4s
