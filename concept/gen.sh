#!/usr/bin/env bash
# Concept grafici con Codex image_gen. Uso: ./gen.sh <nome> "<prompt>"
set -uo pipefail
cd "$(dirname "$0")"
NAME="$1"; P="$2"
BASE="Game screen mockup, 16:9 landscape, for an original lane tower-defense game 'Orto Assediato': a vegetable garden seen from the side-front, 5 horizontal rows of tilled soil x 9 tiles. On the left, cute vegetable defenders: a carrot that throws carrots, a pink radish making water drops, a big pumpkin wall, a red chili, a cabbage catapult, a crying purple onion, an ice cucumber. From the right come ZOMBIE GARDEN GNOMES (pale green skin, red pointy hats, one with a terracotta pot on its head, one pushing a wheelbarrow, a big one). Top-left: a bar of seed packets with costs and a water-drop counter. Glowing blue water drops float to collect. Use the attached image only as a reference for which characters exist, NOT for the style. Original designs, nothing from Plants vs Zombies. No text except small numbers."
codex exec -s workspace-write --skip-git-repo-check \
  "Use your image generation tool to create ONE image and save it as $NAME.png in the current directory. $BASE STYLE: $P Do not write code, only generate and save the image." -i ref-attuale.png < /dev/null > "log-$NAME.txt" 2>&1
[ -f "$NAME.png" ] && echo "ok $NAME" || echo "FAIL $NAME"
