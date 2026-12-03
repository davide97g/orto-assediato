// Dati del gioco: ortaggi, gnomi e livelli. Coordinate in pixel logici del prato (origine in alto a sinistra del prato).

export const COLS = 9;
export const ROWS = 5;
export const TW = 80; // larghezza di una casella
export const TH = 90; // altezza di una casella (una fila)
export const LAWN_W = COLS * TW;
export const LAWN_H = ROWS * TH;

export type VegId = "carota" | "ravanello" | "zucca" | "peperoncino" | "cavolo" | "cipolla" | "cetriolo";
export type GnomeId = "base" | "vaso" | "carriola" | "molla" | "gnomone" | "re";
export type Theme = "day" | "noon" | "sunset" | "rain" | "fog" | "storm";

export interface VegDef {
  id: VegId;
  name: string;
  cost: number;
  cd: number; // ricarica della bustina
  firstCd: number; // ricarica a inizio livello
  hp: number;
  rate: number; // secondi tra un'azione e l'altra (sparo, goccia)
  desc: string;
  descEn: string;
}

// consigli brevi per le schede (bustina tenuta premuta, ortaggio nuovo, nemico nuovo)
export const VEG_TIP: Record<VegId, string> = {
  carota: "Piantala a sinistra: spara dritto lungo la sua fila.",
  ravanello: "Mettili nella prima colonna, a inizio partita: più ravanelli, più acqua.",
  zucca: "Davanti alle Carote: tiene fermi gli gnomi mentre le Carote tirano.",
  peperoncino: "Quando una fila è piena di gnomi: scoppia subito e la brucia tutta.",
  cavolo: "Tira a parabola: scavalca carriole e muri, colpisce chi sta dietro.",
  cipolla: "In prima linea: chi la morde piange e cambia fila. Spostali dove sei forte.",
  cetriolo: "Le fette gelate rallentano: ottimo contro lo Gnomone.",
};

export const VEG: Record<VegId, VegDef> = {
  carota: {
    id: "carota",
    name: "Carota Lanciera",
    cost: 100,
    cd: 7.5,
    firstCd: 0,
    hp: 300,
    rate: 1.4,
    desc: "Lancia freccette di carota agli gnomi della sua fila.",
    descEn: "Throws carrot darts down its row.",
  },
  ravanello: {
    id: "ravanello",
    name: "Ravanello Fontana",
    cost: 50,
    cd: 7.5,
    firstCd: 0,
    hp: 300,
    rate: 23,
    desc: "Spruzza gocce d'acqua da raccogliere. Più ravanelli, più ortaggi.",
    descEn: "Squirts water drops to collect.",
  },
  zucca: {
    id: "zucca",
    name: "Zucca Bastione",
    cost: 50,
    cd: 28,
    firstCd: 18,
    hp: 4000,
    rate: 0,
    desc: "Dura come un muro: tiene fermi gli gnomi mentre gli altri tirano.",
    descEn: "A wall that keeps the gnomes busy.",
  },
  peperoncino: {
    id: "peperoncino",
    name: "Peperoncino Rovente",
    cost: 125,
    cd: 40,
    firstCd: 25,
    hp: 9999,
    rate: 0.9,
    desc: "Si gonfia, diventa rosso fuoco e brucia tutta la fila.",
    descEn: "Puffs up and burns the whole row.",
  },
  cavolo: {
    id: "cavolo",
    name: "Cavolo Catapulta",
    cost: 100,
    cd: 7.5,
    firstCd: 0,
    hp: 300,
    rate: 2.7,
    desc: "Lancia cavoli a parabola: scavalca le carriole e fa più male.",
    descEn: "Lobs cabbages over wheelbarrows.",
  },
  cipolla: {
    id: "cipolla",
    name: "Cipolla Piagnona",
    cost: 75,
    cd: 7.5,
    firstCd: 6,
    hp: 400,
    rate: 0,
    desc: "Chi la morde scoppia a piangere e scappa nella fila accanto.",
    descEn: "Whoever bites it cries and changes row.",
  },
  cetriolo: {
    id: "cetriolo",
    name: "Cetriolo Brina",
    cost: 175,
    cd: 7.5,
    firstCd: 0,
    hp: 300,
    rate: 1.5,
    desc: "Tira fette gelate che colpiscono e rallentano gli gnomi.",
    descEn: "Frozen slices that slow gnomes down.",
  },
};
export const VEG_ORDER: VegId[] = ["carota", "ravanello", "zucca", "peperoncino", "cavolo", "cipolla", "cetriolo"];

export interface GnomeDef {
  id: GnomeId;
  name: string;
  hp: number;
  armor: number; // vaso in testa o carriola davanti
  speed: number; // px al secondo
  dps: number; // morsi al secondo sugli ortaggi
  cost: number; // peso nel budget dell'ondata
  value: number; // punti
  desc: string;
}

// come batterlo: sulla scheda del nemico nuovo
export const GNOME_TIP: Record<GnomeId, string> = {
  base: "Lento: una o due Carote sulla sua fila bastano.",
  vaso: "Il vaso para i colpi finché non si rompe: più Carote sulla fila, o il Peperoncino.",
  carriola: "Veloce: la carriola si schianta sul primo ortaggio. Mettigli davanti una Zucca.",
  molla: "Salta il primo ortaggio che trova: metti davanti una Zucca, le Carote dietro.",
  gnomone: "1300 punti vita: rallentalo col Cetriolo e tieni tante Carote sulla fila.",
  re: "Schiaccia tutto: tutte le file piene di Carote e un Peperoncino quando è vicino.",
};

export const GNOME: Record<GnomeId, GnomeDef> = {
  base: { id: "base", name: "Gnomo Zombie", hp: 200, armor: 0, speed: 15, dps: 60, cost: 1, value: 10, desc: "Lento, testardo, affamato di verdura." },
  vaso: {
    id: "vaso",
    name: "Gnomo Vasone",
    hp: 200,
    armor: 380,
    speed: 15,
    dps: 60,
    cost: 2,
    value: 20,
    desc: "Si è infilato un vaso di coccio in testa.",
  },
  carriola: {
    id: "carriola",
    name: "Gnomo Carriola",
    hp: 220,
    armor: 300,
    speed: 34,
    dps: 60,
    cost: 2,
    value: 25,
    desc: "Corre dietro la carriola e la schianta sul primo ortaggio.",
  },
  molla: {
    id: "molla",
    name: "Gnomo a Molla",
    hp: 300,
    armor: 0,
    speed: 30,
    dps: 60,
    cost: 2,
    value: 25,
    desc: "Salta oltre il primo ortaggio che trova.",
  },
  gnomone: {
    id: "gnomone",
    name: "Gnomone",
    hp: 1300,
    armor: 0,
    speed: 11,
    dps: 140,
    cost: 5,
    value: 60,
    desc: "Grosso come un nano da giardino di cemento.",
  },
  re: { id: "re", name: "Re degli Gnomi", hp: 4200, armor: 0, speed: 8, dps: 0, cost: 12, value: 300, desc: "Schiaccia tutto quello che trova." },
};

export interface LevelDef {
  name: string;
  sub: string;
  theme: Theme;
  start: number; // acqua iniziale
  sky: number; // ogni quanti secondi cade una goccia dal cielo (0 = mai)
  waves: number;
  big: number[]; // ondate enormi (l'ultima è sempre la finale)
  pool: [GnomeId, number][]; // gnomi possibili e peso
  b0: number;
  b1: number;
  firstWave: number;
  interval: number;
  unlock?: VegId; // ortaggio che si sblocca vincendo
  newGnome?: GnomeId; // gnomo nuovo che si presenta
  speedMul?: number;
  boss?: boolean; // il Re arriva con l'ultima ondata
}

export const LEVELS: LevelDef[] = [
  {
    name: "Mattino nell'orto",
    sub: "Il primo gnomo scavalca il cancello",
    theme: "day",
    start: 150,
    sky: 7,
    waves: 7,
    big: [7],
    pool: [["base", 1]],
    b0: 0.3,
    b1: 0.32,
    firstWave: 22,
    interval: 24,
    unlock: "zucca",
    newGnome: "base",
  },
  {
    name: "Pomeriggio d'estate",
    sub: "Arrivano col vaso in testa",
    theme: "noon",
    start: 75,
    sky: 8,
    waves: 10,
    big: [5, 10],
    pool: [
      ["base", 3],
      ["vaso", 1.4],
    ],
    b0: 0.5,
    b1: 0.5,
    firstWave: 22,
    interval: 25,
    unlock: "peperoncino",
    newGnome: "vaso",
  },
  {
    name: "Tramonto",
    sub: "Qualcuno spinge una carriola",
    theme: "sunset",
    start: 75,
    sky: 8.5,
    waves: 12,
    big: [6, 12],
    pool: [
      ["base", 3],
      ["vaso", 1.4],
      ["carriola", 0.9],
    ],
    b0: 0.6,
    b1: 0.45,
    firstWave: 20,
    interval: 25,
    unlock: "cavolo",
    newGnome: "carriola",
  },
  {
    name: "Temporale",
    sub: "Piove acqua a volontà, e gnomi a molla",
    theme: "rain",
    start: 75,
    sky: 5,
    waves: 14,
    big: [7, 14],
    pool: [
      ["base", 3],
      ["vaso", 1.5],
      ["carriola", 1],
      ["molla", 1.3],
    ],
    b0: 0.7,
    b1: 0.6,
    firstWave: 20,
    interval: 25,
    unlock: "cipolla",
    newGnome: "molla",
    speedMul: 1.05,
  },
  {
    name: "Nebbia di notte",
    sub: "Dal buio esce lo Gnomone",
    theme: "fog",
    start: 150,
    sky: 8.5,
    waves: 15,
    big: [5, 10, 15],
    pool: [
      ["base", 3],
      ["vaso", 1.6],
      ["carriola", 0.8],
      ["molla", 1],
      ["gnomone", 0.45],
    ],
    b0: 0.8,
    b1: 0.52,
    firstWave: 22,
    interval: 25,
    unlock: "cetriolo",
    newGnome: "gnomone",
  },
  {
    name: "L'assedio finale",
    sub: "Luna piena, tempesta e il Re degli Gnomi",
    theme: "storm",
    start: 100,
    sky: 9,
    waves: 18,
    big: [6, 12, 18],
    pool: [
      ["base", 3],
      ["vaso", 1.7],
      ["carriola", 1],
      ["molla", 1.1],
      ["gnomone", 1],
    ],
    b0: 1.0,
    b1: 0.7,
    firstWave: 20,
    interval: 24,
    newGnome: "re",
    boss: true,
  },
];

// Assedio infinito: ondate senza fine, si sblocca vincendo il primo livello. Gli gnomi nuovi entrano man mano
// (ENDLESS_POOL: da quale ondata e con che peso), un'orda ogni 5 ondate, il Re ogni 20. In classifica: ondate rette.
export const ENDLESS: LevelDef = {
  name: "Assedio infinito",
  sub: "Quante ondate reggi?",
  theme: "fog",
  start: 150,
  sky: 7.5,
  waves: Infinity,
  big: [],
  pool: [["base", 3]],
  b0: 0.4,
  b1: 0.42,
  firstWave: 22,
  interval: 22,
};
export const ENDLESS_POOL: [GnomeId, number, number][] = [
  ["base", 1, 3],
  ["vaso", 3, 1.5],
  ["carriola", 6, 1],
  ["molla", 9, 1.1],
  ["gnomone", 13, 0.8],
];
export const ENDLESS_BIG = 5;
export const ENDLESS_BOSS = 20;

// ortaggi disponibili in un livello: i due di partenza più quelli sbloccati prima
export function seedsFor(li: number): VegId[] {
  const out: VegId[] = ["carota", "ravanello"];
  for (let i = 0; i < li; i++) {
    const u = LEVELS[i].unlock;
    if (u) out.push(u);
  }
  return VEG_ORDER.filter((v) => out.includes(v));
}
