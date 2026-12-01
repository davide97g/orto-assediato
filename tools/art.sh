#!/usr/bin/env bash
# Sprite del gioco da art/raw (fogli Codex, art/raw/gen.sh) a public/art. Rifallo dopo aver rigenerato un foglio.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf art/cut && mkdir -p art/cut art/game
cut(){ uv run -q tools/cutout.py "art/raw/$1.png" art/cut "$1" --scale "$2" --merge "$3" --key "${4:-magenta}" >/dev/null; }
cut veg-1 0.5 40; cut veg-2 0.5 12; cut gnome-1 0.5 25; cut gnome-2 0.5 25; cut items 0.5 6; cut onion 0.27 40 green
uv run -q tools/cutout.py art/raw/backdrop.png art/cut backdrop --scale 0.6 --merge 200 --key magenta >/dev/null
c(){ cp "art/cut/$1.png" "art/game/$2.png"; }
c veg-1-0 carota; c veg-1-1 ravanello; c veg-1-2 zucca; c veg-1-3 peperoncino
c veg-2-0 cavolo; c onion-0 cipolla; c veg-2-2 cetriolo; c veg-2-3 zucca-rotta
c gnome-1-0 g-base; c gnome-1-1 g-vaso; c gnome-1-2 g-carriola; c gnome-1-3 g-molla
c gnome-2-0 g-gnomone; c gnome-2-1 g-re; c gnome-2-2 g-gialla; c gnome-2-3 g-verde; c gnome-2-4 g-blu
c items-0 goccia; c items-1 irrigatore; c items-2 dardo; c items-3 palla; c items-4 ghiaccio; c items-5 zappa; c items-6 annaffiatoio; c items-7 bustina
c backdrop-0 fondale
