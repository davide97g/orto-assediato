#!/usr/bin/env bash
# Fogli di sprite con Codex image_gen nello stile di concept/01-cartoon. Uso: ./gen.sh <nome> "<prompt>" [sfondo]
set -uo pipefail
cd "$(dirname "$0")"
NAME="$1"; P="$2"; BG="${3:-Pure flat solid magenta background (#FF00FF) everywhere around the sprites, no gradient, no ground, no shadows on the background.}"
STYLE="Match the attached reference EXACTLY in art style: polished hand-painted 2D cartoon of a premium mobile game, thick dark brown outlines, chunky rounded shapes, rich saturated colours, soft cel shading with painted highlights. Same character designs as in the reference."
codex exec -s workspace-write --skip-git-repo-check \
  "Use your image generation tool to create ONE image and save it as $NAME.png in the current directory. $P $STYLE $BG No text, no numbers, no labels. Do not write code, only generate and save the image." -i style.png < /dev/null > "log-$NAME.txt" 2>&1
[ -f "$NAME.png" ] && echo "ok $NAME" || echo "FAIL $NAME"
