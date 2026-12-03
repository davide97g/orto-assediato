# Versioni

Inizio lavori: 2026-11-29 12:34 (lettura dei giochi di riferimento, idea, setup).

| Versione | Commit | Inizio | Fine | Cosa cambia |
|---|---|---|---|---|
| v01 | 4f74fa2 | 12:34 | 12:52 | Prima versione giocabile: orto di 5 file x 9 caselle, 7 ortaggi (carota, ravanello, zucca, peperoncino, cavolo, cipolla, cetriolo), 6 gnomi zombie (base, vasone, carriola, a molla, gnomone, re), gocce d'acqua dal cielo e dai ravanelli, bustine con ricarica, zappa, irrigatori a fine fila, ondate con avviso dell'orda enorme e ultima ondata, 6 livelli con sblocchi e salvataggio, musica e suoni Web Audio, nick e classifica, prato demo dietro al titolo, bot di bilanciamento (`tools/balance.ts`). |
| v02 | 47d323f | 12:52 | 12:56 | Bilanciamento con i bot (livello 1 facile, finale difficile ma battibile), layout largo con le bustine in colonna per i telefoni in orizzontale, schede dei livelli ritagliate, gnomi più zombie (occhiaie, cucitura), vaso sopra gli occhi. |
| v03 | c6ccb76 | 12:56 | 13:00 | Copertina e screenshot (`itch/shots.sh`), pagina itch IT + EN, README, avviso "gira il telefono", brina più leggera. Provato con un bot (eventi pointer veri, mouse e touch) a 960x720 e 844x390: livello vinto, livello perso, nessun errore in console, 60 fps. |
| v04 | 0114ef3 | 23:20 | 00:05 | Grafica dipinta: 3 bozze di stile con Codex (`concept/`), scelta "cartoon dipinto"; fogli di sprite Codex (ortaggi, gnomi, oggetti, fondale) scontornati con `tools/art.sh`, disegnati con animazione nel codice (schiacciamento, ondeggio, passo, morso, brina), fallback ai disegni vettoriali. Copertina e screenshot nuovi, pagina itch come Giorno 4. |
| v05 | (questo commit) | 2026-12-03 | 2026-12-03 | Assedio infinito (ondate senza fine, classifica = ondate rette) al posto della somma dei record; spiegazioni: Come si gioca, schede di ortaggi e gnomi nuovi che fermano il gioco, scheda della bustina tenuta premuta, freccia sull'ortaggio nuovo. Provato headless a 844x390 touch e 1280x800 mouse. |
