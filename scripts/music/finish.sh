#!/bin/sh
# usage: finish.sh <mix.wav> <out.mp3> : tone, then an even level of -16 LUFS without squeezing it
set -e
TONE="atrim=end=72,equalizer=f=380:t=q:w=0.9:g=-2,equalizer=f=3200:t=q:w=0.8:g=2.5,highshelf=f=6500:g=4"
GOAL="loudnorm=I=-16:TP=-1.5:LRA=11"
MEASURED=$(ffmpeg -hide_banner -nostats -i "$1" -af "$TONE,$GOAL:print_format=json" -f null - 2>&1 |
  sed -n '/^{/,/^}/p')
get() { echo "$MEASURED" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
LEVEL="$GOAL:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra)"
LEVEL="$LEVEL:measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true"
ffmpeg -v error -y -i "$1" -af "$TONE,$LEVEL" -ar 48000 -map_metadata -1 -c:a libmp3lame -b:a 96k "$2"
