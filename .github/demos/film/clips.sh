#!/usr/bin/env bash
# Slow push-ins on the published-site stills (teaser) and the design presets (montage).
set -euo pipefail
mkdir -p /tmp/ad-film/clips && cd /tmp/ad-film/clips
S=/tmp/ad-shots
kb() { local n=$(( $4 * 30 )); ffmpeg -v error -y -loop 1 -i "$1" -vf "scale=$(( $2 * 2 )):$(( $3 * 2 )):flags=lanczos,zoompan=z='1+0.05*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${2}x${3}:fps=30,setsar=1,format=yuv420p" -frames:v $n -c:v libx264 -crf 14 "$5"; }
kb $S/final/site-quick-light.png 1440 900 6 site.mp4
for p in default ocean forest sunset graphite editorial violet; do kb $S/presets/$p.png 1440 900 2 preset-$p.mp4; done
kb $S/presets/violet-dark.png 1440 900 2 preset-violet-dark.mp4
ls -la
