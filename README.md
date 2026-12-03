# Orto Assediato

Un gioco di "Videogiochi della mia infanzia" (dicembre 2026, un gioco al giorno). Tower defense a corsie ispirato ai
giochi con le piante contro gli zombie, ma suo: ortaggi dell'orto contro gnomi da giardino zombie. Prato di 5 file x 9
caselle, gli gnomi entrano da destra, l'acqua è la risorsa, a fine fila c'è un irrigatore per fila.

- **Comandi**: scegli una bustina (click/tocco, o tasti 1-8) e tocca una casella, oppure trascina la bustina sulla casella.
  Tocca le gocce per raccoglierle. Zappa per togliere un ortaggio. Esc annulla, P pausa, M audio (ricordato).
- **Ortaggi** (`src/data.ts`): Carota Lanciera (100), Ravanello Fontana (50, fa gocce), Zucca Bastione (50, muro),
  Peperoncino Rovente (125, brucia la fila), Cavolo Catapulta (100, a parabola, scavalca la carriola),
  Cipolla Piagnona (75, chi la morde cambia fila), Cetriolo Brina (175, rallenta).
- **Gnomi**: Gnomo Zombie, Gnomo Vasone (vaso in testa), Gnomo Carriola (veloce, schianta la carriola sul primo ortaggio),
  Gnomo a Molla (salta il primo ortaggio), Gnomone (1300 PV), Re degli Gnomi (boss finale, schiaccia tutto).
- **Livelli**: Mattino nell'orto, Pomeriggio d'estate, Tramonto, Temporale (piove acqua), Nebbia di notte, L'assedio finale.
  Ognuno sblocca un ortaggio. Progressi in localStorage (`orto-assediato-save`).
- **Assedio infinito** (si sblocca vincendo il livello 1): ondate senza fine con gli ortaggi sbloccati, gnomi nuovi
  che entrano man mano (vaso 3, carriola 6, molla 9, gnomone 13), un'orda ogni 5 ondate, il Re ogni 20, gnomi un po'
  più veloci a ogni ondata (`ENDLESS*` in `src/data.ts`). **La classifica conta solo questo: il record di ondate rette**
  (`src/scores.ts`, nick facoltativo e visibile). I livelli tengono i loro punti (gnomi + bonus vittoria) come record locale.
- **Spiegazioni**: "Come si gioca" (3 schede) al primo livello e dal bottone nella schermata dei livelli; ogni ortaggio
  nuovo e ogni gnomo nuovo hanno una scheda che ferma il gioco (cosa fa, consiglio / come batterlo: `VEG_TIP`,
  `GNOME_TIP`), una volta sola (`seen` nel salvataggio); una bustina tenuta premuta (o col mouse sopra) mostra nome,
  costo, ricarica e consiglio. Tutto pensato per il telefono in orizzontale: tocca ovunque per andare avanti.
  somma dei record dei livelli ed è quello che va in classifica (`src/scores.ts`, nick facoltativo e visibile in classifica).

## Codice

- `src/sim.ts` simulazione pura senza DOM, `src/data.ts` numeri di ortaggi, gnomi e livelli.
- `src/art.ts` + `src/draw.ts`: sprite dipinti (Codex image_gen, stile `concept/01-cartoon.png`) con animazione nel codice; se un'immagine manca resta il disegno vettoriale di `draw.ts`. Fogli in `art/raw` (`art/raw/gen.sh`), ritagli in `art/game` con `tools/art.sh` (uv, chroma key magenta/verde), copiati in `dist/art` dal build, `src/main.ts` layout, input, schermate, effetti.
- `src/audio.ts` musica (melodia originale, tonalità e passo per livello) ed effetti con Web Audio.
- Layout: spazio logico 960x640, o 960x480 con le bustine in colonna quando lo schermo è largo (telefoni in orizzontale).
- `tools/balance.ts`: tre bot (bravo, medio, pigro) giocano ogni livello con la simulazione vera e stampano le percentuali di vittoria, poi l'Assedio infinito (ondate rette: pigro ~7, medio ~11-14, bravo ~27-36).

```sh
bun install
bun run build    # dist/
bun run dev      # build + http://localhost:5213
bun run check    # tsc
bun run balance  # bot di bilanciamento
itch/shots.sh    # copertina itch/cover.png + screenshot in itch/out/screenshots (agent-browser)
```

Copertina: `http://localhost:5213/?cover` a 630x500. In locale `?fps` mostra gli fps e `window.__oa` ha gli aiuti per i test.
Pagina itch: `itch/page.md`, storia delle versioni: `VERSIONI.md`.
