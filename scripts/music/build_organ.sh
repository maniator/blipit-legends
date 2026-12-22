#!/bin/sh
# usage: build_organ.sh <setBfree checkout> <output binary>
set -e
S=$1
gcc -O3 -msse2 -mfpmath=sse -ffast-math -fno-finite-math-only -w \
  -DVERSION='"git"' -DSHAREDIR='"/usr/share/setBfree"' \
  -I"$S/src" -I"$S/b_overdrive" -I"$S/b_whirl" -I"$S/b_reverb" "$(dirname "$0")/organ_render.c" \
  "$S"/src/midi.c "$S"/src/state.c "$S"/src/vibrato.c "$S"/src/tonegen.c "$S"/src/program.c \
  "$S"/src/pgmParser.c "$S"/src/cfgParser.c "$S"/src/midnam.c "$S"/b_reverb/reverb.c \
  "$S"/b_whirl/eqcomp.c "$S"/b_whirl/whirl.c "$S"/b_overdrive/overdrive.c -lm -lpthread -o "$2"
