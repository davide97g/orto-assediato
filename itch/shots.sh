#!/usr/bin/env bash
# Copertina itch (630x500, con il logo) + 3 screenshot (960x720), audio muto. agent-browser sulla build locale.
# Gli screenshot usano gli aiuti __oa (solo su localhost) e un bot che pianta con veri eventi pointer.
# Uscita: itch/cover.png, itch/out/screenshots/*.png
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/itch/out/screenshots"
PORT=5214
SES=orto-shots
mkdir -p "$OUT"
bun run build >/dev/null
bunx serve dist -l $PORT >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; agent-browser --session $SES close >/dev/null 2>&1 || true' EXIT
until curl -s -o /dev/null localhost:$PORT/; do sleep 0.5; done

ab() { agent-browser --session $SES "$@" >/dev/null; }
# pianta un ortaggio cliccando bustina e casella, come farebbe un giocatore
put() { ab eval "(()=>{const o=__oa,s=o.sim,cv=document.getElementById('game');s.water=9999;s.seeds.forEach(x=>x.cd=0);const i=s.seeds.findIndex(x=>x.id==='$1');const tap=p=>{for(const t of ['pointerdown','pointerup'])cv.dispatchEvent(new PointerEvent(t,{clientX:p.x,clientY:p.y,pointerId:1,pointerType:'mouse',bubbles:true}))};tap(o.card(i));tap(o.tile($2,$3));return 1})()"; }

ab set viewport 630 500 1
ab open "http://localhost:$PORT/?cover"
sleep 2.5
ab screenshot "$PWD/itch/cover.png"

ab set viewport 960 720 1
ab open http://localhost:$PORT/
ab eval 'localStorage.clear(); localStorage.setItem("orto-assediato-muted","1"); 1'
ab open http://localhost:$PORT/
sleep 3
ab eval 'document.activeElement.blur(); 1'
ab screenshot "$OUT/01-titolo.png"

# tramonto: carote, ravanelli, zucche contro vasi e carriole
ab eval '__oa.unlockAll(); __oa.start(2); 1'
for r in 0 1 2 3 4; do put ravanello 0 $r; put carota 1 $r; done
put carota 2 1; put carota 2 3; put carota 2 2; put zucca 6 2; put zucca 6 0
ab eval '__oa.sim.t=40; __oa.sim.wave=6; __oa.sim.waveT=999; __oa.speed(2); 1'
sleep 9
ab eval '__oa.sim.water=175; __oa.speed(1); 1'
sleep 2
ab screenshot "$OUT/02-tramonto.png"

# assedio finale in tempesta, con il Re degli Gnomi
ab eval '__oa.start(5); 1'
for r in 0 1 2 3 4; do put ravanello 0 $r; put cetriolo 1 $r; put carota 2 $r; done
put cavolo 3 1; put cavolo 3 3; put cipolla 5 2; put zucca 6 1; put zucca 6 3
ab eval '__oa.sim.t=60; __oa.sim.wave=17; __oa.sim.waveT=999; __oa.speed(2); 1'
sleep 9
ab eval '__oa.sim.water=225; __oa.speed(1); 1'
sleep 3.5
ab screenshot "$OUT/03-assedio.png"
ls "$OUT"
