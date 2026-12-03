import { initAudio, isMuted, pauseMusic, setDrums, sfx, startMusic, stopMusic, toggleMute } from "./audio";
import { COLS, ENDLESS, GNOME, GNOME_TIP, LAWN_H, LAWN_W, LEVELS, ROWS, TH, TW, VEG, VEG_TIP, seedsFor, type GnomeId, type Theme, type VegId } from "./data";
import { art, artLoaded, spr } from "./art";
import { OUT, VEG_COLOR, drawCan, drawDrop, drawGnome, drawHoe, drawSprinkler, drawVeg, ell, fs, rr, shadow, type Ctx, type GnomePose } from "./draw";
import { board, player, setNick, shownName, submit, type Board } from "./scores";
import { Sim, colX, rowY, type Gnome } from "./sim";

// Orto Assediato: tower defense a corsie. Ortaggi contro gnomi da giardino zombie, 5 file x 9 caselle.
// Il canvas copre tutta la finestra; il gioco vive in uno spazio logico (960x640, o 960x480 sugli schermi larghi)
// ingrandito senza deformare, e lo sfondo riempie i bordi.

const COVER = new URLSearchParams(location.search).has("cover");
const FONT = '"Lilita One", "Arial Rounded MT Bold", system-ui, sans-serif';
const BODY = '"Nunito", system-ui, sans-serif';

const rnd = Math.random;
const rand = (a: number, b: number) => a + rnd() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const ease = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

// ---------- canvas e layout ----------
const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
type Rect = { x: number; y: number; w: number; h: number };
const L = {
  wide: false,
  W: 960,
  H: 640,
  s: 1,
  ox: 0,
  oy: 0,
  dpr: 1,
  lawnX: 175,
  lawnY: 128,
  water: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  cards: [] as Rect[],
  pause: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  mute: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  prog: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  title: { x: 0, y: 0 },
};
let bgDirty = true;
artLoaded.then(() => (bgDirty = true));

function layout() {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  L.dpr = dpr;
  const cw = Math.round(window.innerWidth * dpr);
  const chh = Math.round(window.innerHeight * dpr);
  canvas.width = cw;
  canvas.height = chh;
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  L.wide = !COVER && cw / chh > 1.7;
  L.W = 960;
  L.H = L.wide ? 480 : 640;
  if (COVER) {
    L.W = 630;
    L.H = 500;
  }
  L.s = Math.min(cw / L.W, chh / L.H);
  L.ox = (cw - L.W * L.s) / 2;
  L.oy = (chh - L.H * L.s) / 2;
  L.cards = [];
  if (L.wide) {
    L.lawnX = 188;
    L.lawnY = 24;
    L.water = { x: 6, y: 4, w: 100, h: 52 };
    for (let i = 0; i < 8; i++) L.cards.push({ x: 6, y: 62 + i * 52, w: 100, h: 48 });
    L.pause = { x: 916, y: 6, w: 40, h: 40 };
    L.mute = { x: 916, y: 52, w: 40, h: 40 };
    L.prog = { x: L.lawnX + LAWN_W - 190, y: 3, w: 180, h: 16 };
  } else {
    L.lawnX = 175;
    L.lawnY = 128;
    L.water = { x: 12, y: 10, w: 100, h: 92 };
    for (let i = 0; i < 8; i++) L.cards.push({ x: 122 + i * 78, y: 10, w: 72, h: 92 });
    L.pause = { x: 904, y: 12, w: 46, h: 46 };
    L.mute = { x: 852, y: 12, w: 46, h: 46 };
    L.prog = { x: L.lawnX + LAWN_W - 220, y: 598, w: 220, h: 22 };
  }
  bgDirty = true;
  placeForm();
}
window.addEventListener("resize", layout);

const toLogical = (cx: number, cy: number) => ({ x: (cx * L.dpr - L.ox) / L.s, y: (cy * L.dpr - L.oy) / L.s });
const inR = (r: Rect, x: number, y: number, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

// ---------- salvataggio ----------
// endless: record di ondate rette nell'Assedio infinito (è quello che va in classifica); seen: ortaggi e gnomi
// già presentati con la loro scheda; howto: "Come si gioca" già visto
type Save = { open: number; best: number[]; done: boolean[]; endless: number; seen: string[]; howto: boolean };
const SAVE_KEY = "orto-assediato-save";
function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (s && typeof s.open === "number")
      return {
        open: clamp(s.open, 1, LEVELS.length),
        best: LEVELS.map((_, i) => Number(s.best?.[i]) || 0),
        done: LEVELS.map((_, i) => !!s.done?.[i]),
        endless: Number(s.endless) || 0,
        seen: Array.isArray(s.seen) ? s.seen.filter((x: unknown) => typeof x === "string") : [],
        howto: !!s.howto,
      };
  } catch {
    /* storage bloccato */
  }
  return { open: 1, best: LEVELS.map(() => 0), done: LEVELS.map(() => false), endless: 0, seen: [], howto: false };
}
let save = loadSave();
function writeSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* pazienza */
  }
}
const endlessOpen = () => save.done[0];
// ortaggi sbloccati: quelli dell'ultimo livello aperto più quello che il livello vinto regala
const unlockedSeeds = () => seedsFor(Math.min(LEVELS.length, save.done.lastIndexOf(true) + 1));

// ---------- nick + classifica ----------
const nickForm = document.getElementById("nick") as HTMLFormElement;
const nickInput = nickForm.querySelector("input")!;
nickInput.value = player().nick || "";
nickForm.addEventListener("submit", (e) => {
  e.preventDefault();
  void setNick(nickInput.value).then(() => refreshBoard(false));
  nickInput.blur();
  initAudio();
  sfx.click();
  toLevels();
});
document.getElementById("skip")!.addEventListener("click", () => {
  initAudio();
  sfx.click();
  toLevels();
});
function showForm(on: boolean) {
  if (!on && nickForm.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  nickForm.hidden = !on;
  placeForm();
}
function placeForm() {
  const u = L.s / L.dpr; // px CSS per unità logica
  nickForm.style.setProperty("--u", `${u}px`);
  nickForm.style.top = `${(L.oy + (L.wide ? 250 : 330) * L.s) / L.dpr}px`;
}
let lb: Board | null = null;
let lbState: "idle" | "loading" | "ok" | "off" = "idle";
// la classifica è l'Assedio infinito: punteggio = record di ondate rette
function refreshBoard(sendScore: boolean, kills = 0, held = 0) {
  lbState = "loading";
  const run = sendScore && save.endless > 0 ? submit(save.endless, held, kills) : Promise.resolve(null);
  run
    .then(() => board(12))
    .then((b) => {
      lb = b;
      lbState = b ? "ok" : "off";
    });
}

// ---------- stato ----------
type Screen = "title" | "levels" | "play" | "paused" | "won" | "lost";
let screen: Screen = "title";
let sim = new Sim(0);
let demo = true; // il prato dietro al titolo gioca da solo
let selected: VegId | "zappa" | null = null;
let hover: { x: number; y: number } | null = null;
let drag: { from: number; x0: number; y0: number; moved: boolean } | null = null;
let clock = 0;
let speed = 1;
let shake = 0;
let flashA = 0;
let lightning = 0;
let nextBolt = 8;
let overT = 0;
let runKills = 0;
let tutorial = { planted: false, collected: false };
let firstLoad = true;

// schede che fermano il gioco: come si gioca, ortaggio nuovo, nemico nuovo, Assedio infinito
type Modal = { k: "howto"; page: number } | { k: "veg"; id: VegId } | { k: "gnome"; id: GnomeId } | { k: "endless" };
let modal: Modal | null = null;
let modalT = 0;
const modals: Modal[] = [];
const HOWTO_PAGES = 3;
function queueModal(m: Modal) {
  modals.push(m);
  if (!modal) nextModal();
}
function nextModal() {
  modal = modals.shift() ?? null;
  modalT = 0;
  if (modal?.k === "gnome") sfx.warn();
}
function closeModal() {
  if (!modal || modalT < 0.35) return;
  sfx.click();
  if (modal.k === "howto" && modal.page < HOWTO_PAGES - 1) {
    modal = { k: "howto", page: modal.page + 1 };
    modalT = 0;
    return;
  }
  if (modal.k === "howto" && !save.howto) {
    save.howto = true;
    writeSave();
  }
  nextModal();
}
const seen = (id: string) => save.seen.includes(id);
function markSeen(id: string) {
  if (seen(id)) return;
  save.seen.push(id);
  writeSave();
}
// freccia sulla bustina dell'ortaggio appena presentato, finché non la scegli
let pointVeg: VegId | null = null;
// bustina tenuta premuta (o col mouse sopra): dopo un attimo compare la sua scheda
let cardHold: { i: number; t0: number } | null = null;

type Banner = { text: string; sub?: string; t: number; dur: number; color: string };
let banner: Banner | null = null;
function say(text: string, dur = 2.2, color = "#fff6dc", sub?: string) {
  banner = { text, sub, t: 0, dur, color };
}

// ---------- effetti ----------
type Part = { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; r: number; color: string; kind: "dot" | "leaf" | "shard" | "smoke" | "drop" | "star" | "ash"; rot: number; vr: number };
let parts: Part[] = [];
function burst(x: number, y: number, colors: string[], n: number, sp: number, kind: Part["kind"] = "dot", up = 80, g = 600, r = 4) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const v = sp * (0.3 + rnd() * 0.7);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g, life: 0, max: rand(0.4, 0.9), r: r * rand(0.6, 1.3), color: pick(colors), kind, rot: rnd() * 6, vr: rand(-10, 10) });
  }
}
type Corpse = { pose: GnomePose; x: number; y: number; t: number; how: "hit" | "fire" | "water" };
let corpses: Corpse[] = [];
type Pop = { x: number; y: number; text: string; t: number; color: string };
let pops: Pop[] = [];
type Fly = { x: number; y: number; t: number; v: number; x0: number; y0: number };
let flyers: Fly[] = [];
type FireRow = { row: number; t: number };
let fires: FireRow[] = [];
let waterBump = 0;

const buzz = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* niente */
  }
};

function handleEvents() {
  for (const e of sim.ev) {
    if (demo) {
      if (e.k === "die") corpses.push({ pose: poseOf(e.g), x: e.g.x, y: e.g.y, t: 0, how: e.how });
      if (e.k === "hit") burst(e.x, e.y, e.shot === "cabbage" ? ["#8fd16a", "#b9ec8e"] : ["#ffb04a", "#f28a1e"], 5, 120, "dot", 40);
      continue;
    }
    switch (e.k) {
      case "plant":
        sfx.plant();
        burst(e.x, e.y + 28, ["#7a4a2a", "#5c3820", "#9a6a40"], 12, 140, "dot", 120);
        tutorial.planted = true;
        break;
      case "dig":
        sfx.dig();
        burst(e.x, e.y + 20, ["#7a4a2a", "#5c3820", VEG_COLOR[e.kind]], 16, 180, "dot", 160);
        break;
      case "shoot":
        sfx.shoot(e.kind);
        break;
      case "hit":
        sfx.hit(e.armor, e.shot);
        if (e.shot === "cabbage") burst(e.x, e.y, ["#8fd16a", "#b9ec8e", "#5ea844"], 10, 160, "leaf", 60, 500, 5);
        else if (e.shot === "ice") burst(e.x, e.y, ["#dff8ff", "#9fe2ff", "#fff"], 7, 140, "shard", 30);
        else if (e.armor) burst(e.x, e.y, ["#d8d8d8", "#ffe9a0"], 5, 160, "star", 30);
        else burst(e.x, e.y, ["#ffb04a", "#f28a1e", "#fff1c0"], 6, 130, "dot", 40);
        break;
      case "armor":
        sfx.armor();
        if (e.kind === "vaso") burst(e.x, e.y - 50, ["#c8643a", "#b2532d", "#e08a5a"], 16, 220, "shard", 160, 700, 6);
        else burst(e.x - 34, e.y + 10, ["#4f86a8", "#6b4428", "#3b3b3b"], 18, 220, "shard", 160, 700, 6);
        shake = Math.max(shake, 0.12);
        break;
      case "die":
        sfx.die();
        runKills++;
        corpses.push({ pose: poseOf(e.g), x: e.g.x, y: e.g.y, t: 0, how: e.how });
        pops.push({ x: e.g.x, y: e.g.y - 60, text: `+${GNOME[e.g.kind].value}`, t: 0, color: "#ffe45c" });
        if (e.g.kind === "gnomone" || e.g.kind === "re") (shake = Math.max(shake, 0.3)), burst(e.g.x, e.g.y, ["#e4ddcb", "#a9c49a"], 20, 260, "dot", 120);
        break;
      case "eaten":
        sfx.eaten();
        burst(e.x, e.y + 10, [VEG_COLOR[e.kind], "#4cbb3e", "#7a4a2a"], 18, 200, "leaf", 140, 600, 5);
        break;
      case "chomp":
        sfx.chomp();
        burst(e.x, e.y, ["#4cbb3e", "#fff"], 2, 80, "dot", 50, 400, 3);
        break;
      case "crash":
        sfx.crash();
        shake = Math.max(shake, 0.25);
        burst(e.x, e.y, ["#4f86a8", "#6b4428", "#7a4a2a"], 20, 240, "shard", 140, 700, 6);
        break;
      case "boing":
        sfx.boing();
        break;
      case "smash":
        sfx.smash();
        shake = Math.max(shake, 0.5);
        buzz(60);
        burst(e.x, e.y + 25, ["#7a4a2a", "#5c3820"], 26, 280, "dot", 80);
        break;
      case "cry":
        sfx.cry();
        burst(e.x, e.y - 40, ["#7fd3ff", "#bfeaff"], 8, 120, "drop", 80, 500, 4);
        break;
      case "fire":
        sfx.fire();
        fires.push({ row: e.row, t: 0 });
        shake = Math.max(shake, 0.4);
        buzz(80);
        break;
      case "drop":
        if (e.d.sky) sfx.drop();
        break;
      case "collect": {
        sfx.collect();
        tutorial.collected = true;
        const sx = L.lawnX + e.x;
        const sy = L.lawnY + e.y;
        flyers.push({ x: sx, y: sy, x0: sx, y0: sy, t: 0, v: e.value });
        burst(e.x, e.y, ["#8fe3ff", "#fff", "#46b3e6"], 8, 120, "drop", 40, 300, 3);
        break;
      }
      case "sprinkler":
        sfx.sprinkler();
        shake = Math.max(shake, 0.2);
        say("Irrigatore!", 1.2, "#8fe3ff");
        break;
      case "arrive":
        if (!seen(e.kind)) {
          markSeen(e.kind);
          queueModal({ k: "gnome", id: e.kind });
        }
        break;
      case "wave":
        if (sim.endless && e.n > 1 && !e.big) say(`Ondata ${e.n}`, 1.4, "#fff6dc");
        if (e.n === 1) {
          sfx.wave();
          say("Arrivano gli gnomi!", 2.2, "#ffe45c");
        } else if (e.big) sfx.wave();
        setDrums(e.big ? 1 : sim.lv.theme === "storm" ? 0.5 : sim.endless ? Math.min(0.5, sim.wave / 30) : sim.wave > sim.lv.waves / 2 ? 0.25 : 0);
        break;
      case "warn":
        sfx.warn();
        say(e.final ? "Ultima ondata!" : "Un'orda enorme si avvicina!", 3, e.final ? "#ff7a5c" : "#ffe45c");
        break;
      case "groan":
        sfx.groan();
        break;
      case "won":
        finishLevel(true);
        break;
      case "lost":
        finishLevel(false);
        break;
    }
  }
  sim.ev.length = 0;
}

function poseOf(g: Gnome): GnomePose {
  return { kind: g.kind, phase: g.phase, state: g.state === "jump" ? "walk" : g.state, st: g.st, armor: g.armor, maxArmor: g.maxArmor, hp: 0, maxHp: g.maxHp, slow: 0, jumped: g.jumped, uid: g.uid };
}

// ---------- flusso ----------
function newDemo() {
  demo = true;
  sim = new Sim(0);
  sim.water = 9999;
  sim.lv = { ...sim.lv, firstWave: 3, interval: 9, waves: 999, sky: 0 };
  const layoutDemo: [VegId, number, number][] = [
    ["ravanello", 0, 0],
    ["carota", 1, 0],
    ["cavolo", 2, 1],
    ["ravanello", 0, 1],
    ["carota", 1, 1],
    ["zucca", 6, 2],
    ["cetriolo", 1, 2],
    ["ravanello", 0, 2],
    ["cipolla", 4, 3],
    ["carota", 1, 3],
    ["ravanello", 0, 4],
    ["peperoncino", 3, 4],
    ["carota", 1, 4],
  ];
  sim.seeds = layoutDemo.map(([id]) => ({ id, cd: 0, cdMax: 1 }));
  for (const [id, c, r] of layoutDemo) {
    if (id === "peperoncino") continue;
    sim.seeds.forEach((s) => (s.cd = 0));
    sim.plant(id, c, r);
  }
  sim.ev.length = 0;
}

function toTitle() {
  screen = "title";
  newDemo();
  if (lbState === "idle" || lbState === "off") refreshBoard(false);
  showForm(true);
  stopMusic();
}
function toLevels() {
  showForm(false);
  if (screen !== "levels") {
    screen = "levels";
    newDemo();
  }
  if (lbState === "idle") refreshBoard(false);
  startMusic("menu");
  setDrums(0);
}

function startEndless() {
  startLevel(0, true);
}
function restart() {
  if (sim.endless) startEndless();
  else startLevel(sim.li);
}

function startLevel(li: number, endless = false) {
  showForm(false);
  demo = false;
  sim = endless ? new Sim(0, Math.random, unlockedSeeds()) : new Sim(li);
  screen = "play";
  selected = null;
  drag = null;
  parts = [];
  corpses = [];
  pops = [];
  flyers = [];
  fires = [];
  runKills = 0;
  speed = 1;
  tutorial = { planted: false, collected: false };
  bgDirty = true;
  lightning = 0;
  nextBolt = 10;
  const lv = sim.lv;
  say(lv.name, 2.6, "#fff6dc", endless ? lv.sub : `Livello ${li + 1} di ${LEVELS.length}`);
  modals.length = 0;
  modal = null;
  pointVeg = null;
  cardHold = null;
  // le schede: come si gioca (la prima volta), l'Assedio infinito, gli ortaggi mai presentati
  if (!endless && li === 0 && !save.howto) queueModal({ k: "howto", page: 0 });
  if (endless && !seen("endless")) {
    markSeen("endless");
    queueModal({ k: "endless" });
  }
  // solo l'ultimo sbloccato ha la scheda (carota e ravanello li spiegano "Come si gioca" e gli aiuti del livello 1)
  const newest = sim.seeds.at(-1)!.id;
  if (!seen(newest) && (li > 0 || endless)) {
    queueModal({ k: "veg", id: newest });
    pointVeg = newest;
  }
  for (const s of sim.seeds) markSeen(s.id);
  startMusic(lv.theme);
  setDrums(lv.theme === "storm" ? 0.5 : 0);
  pauseMusic(false);
}

let unlockedNow: VegId | null = null;
let lastScore = 0;
let newBest = false;
function finishLevel(won: boolean) {
  overT = 0;
  selected = null;
  drag = null;
  lastScore = sim.score;
  unlockedNow = null;
  modals.length = 0;
  modal = null;
  cardHold = null;
  const li = sim.li;
  if (sim.endless) {
    lastScore = sim.held;
    newBest = lastScore > save.endless;
    if (newBest) save.endless = lastScore;
    sfx.lost();
    shake = 0.5;
    buzz([80, 60, 160]);
    screen = "lost";
    writeSave();
    stopMusic();
    refreshBoard(newBest, runKills, lastScore);
    return;
  }
  newBest = lastScore > save.best[li];
  if (newBest) save.best[li] = lastScore;
  if (won) {
    if (!save.done[li]) unlockedNow = sim.lv.unlock ?? null;
    save.done[li] = true;
    save.open = Math.max(save.open, Math.min(LEVELS.length, li + 2));
    sfx.won();
    burst(sim.lastDeath.x, sim.lastDeath.y - 30, ["#ffe45c", "#ff7a98", "#8fe3ff", "#8fd16a", "#fff"], 60, 420, "star", 200, 500, 5);
    screen = "won";
  } else {
    sfx.lost();
    shake = 0.5;
    buzz([80, 60, 160]);
    screen = "lost";
  }
  writeSave();
  stopMusic();
  refreshBoard(false);
}

function togglePause() {
  if (screen === "play") {
    screen = "paused";
    pauseMusic(true);
  } else if (screen === "paused") {
    screen = "play";
    pauseMusic(false);
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && screen === "play") togglePause();
});
// telefono in verticale: copre tutto un cartello "gira il telefono" (index.html) e la partita si mette in pausa
const portraitQ = matchMedia("(orientation: portrait) and (pointer: coarse)");
portraitQ.addEventListener("change", () => {
  if (portraitQ.matches && screen === "play") togglePause();
});

// ---------- input ----------
let isTouch = matchMedia("(pointer: coarse)").matches;
type Btn = { r: Rect; label: string; on: () => void; primary?: boolean };
let buttons: Btn[] = [];

function tileAt(x: number, y: number) {
  const lx = x - L.lawnX;
  const ly = y - L.lawnY;
  if (lx < 0 || ly < 0 || lx >= LAWN_W || ly >= LAWN_H) return null;
  return { c: Math.floor(lx / TW), r: Math.floor(ly / TH) };
}
function cardIndexAt(x: number, y: number) {
  const n = sim.seeds.length + 1;
  for (let i = 0; i < n; i++) if (inR(L.cards[i], x, y, 2)) return i;
  return -1;
}
const cardId = (i: number): VegId | "zappa" => (i < sim.seeds.length ? sim.seeds[i].id : "zappa");

function selectCard(i: number) {
  const id = cardId(i);
  if (id === "zappa") {
    selected = selected === "zappa" ? null : "zappa";
    sfx.pick();
    return true;
  }
  const s = sim.seeds[i];
  if (s.cd > 0 || sim.water < VEG[id].cost) {
    sfx.deny();
    if (sim.water < VEG[id].cost) waterBump = 0.5;
    return false;
  }
  selected = id;
  if (pointVeg === id) pointVeg = null;
  sfx.pick();
  return true;
}

function tryPlace(x: number, y: number): boolean {
  const t = tileAt(x, y);
  if (!t || !selected) return false;
  if (selected === "zappa") {
    if (sim.dig(t.c, t.r)) {
      selected = null;
      return true;
    }
    return false;
  }
  if (sim.plant(selected, t.c, t.r)) {
    selected = null;
    return true;
  }
  sfx.deny();
  return false;
}

function dropAt(x: number, y: number) {
  const lx = x - L.lawnX;
  const ly = y - L.lawnY;
  const rad = isTouch ? 40 : 32;
  let best = -1;
  let bd = rad * rad;
  for (const d of sim.drops) {
    const dd = (d.x - lx) ** 2 + (d.y - ly) ** 2;
    if (dd < bd) {
      bd = dd;
      best = d.id;
    }
  }
  return best;
}

canvas.addEventListener(
  "pointerdown",
  (e) => {
    if (e.pointerType === "touch") isTouch = true;
    initAudio();
    e.preventDefault();
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      /* puntatore già sparito */
    }
    const { x, y } = toLogical(e.clientX, e.clientY);
    hover = { x, y };
    // una scheda aperta: un tocco qualsiasi va avanti (i suoi bottoni compresi)
    if (modal) return closeModal();
    for (const b of buttons) {
      if (inR(b.r, x, y, 4)) {
        sfx.click();
        b.on();
        return;
      }
    }
    if (screen === "paused") return togglePause();
    if (screen !== "play") return;
    if (inR(L.pause, x, y, 4)) return togglePause();
    if (inR(L.mute, x, y, 4)) return void toggleMute();
    const d = dropAt(x, y);
    if (d >= 0) return void sim.collect(d);
    const ci = cardIndexAt(x, y);
    if (ci >= 0) {
      cardHold = { i: ci, t0: clock };
      if (selected === cardId(ci)) {
        selected = null; // ritocco la stessa bustina: la rimetto giù
        return;
      }
      if (selectCard(ci)) drag = { from: ci, x0: x, y0: y, moved: false };
      return;
    }
    if (selected) {
      if (!tryPlace(x, y) && !tileAt(x, y)) selected = null;
    }
  },
  { passive: false },
);
canvas.addEventListener("pointermove", (e) => {
  const { x, y } = toLogical(e.clientX, e.clientY);
  hover = { x, y };
  if (drag && Math.hypot(x - drag.x0, y - drag.y0) > 12) drag.moved = true;
  if (drag?.moved) cardHold = null;
  // col mouse la scheda della bustina compare restandoci sopra
  if (e.pointerType === "mouse" && screen === "play" && !drag) {
    const ci = cardIndexAt(x, y);
    if (ci < 0) cardHold = null;
    else if (cardHold?.i !== ci) cardHold = { i: ci, t0: clock };
  }
  // col mouse basta passare sulle gocce? no: si clicca, come nell'originale. Ma il cursore cambia.
  if (!isTouch) canvas.style.cursor = screen === "play" && (dropAt(x, y) >= 0 || cardIndexAt(x, y) >= 0 || buttons.some((b) => inR(b.r, x, y))) ? "pointer" : "default";
});
const endPointer = (e: PointerEvent) => {
  const { x, y } = toLogical(e.clientX, e.clientY);
  if (drag && drag.moved && screen === "play") {
    if (!tryPlace(x, y)) selected = null;
  }
  drag = null;
  if (e.pointerType !== "mouse") cardHold = null;
  if (e.pointerType === "touch") hover = null;
};
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", () => {
  drag = null;
  cardHold = null;
  hover = null;
});
canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  selected = null;
});
document.addEventListener(
  "touchstart",
  (e) => {
    if (nickForm.hidden || !nickForm.contains(e.target as Node)) e.preventDefault();
  },
  { passive: false },
);

window.addEventListener("keydown", (e) => {
  if (!nickForm.hidden && nickForm.contains(e.target as Node)) return;
  const k = e.key.toLowerCase();
  initAudio();
  if (k === "m") return void toggleMute();
  if (modal) {
    if (k === "enter" || k === " " || k === "escape") closeModal();
    return;
  }
  if (screen === "title" && (k === "enter" || k === " ")) return toLevels();
  if (k === "escape") {
    if (screen === "play" && selected) return void (selected = null);
    if (screen === "play" || screen === "paused") return togglePause();
    if (screen === "levels") return toTitle();
  }
  if (screen === "levels" && k === "i" && endlessOpen()) return startEndless();
  if (k === "p" && (screen === "play" || screen === "paused")) return togglePause();
  if (screen === "play") {
    const n = Number(k);
    if (n >= 1 && n <= sim.seeds.length + 1) selectCard(n - 1);
    if (k === "z") selectCard(sim.seeds.length);
  }
  if ((screen === "won" || screen === "lost") && (k === "enter" || k === " ") && overT > 0.8) buttons.find((b) => b.primary)?.on();
});

// ---------- loop ----------
let last = performance.now();
let acc = 0;
let fpsT = 0;
let fpsN = 0;
let fps = 60;
const STEP = 1 / 60;
function frame(now: number) {
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fpsT += dt;
  fpsN++;
  if (fpsT >= 1) {
    fps = fpsN / fpsT;
    fpsT = 0;
    fpsN = 0;
  }
  clock += dt;
  if (modal) modalT += dt;
  const frozen = !!modal && screen === "play";
  if ((screen === "play" || screen === "won" || screen === "lost" || demo) && !frozen) {
    if (screen !== "paused") {
      acc += dt * (screen === "play" ? speed : 1);
      let n = 0;
      while (acc >= STEP && n++ < 40) {
        sim.step(STEP);
        acc -= STEP;
        if (demo) demoBrain();
      }
      handleEvents();
    }
  }
  if (screen !== "paused" && !frozen) updateFx(dt);
  if (screen === "won" || screen === "lost") overT += dt;
  draw();
  requestAnimationFrame(frame);
}

function demoBrain() {
  // prende le gocce e ripianta quello che viene mangiato
  for (const d of sim.drops) if (d.landed) sim.collect(d.id);
  sim.water = 9999;
  if (sim.state !== "play" || sim.t > 300) newDemo();
}

function updateFx(dt: number) {
  shake = Math.max(0, shake - dt * 1.6);
  flashA = Math.max(0, flashA - dt * 2);
  waterBump = Math.max(0, waterBump - dt);
  if (banner) {
    banner.t += dt;
    if (banner.t > banner.dur) {
      banner = null;
    }
  }
  for (const p of parts) {
    p.life += dt;
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.kind === "smoke") (p.vx *= 0.96), (p.vy *= 0.96);
  }
  parts = parts.filter((p) => p.life < p.max);
  if (parts.length > 600) parts.splice(0, parts.length - 600);
  for (const c of corpses) {
    c.t += dt;
    if (c.how === "fire" && c.t > 0.6 && c.t - dt <= 0.6) burst(c.x, c.y, ["#222", "#444", "#666"], 14, 90, "ash", 60, -40, 4);
  }
  corpses = corpses.filter((c) => c.t < 1.3);
  for (const p of pops) (p.t += dt), (p.y -= 30 * dt);
  pops = pops.filter((p) => p.t < 1);
  for (const f of flyers) f.t += dt * 1.8;
  for (const f of flyers) if (f.t >= 1) waterBump = 0.25;
  flyers = flyers.filter((f) => f.t < 1);
  for (const f of fires) f.t += dt;
  fires = fires.filter((f) => f.t < 1.1);
  if (!demo && sim.lv.theme === "storm" && screen === "play") {
    nextBolt -= dt;
    if (nextBolt <= 0) {
      nextBolt = rand(9, 18);
      lightning = 1;
      if (!isMuted()) sfx.fire();
    }
  }
  lightning = Math.max(0, lightning - dt * 2.5);
}

// ---------- disegno ----------
const THEMES: Record<Theme, { sky: [string, string]; tint: string | null; sun: "sun" | "moon" | "low" | null }> = {
  day: { sky: ["#86ccf5", "#e0f6ff"], tint: null, sun: "sun" },
  noon: { sky: ["#5cb8f2", "#c8ecff"], tint: "#fff3dc", sun: "sun" },
  sunset: { sky: ["#f2795a", "#ffd59a"], tint: "#ffd4b0", sun: "low" },
  rain: { sky: ["#71839a", "#b5c2cf"], tint: "#b7c4d6", sun: null },
  fog: { sky: ["#1b2342", "#45507a"], tint: "#8290c8", sun: "moon" },
  storm: { sky: ["#120d2a", "#3a2a5e"], tint: "#857bc4", sun: "moon" },
};
const theme = () => (screen === "play" || screen === "paused" || screen === "won" || screen === "lost" ? sim.lv.theme : "day");

const bgCanvas = document.createElement("canvas");
let bgTheme: Theme | "" = "";
function drawBgCache() {
  const th = theme();
  if (!bgDirty && bgTheme === th && bgCanvas.width === canvas.width && bgCanvas.height === canvas.height) return;
  bgDirty = false;
  bgTheme = th;
  bgCanvas.width = canvas.width;
  bgCanvas.height = canvas.height;
  const c = bgCanvas.getContext("2d")!;
  c.setTransform(L.s, 0, 0, L.s, L.ox, L.oy);
  drawBackground(c, th);
}

function drawBackground(c: Ctx, th: Theme) {
  const T = THEMES[th];
  const lx = L.lawnX;
  const ly = L.lawnY;
  const big = 3000;
  // cielo
  const sky = c.createLinearGradient(0, ly - 200, 0, ly);
  sky.addColorStop(0, T.sky[0]);
  sky.addColorStop(1, T.sky[1]);
  c.fillStyle = sky;
  c.fillRect(-big, -big, big * 3, big + ly);
  if (T.sun === "sun") {
    ell(c, L.W - 120, ly - 160, 46, 46);
    c.fillStyle = "rgba(255,240,170,.5)";
    c.fill();
    ell(c, L.W - 120, ly - 160, 32, 32);
    c.fillStyle = "#ffe36b";
    c.fill();
  } else if (T.sun === "moon") {
    ell(c, L.W - 140, ly - 150, 30, 30);
    c.fillStyle = "#f4f0d8";
    c.fill();
    ell(c, L.W - 128, ly - 158, 26, 26);
    c.fillStyle = T.sky[0];
    c.fill();
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 197) % 1400) - 220;
      const sy = ly - 30 - ((i * 89) % 400);
      c.fillStyle = "rgba(255,255,230,.8)";
      c.fillRect(sx, sy, 2, 2);
    }
  } else if (T.sun === "low") {
    ell(c, 200, ly - 30, 70, 70);
    c.fillStyle = "rgba(255,220,120,.6)";
    c.fill();
  }
  // nuvole
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263) % 1300) - 150;
    const cy = ly - 60 - ((i * 71) % 200);
    c.fillStyle = th === "rain" || th === "storm" ? "rgba(80,90,110,.55)" : "rgba(255,255,255,.7)";
    for (const [dx, dy, r] of [
      [0, 0, 26],
      [26, -10, 30],
      [56, 0, 24],
      [28, 8, 24],
    ])
      ell(c, cx + dx, cy + dy, r, r * 0.8), c.fill();
  }
  const fond = art("fondale");
  if (!fond) {
    // siepe in fondo
    c.fillStyle = "#3f8a3a";
    c.fillRect(-big, ly - 40, big * 3, 40);
    for (let x = -400; x < L.W + 400; x += 34) {
      ell(c, x, ly - 40, 24, 20);
      c.fillStyle = (x / 34) % 2 ? "#4c9c42" : "#3f8a3a";
      c.fill();
    }
    // steccato
    for (let x = -400; x < L.W + 400; x += 26) {
      c.beginPath();
      c.moveTo(x, ly - 8);
      c.lineTo(x, ly - 44);
      c.lineTo(x + 8, ly - 52);
      c.lineTo(x + 16, ly - 44);
      c.lineTo(x + 16, ly - 8);
      c.closePath();
      fs(c, "#f3ead6", 2);
    }
    rr(c, -400, ly - 38, L.W + 800, 7, 2);
    fs(c, "#e2d6bc", 2);
  }
  // prato tutto intorno
  c.fillStyle = "#79bf4f";
  c.fillRect(-big, ly - 12, big * 3, big);
  if (fond) {
    // fondale dipinto (siepe, steccato, girasoli, casetta) ripetuto in orizzontale, base d'erba sotto il prato
    const fh = 210;
    const fw = (fh * fond.naturalWidth) / fond.naturalHeight;
    for (let x = lx - 120 - fw; x < L.W + 400; x += fw - 2) spr(c, "fondale", x, ly + 12, fh, 0, 1);
  }
  // sentiero di ghiaia a destra
  const ex = lx + LAWN_W + 8;
  c.fillStyle = "#cdbb98";
  c.fillRect(ex, ly - 12, big, LAWN_H + 24);
  for (let i = 0; i < 70; i++) {
    const gx = ex + 6 + ((i * 37) % 120);
    const gy = ly + ((i * 53) % LAWN_H);
    ell(c, gx, gy, 3 + (i % 3), 2 + (i % 2));
    c.fillStyle = i % 2 ? "#b4a17c" : "#e2d3b2";
    c.fill();
  }
  // aiuole: una fila di terra per fila del prato
  for (let r = 0; r < ROWS; r++) {
    const y = ly + r * TH;
    rr(c, lx - 6, y + 5, LAWN_W + 12, TH - 10, 14);
    fs(c, "#8a5a36", 3);
    for (let col = 0; col < COLS; col++) {
      if ((r + col) % 2) {
        c.fillStyle = "rgba(255,230,190,.07)";
        c.fillRect(lx + col * TW, y + 8, TW, TH - 16);
      }
    }
    // solchi
    c.strokeStyle = "rgba(60,30,10,.35)";
    c.lineWidth = 2;
    for (const k of [0.32, 0.56, 0.8]) {
      c.beginPath();
      c.moveTo(lx + 4, y + TH * k);
      for (let xx = 0; xx <= LAWN_W; xx += 40) c.lineTo(lx + xx, y + TH * k + Math.sin(xx * 0.08 + r) * 1.5);
      c.stroke();
    }
    for (let i = 0; i < 14; i++) {
      ell(c, lx + ((i * 61 + r * 29) % LAWN_W), y + 14 + ((i * 23) % (TH - 28)), 2.5, 1.8);
      c.fillStyle = "rgba(255,220,180,.25)";
      c.fill();
    }
    if (th === "rain" || th === "storm") {
      for (let i = 0; i < 3; i++) {
        ell(c, lx + 80 + ((i * 251 + r * 97) % (LAWN_W - 160)), y + TH * 0.62, 26, 6);
        c.fillStyle = "rgba(150,190,230,.45)";
        c.fill();
      }
    }
  }
  // casetta degli attrezzi a sinistra
  const hx = lx - 70;
  c.fillStyle = "#b8794a";
  c.fillRect(-big, ly - 90, big + hx, LAWN_H + 200);
  c.strokeStyle = "rgba(60,30,10,.4)";
  c.lineWidth = 2;
  for (let x = hx - 22; x > -400; x -= 22) {
    c.beginPath();
    c.moveTo(x, ly - 90);
    c.lineTo(x, ly + LAWN_H + 110);
    c.stroke();
  }
  c.fillStyle = "#8e5530";
  c.fillRect(hx - 8, ly - 90, 10, LAWN_H + 200);
  // tetto
  c.beginPath();
  c.moveTo(-big, ly - 70);
  c.lineTo(hx + 22, ly - 70);
  c.lineTo(hx - 30, ly - 140);
  c.lineTo(-big, ly - 140);
  c.closePath();
  fs(c, "#c0453a", 3);
  // finestra e porta
  rr(c, hx - 80, ly + 20, 50, 46, 6);
  fs(c, "#ffe7a8", 3);
  c.beginPath();
  c.moveTo(hx - 55, ly + 20);
  c.lineTo(hx - 55, ly + 66);
  c.moveTo(hx - 80, ly + 43);
  c.lineTo(hx - 30, ly + 43);
  c.lineWidth = 3;
  c.strokeStyle = OUT;
  c.stroke();
  rr(c, hx - 84, ly + 210, 58, 120, 6);
  fs(c, "#7a4526", 3);
  ell(c, hx - 36, ly + 272, 4, 4);
  fs(c, "#e8c54a", 2);
  // tubo che porta l'acqua agli irrigatori
  c.lineCap = "round";
  for (let r = 0; r < ROWS; r++) {
    const y = ly + rowY(r) + 16;
    c.beginPath();
    c.moveTo(hx, ly + rowY(Math.min(r, 2)) + 16);
    c.bezierCurveTo(hx + 10, y, hx + 20, y, lx - 40, y);
    c.lineWidth = 8;
    c.strokeStyle = OUT;
    c.stroke();
    c.lineWidth = 5;
    c.strokeStyle = "#3f9f36";
    c.stroke();
  }
  // avvolgitubo
  ell(c, hx + 2, ly + rowY(2) + 16, 18, 18);
  fs(c, "#d8362f", 3);
  ell(c, hx + 2, ly + rowY(2) + 16, 7, 7);
  fs(c, "#3f9f36", 2);
}

// colpo di bianco su chi viene colpito: si disegna su un foglio a parte e si colora sopra
const scratch = document.createElement("canvas");
const sctx = scratch.getContext("2d")!;
function drawFlashed(x: number, y: number, a: number, fn: (c: Ctx) => void) {
  const B = 300;
  const px = Math.ceil(B * L.s);
  if (scratch.width !== px) scratch.width = scratch.height = px;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.globalCompositeOperation = "source-over";
  sctx.clearRect(0, 0, px, px);
  sctx.setTransform(L.s, 0, 0, L.s, (B / 2 - x) * L.s, (B * 0.72 - y) * L.s);
  fn(sctx);
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.globalCompositeOperation = "source-atop";
  sctx.fillStyle = `rgba(255,255,255,${a})`;
  sctx.fillRect(0, 0, px, px);
  ctx.drawImage(scratch, x - B / 2, y - B * 0.72, B, B);
}
function drawTinted(x: number, y: number, color: string, fn: (c: Ctx) => void) {
  const B = 300;
  const px = Math.ceil(B * L.s);
  if (scratch.width !== px) scratch.width = scratch.height = px;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.globalCompositeOperation = "source-over";
  sctx.clearRect(0, 0, px, px);
  sctx.setTransform(L.s, 0, 0, L.s, (B / 2 - x) * L.s, (B * 0.72 - y) * L.s);
  fn(sctx);
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.globalCompositeOperation = "source-atop";
  sctx.fillStyle = color;
  sctx.fillRect(0, 0, px, px);
  ctx.drawImage(scratch, x - B / 2, y - B * 0.72, B, B);
}

function text(str: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", outline = 0, font = FONT) {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  if (outline) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = OUT;
    ctx.lineJoin = "round";
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function wrap(str: string, maxW: number, size: number, font = BODY): string[] {
  ctx.font = `${size}px ${font}`;
  const out: string[] = [];
  let line = "";
  for (const w of str.split(" ")) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function setLogical() {
  ctx.setTransform(L.s, 0, 0, L.s, L.ox, L.oy);
}

function draw() {
  drawBgCache();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  const sx = shake > 0 ? (rnd() - 0.5) * shake * 18 * L.s : 0;
  const sy = shake > 0 ? (rnd() - 0.5) * shake * 18 * L.s : 0;
  ctx.drawImage(bgCanvas, sx, sy);
  ctx.setTransform(L.s, 0, 0, L.s, L.ox + sx, L.oy + sy);
  ctx.save();
  ctx.translate(L.lawnX, L.lawnY);
  drawWorld();
  ctx.restore();
  // tinta del momento della giornata, poi la luce che resta viva
  const T = THEMES[theme()];
  if (T.tint) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = T.tint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
    ctx.setTransform(L.s, 0, 0, L.s, L.ox + sx, L.oy + sy);
  }
  ctx.save();
  ctx.translate(L.lawnX, L.lawnY);
  drawLights();
  drawWeather();
  drawWorldTop();
  ctx.restore();
  if (lightning > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(230,230,255,${lightning * 0.45})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  setLogical();
  buttons = [];
  if (screen === "play" || screen === "paused" || screen === "won" || screen === "lost") drawHud();
  if (screen === "title") drawTitle();
  if (screen === "levels") drawLevels();
  if (screen === "paused") drawPause();
  if (screen === "won" || screen === "lost") drawEnd();
  drawModal();
  if (isTouch && window.innerHeight > window.innerWidth * 1.1 && screen !== "title") {
    rr(ctx, L.W / 2 - 230, L.H - 70, 460, 44, 22);
    ctx.fillStyle = "rgba(30,20,10,.8)";
    ctx.fill();
    text("Gira il telefono in orizzontale", L.W / 2, L.H - 47, 24, "#ffe45c");
  }
  if (location.hostname === "localhost" && new URLSearchParams(location.search).has("fps")) text(`${Math.round(fps)} fps`, 8, L.H - 12, 14, "#fff", "left", 3);
}

function drawWorld() {
  const t = clock;
  // irrigatori
  for (const sp of sim.sprinklers) {
    if (sp.state === "run") continue;
    drawSprinkler(ctx, -40, rowY(sp.row) + 6, sp.state, t);
  }
  // fantasma dell'ortaggio sulla casella
  if (screen === "play" && selected && hover) {
    const tl = tileAt(hover.x, hover.y);
    if (tl) {
      const ok = selected === "zappa" ? !!sim.grid[tl.r][tl.c] : !sim.grid[tl.r][tl.c];
      ctx.fillStyle = ok ? "rgba(255,255,255,.18)" : "rgba(255,60,60,.18)";
      ctx.fillRect(tl.c * TW + 2, tl.r * TH + 6, TW - 4, TH - 12);
      if (ok && selected !== "zappa") {
        ctx.globalAlpha = 0.45;
        drawVeg(ctx, selected, colX(tl.c), rowY(tl.r), t);
        ctx.globalAlpha = 1;
      }
    }
  }
  // per fila: ortaggi, gnomi, colpi
  for (let r = 0; r < ROWS; r++) {
    for (const p of sim.plants) {
      if (p.row !== r) continue;
      const pose = { kick: p.kick, hp: p.hp / p.maxHp, bitten: p.bitten, t: p.t, uid: p.uid };
      const born = clamp((sim.t - p.born) / 0.25, 0, 1);
      if (born < 1) {
        ctx.save();
        ctx.translate(p.x, p.y + 28);
        const k = 1 + Math.sin(born * Math.PI) * 0.25;
        ctx.scale(born * k, (0.4 + born * 0.6) * k);
        ctx.translate(-p.x, -p.y - 28);
        drawVeg(ctx, p.kind, p.x, p.y, t, pose);
        ctx.restore();
      } else if (p.flash > 0) drawFlashed(p.x, p.y, 0.55, (c) => drawVeg(c, p.kind, p.x, p.y, t, pose));
      else drawVeg(ctx, p.kind, p.x, p.y, t, pose);
    }
    for (const c of corpses) if (Math.round((c.y - TH / 2) / TH) === r) drawCorpse(c);
    const gs = sim.gnomes.filter((g) => Math.round((g.y - TH / 2) / TH) === r).sort((a, b) => b.x - a.x);
    for (const g of gs) {
      if (g.x > LAWN_W + 140) continue;
      if (g.flash > 0) drawFlashed(g.x, g.y, 0.6, (c) => drawGnome(c, g, g.x, g.y, t));
      else drawGnome(ctx, g, g.x, g.y, t);
    }
    for (const s of sim.shots) if (s.row === r && s.kind !== "cabbage") drawShot(s.kind, s.x, s.y, s.spin);
  }
}

function drawCorpse(c: Corpse) {
  const k = clamp(c.t / 0.5, 0, 1);
  const fade = clamp(1 - (c.t - 0.7) / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  if (c.how === "fire") {
    ctx.globalAlpha = c.t < 0.6 ? 1 : fade;
    drawTinted(c.x, c.y, "rgba(30,24,20,.92)", (cc) => drawGnome(cc, c.pose, c.x, c.y, 0));
  } else if (c.how === "water") {
    ctx.translate(c.x + k * 60, c.y + 30);
    ctx.rotate(k * 2.4);
    ctx.translate(-c.x, -c.y - 30);
    drawGnome(ctx, c.pose, c.x, c.y, 0);
  } else {
    ctx.translate(c.x + 12, c.y + 30);
    ctx.rotate(ease(k) * 1.45);
    ctx.translate(-c.x - 12, -c.y - 30);
    drawGnome(ctx, c.pose, c.x, c.y, 0);
  }
  ctx.restore();
}

function drawShot(kind: string, x: number, y: number, spin: number) {
  if (kind === "dart" && spr(ctx, "dardo", x, y, 15, 0.5, 0.5)) return;
  if (kind === "ice" && spr(ctx, "ghiaccio", x, y, 16, 0.5, 0.5)) return;
  if (kind !== "dart" && kind !== "ice" && art("palla")) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    spr(ctx, "palla", 0, 0, 22, 0.5, 0.5);
    ctx.restore();
    return;
  }
  if (kind === "dart") {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -5);
    ctx.lineTo(-6, 5);
    ctx.closePath();
    fs(ctx, "#f28a1e", 2);
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-13, -5);
    ctx.moveTo(-6, 0);
    ctx.lineTo(-13, 4);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#4cbb3e";
    ctx.stroke();
    ctx.restore();
  } else if (kind === "ice") {
    ell(ctx, x, y, 8, 8);
    fs(ctx, "#c8f3ff", 2);
    ell(ctx, x, y, 5, 5);
    ctx.fillStyle = "#7fd06e";
    ctx.fill();
    ell(ctx, x - 2, y - 2, 2, 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
  } else {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    ell(ctx, 0, 0, 10, 9);
    fs(ctx, "#a6e07c", 2.4);
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0.2, 2.6);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#5ea844";
    ctx.stroke();
    ctx.restore();
  }
}

function drawLights() {
  const th = theme();
  if (th !== "fog" && th !== "storm" && th !== "sunset") return;
  ctx.globalCompositeOperation = "lighter";
  for (const g of sim.gnomes) {
    if (g.x > LAWN_W + 140) continue;
    const big = g.kind === "gnomone" ? 1.4 : g.kind === "re" ? 1.8 : 1;
    const ex = g.x - 5 * big;
    const ey = g.y + 30 - (16 + 37) * big;
    const gr = ctx.createRadialGradient(ex, ey, 0, ex, ey, 14 * big);
    gr.addColorStop(0, "rgba(255,230,90,.4)");
    gr.addColorStop(1, "rgba(255,230,90,0)");
    ctx.fillStyle = gr;
    ctx.fillRect(ex - 14 * big, ey - 14 * big, 28 * big, 28 * big);
  }
  ctx.globalCompositeOperation = "source-over";
}

function drawWeather() {
  const th = theme();
  if (th === "rain" || th === "storm") {
    ctx.strokeStyle = "rgba(200,220,255,.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 137.3 + clock * 220) % (L.W + 200)) - L.lawnX - 100;
      const y = ((i * 71.7 + clock * 700) % (L.H + 100)) - L.lawnY - 50;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 16);
    }
    ctx.stroke();
  }
  if (th === "fog") {
    for (let i = 0; i < 9; i++) {
      const x = 380 + ((i * 97 + clock * 9 * (i % 2 ? 1 : -1)) % 420 + 420) % 420;
      const y = (i % 5) * TH + 40;
      const gr = ctx.createRadialGradient(x, y, 10, x, y, 150);
      gr.addColorStop(0, "rgba(200,210,235,.55)");
      gr.addColorStop(1, "rgba(200,210,235,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(x - 150, y - 150, 300, 300);
    }
  }
}

function drawWorldTop() {
  const t = clock;
  // fuoco del peperoncino
  for (const f of fires) {
    const k = f.t / 1.1;
    const y = rowY(f.row);
    ctx.save();
    ctx.globalAlpha = 1 - k * k;
    for (let i = 0; i < 26; i++) {
      const x = (i / 25) * (LAWN_W + 40) - 10;
      const h = 40 + Math.sin(i * 1.7 + t * 30) * 12 + (1 - k) * 30;
      ctx.beginPath();
      ctx.moveTo(x - 18, y + 30);
      ctx.quadraticCurveTo(x - 10, y + 30 - h * 0.6, x, y + 30 - h);
      ctx.quadraticCurveTo(x + 10, y + 30 - h * 0.6, x + 18, y + 30);
      ctx.fillStyle = i % 2 ? "#ff8a2a" : "#ffd04a";
      ctx.fill();
    }
    ctx.restore();
  }
  // getti degli irrigatori
  for (const sp of sim.sprinklers) {
    if (sp.state !== "run") continue;
    const y = rowY(sp.row);
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const a = t * 18 + i * 0.45;
      ell(ctx, sp.x + Math.cos(a) * 26, y + Math.sin(a) * 26, 7, 4, a);
      ctx.fillStyle = i % 2 ? "rgba(140,220,255,.85)" : "rgba(255,255,255,.85)";
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#8fe3ff";
    ctx.fillRect(-40, y - 6, sp.x + 40, 12);
    ctx.restore();
    drawSprinkler(ctx, sp.x, y + 6, "run", t);
  }
  // cavoli in volo
  for (const s of sim.shots) if (s.kind === "cabbage") (shadow(ctx, s.x, rowY(s.row) + 28, 8, 0.15), drawShot("cabbage", s.x, s.y, s.spin));
  // particelle
  for (const p of parts) {
    const a = 1 - p.life / p.max;
    ctx.globalAlpha = Math.min(1, a * 1.5);
    ctx.fillStyle = p.color;
    if (p.kind === "leaf" || p.kind === "shard") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.kind === "leaf") ell(ctx, 0, 0, p.r * 1.4, p.r * 0.7);
      else (ctx.beginPath(), ctx.moveTo(-p.r, -p.r * 0.6), ctx.lineTo(p.r, -p.r * 0.2), ctx.lineTo(-p.r * 0.2, p.r));
      ctx.fill();
      ctx.restore();
    } else if (p.kind === "star") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr2 = i % 2 ? p.r * 0.45 : p.r;
        ctx.lineTo(Math.cos((i / 10) * Math.PI * 2) * rr2, Math.sin((i / 10) * Math.PI * 2) * rr2);
      }
      ctx.fill();
      ctx.restore();
    } else {
      ell(ctx, p.x, p.y, p.r * (p.kind === "smoke" || p.kind === "ash" ? 1 + p.life * 2 : 1), p.r * (p.kind === "drop" ? 1.2 : 1));
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // gocce
  for (const d of sim.drops) {
    const a = d.landed && d.life < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(d.life * 8)) : 1;
    if (d.landed) shadow(ctx, d.x, d.y + 16, 10, 0.18);
    drawDrop(ctx, d.x, d.y, 13, t + d.id, a);
  }
  for (const p of pops) {
    ctx.globalAlpha = 1 - p.t;
    text(p.text, p.x, p.y, 20, p.color, "center", 4);
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD ----------
function panel(r: Rect, fill = "#f6e7c4", rad = 12) {
  rr(ctx, r.x, r.y + 4, r.w, r.h, rad);
  ctx.fillStyle = "rgba(40,20,5,.35)";
  ctx.fill();
  rr(ctx, r.x, r.y, r.w, r.h, rad);
  fs(ctx, fill, 3);
}
function woodBoard(r: Rect) {
  rr(ctx, r.x, r.y + 5, r.w, r.h, 14);
  ctx.fillStyle = "rgba(30,15,5,.35)";
  ctx.fill();
  rr(ctx, r.x, r.y, r.w, r.h, 14);
  fs(ctx, "#a86b3c", 3);
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "rgba(70,35,10,.35)";
  ctx.lineWidth = 2;
  for (let y = r.y + 22; y < r.y + r.h; y += 26) {
    ctx.beginPath();
    ctx.moveTo(r.x, y);
    ctx.lineTo(r.x + r.w, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud() {
  const t = clock;
  // pannello dell'acqua
  const w = L.water;
  panel(w, "#e7f6ff");
  const bump = 1 + waterBump * 0.3;
  if (L.wide) {
    drawCan(ctx, w.x + 26, w.y + w.h / 2, 0.75 * bump);
    text(String(sim.water), w.x + 70, w.y + w.h / 2 + 1, 24 * bump, waterBump > 0.3 && sim.water < 50 ? "#e33" : "#1f5f8f", "center");
  } else {
    drawCan(ctx, w.x + w.w / 2, w.y + 34, 0.95 * bump);
    text(String(sim.water), w.x + w.w / 2, w.y + 72, 28 * bump, "#1f5f8f", "center");
  }
  // bustine
  const n = sim.seeds.length + 1;
  for (let i = 0; i < n; i++) drawCard(L.cards[i], cardId(i), i, t);
  // pausa e audio
  for (const [r, kind] of [
    [L.pause, "pause"],
    [L.mute, "mute"],
  ] as const) {
    panel(r, "#f6e7c4", 10);
    ctx.fillStyle = OUT;
    if (kind === "pause") {
      ctx.fillRect(r.x + r.w * 0.33, r.y + r.h * 0.28, r.w * 0.12, r.h * 0.44);
      ctx.fillRect(r.x + r.w * 0.55, r.y + r.h * 0.28, r.w * 0.12, r.h * 0.44);
    } else {
      const cx = r.x + r.w * 0.42;
      const cy = r.y + r.h / 2;
      const u = r.w / 46;
      ctx.beginPath();
      ctx.moveTo(cx - 10 * u, cy - 5 * u);
      ctx.lineTo(cx - 4 * u, cy - 5 * u);
      ctx.lineTo(cx + 4 * u, cy - 12 * u);
      ctx.lineTo(cx + 4 * u, cy + 12 * u);
      ctx.lineTo(cx - 4 * u, cy + 5 * u);
      ctx.lineTo(cx - 10 * u, cy + 5 * u);
      ctx.fill();
      ctx.lineWidth = 2.5 * u;
      ctx.strokeStyle = OUT;
      if (isMuted()) {
        ctx.beginPath();
        ctx.moveTo(cx + 9 * u, cy - 6 * u);
        ctx.lineTo(cx + 19 * u, cy + 6 * u);
        ctx.moveTo(cx + 19 * u, cy - 6 * u);
        ctx.lineTo(cx + 9 * u, cy + 6 * u);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx + 6 * u, cy, 7 * u, -0.9, 0.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 6 * u, cy, 13 * u, -0.9, 0.9);
        ctx.stroke();
      }
    }
  }
  // avanzamento con le bandierine delle orde (nell'Assedio infinito: l'ondata e il record)
  if (sim.endless) drawEndlessBar();
  else drawProgress();
  drawHints(t);
}

function drawEndlessBar() {
  const p = L.prog;
  const label = `Ondata ${Math.max(1, sim.wave)}`;
  const rec = `record ${save.endless}`;
  if (L.wide) {
    text(label, p.x + p.w, p.y + 10, 22, "#fff6dc", "right", 5);
    text(rec, p.x + p.w - 112, p.y + 11, 15, "#ffe45c", "right", 4);
  } else {
    text(`${ENDLESS.name}`, L.lawnX, p.y + p.h / 2, 20, "#fff6dc", "left", 5);
    text(label, p.x + p.w, p.y + p.h / 2, 26, "#fff6dc", "right", 6);
    text(rec, p.x + p.w - 130, p.y + p.h / 2 + 1, 17, "#ffe45c", "right", 4);
  }
}

function drawProgress() {
  const p = L.prog;
  const lv = sim.lv;
  if (!L.wide) text(`${sim.li + 1}. ${lv.name}`, L.lawnX, p.y + p.h / 2, 20, "#fff6dc", "left", 5);
  rr(ctx, p.x, p.y, p.w, p.h, p.h / 2);
  fs(ctx, "#3a2a1a", 2.5);
  const k = sim.progress();
  if (k > 0) {
    rr(ctx, p.x + p.w * (1 - k), p.y + 2, p.w * k, p.h - 4, (p.h - 4) / 2);
    ctx.fillStyle = "#8fd16a";
    ctx.fill();
  }
  for (const b of lv.big) {
    const fx = p.x + p.w * (1 - (b - 1) / (lv.waves - 1));
    ctx.beginPath();
    ctx.moveTo(fx, p.y + p.h);
    ctx.lineTo(fx, p.y - p.h * 0.7);
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fx, p.y - p.h * 0.7);
    ctx.lineTo(fx + 12, p.y - p.h * 0.45);
    ctx.lineTo(fx, p.y - p.h * 0.2);
    fs(ctx, sim.wave >= b ? "#8fd16a" : "#e3271e", 2);
  }
  // testa di gnomo sulla barra
  const hx = p.x + p.w * (1 - k);
  ell(ctx, hx, p.y + p.h / 2, p.h * 0.55, p.h * 0.55);
  fs(ctx, "#a9c49a", 2);
  ctx.beginPath();
  ctx.moveTo(hx - p.h * 0.55, p.y + p.h * 0.4);
  ctx.lineTo(hx + 2, p.y - p.h * 0.6);
  ctx.lineTo(hx + p.h * 0.55, p.y + p.h * 0.4);
  fs(ctx, "#d8362f", 2);
}

function drawHints(t: number) {
  // aiuti del primo livello
  if (sim.li === 0 && !sim.endless && screen === "play" && !modal) {
    let hint = "";
    if (!tutorial.planted) hint = selected ? "Ora tocca una casella dell'orto" : "Scegli la Carota e piantala nell'orto";
    else if (!tutorial.collected && sim.drops.length) hint = "Tocca le gocce d'acqua per raccoglierle";
    else if (sim.t < 60 && sim.plants.length < 4) hint = "Il Ravanello fa gocce: più acqua, più ortaggi";
    if (hint) {
      const hy = L.lawnY + LAWN_H - 22;
      ctx.font = `20px ${FONT}`;
      const tw = ctx.measureText(hint).width + 36;
      rr(ctx, L.lawnX + LAWN_W / 2 - tw / 2, hy - 18, tw, 36, 18);
      ctx.fillStyle = "rgba(30,20,10,.75)";
      ctx.fill();
      text(hint, L.lawnX + LAWN_W / 2, hy + 1, 20, "#fff6dc");
      if (!tutorial.planted && !selected) {
        const c = L.cards[0];
        const bob = Math.sin(t * 6) * 6;
        drawArrow(L.wide ? c.x + c.w + 18 + bob : c.x + c.w / 2, L.wide ? c.y + c.h / 2 : c.y + c.h + 18 + bob, L.wide ? -Math.PI / 2 : 0);
      }
    }
  }
  // freccia sulla bustina dell'ortaggio appena presentato
  if (pointVeg && screen === "play" && !modal) {
    const i = sim.seeds.findIndex((s) => s.id === pointVeg);
    const c = L.cards[i];
    if (c) {
      const bob = Math.sin(t * 6) * 6;
      drawArrow(L.wide ? c.x + c.w + 18 + bob : c.x + c.w / 2, L.wide ? c.y + c.h / 2 : c.y + c.h + 18 + bob, L.wide ? -Math.PI / 2 : 0);
    }
  }
  // trascinamento: l'ortaggio segue il dito
  if (drag && drag.moved && selected && selected !== "zappa" && hover) {
    ctx.globalAlpha = 0.85;
    drawVeg(ctx, selected, hover.x, hover.y - (isTouch ? 40 : 10), t);
    ctx.globalAlpha = 1;
  } else if (selected === "zappa" && hover && !isTouch) drawHoe(ctx, hover.x + 10, hover.y - 10, 0.8);
  // striscione
  if (banner) {
    const b = banner;
    const kIn = ease(b.t / 0.35);
    const kOut = clamp((b.dur - b.t) / 0.35, 0, 1);
    const sc = kIn * kOut;
    ctx.save();
    ctx.translate(L.lawnX + LAWN_W / 2, L.lawnY + LAWN_H * 0.42);
    ctx.scale(0.6 + sc * 0.4, 0.6 + sc * 0.4);
    ctx.globalAlpha = sc;
    text(b.text, 0, 0, L.wide ? 50 : 56, b.color, "center", 10);
    if (b.sub) {
      const lines = wrap(b.sub, 600, 22, FONT);
      lines.forEach((ln, i) => text(ln, 0, 46 + i * 26, 22, "#fff6dc", "center", 6));
    }
    ctx.restore();
  }
  // sopra a tutto: la scheda della bustina tenuta premuta
  if (cardHold && screen === "play" && !modal && clock - cardHold.t0 > (isTouch ? 0.3 : 0.45)) drawCardInfo(cardHold.i);
}

// scheda della bustina tenuta premuta: nome, costo, ricarica, cosa fa e un consiglio
function drawCardInfo(i: number) {
  const c = L.cards[i];
  if (!c) return;
  const id = cardId(i);
  const w = 330;
  const title = id === "zappa" ? "Zappa" : VEG[id].name;
  const desc = id === "zappa" ? "Toglie un ortaggio dall'orto per fare spazio. L'acqua spesa non torna." : VEG[id].desc;
  const tip = id === "zappa" ? "" : VEG_TIP[id];
  const dl = wrap(desc, w - 32, 17);
  const tl = tip ? wrap(tip, w - 44, 16) : [];
  const h = 58 + dl.length * 21 + (tl.length ? 16 + tl.length * 20 : 0) + 14;
  const x = L.wide ? c.x + c.w + 14 : clamp(c.x + c.w / 2 - w / 2, 8, L.W - w - 8);
  const y = L.wide ? clamp(c.y + c.h / 2 - h / 2, 4, L.H - h - 4) : c.y + c.h + 14;
  rr(ctx, x, y + 4, w, h, 14);
  ctx.fillStyle = "rgba(30,15,5,.4)";
  ctx.fill();
  rr(ctx, x, y, w, h, 14);
  fs(ctx, "#fffaf0", 3);
  text(fit(title, w - 32, 22), x + 16, y + 22, 22, INK, "left");
  if (id !== "zappa") text(`${VEG[id].cost} gocce · ricarica ${VEG[id].cd} s`, x + 16, y + 44, 15, "#1f5f8f", "left", 0, BODY);
  let ty = y + 68;
  for (const ln of dl) (text(ln, x + 16, ty, 17, "#4a3a2a", "left", 0, BODY), (ty += 21));
  if (tl.length) {
    rr(ctx, x + 10, ty - 8, w - 20, tl.length * 20 + 12, 8);
    ctx.fillStyle = "#e6f4d6";
    ctx.fill();
    for (const ln of tl) (text(ln, x + 22, ty + 6, 16, "#3f6e2e", "left", 0, BODY), (ty += 20));
  }
}

// ---------- schede che fermano il gioco ----------
function modalContent(m: Modal): { kicker: string; kColor: string; title: string; lines: string[]; tip?: string; art: (x: number, y: number) => void; btn: string } {
  const hold = isTouch ? "Tieni premuta una bustina per leggere cosa fa." : "Resta col mouse su una bustina per leggere cosa fa.";
  switch (m.k) {
    case "howto": {
      const last = m.page === HOWTO_PAGES - 1;
      const btn = last ? (screen === "play" ? "Gioca!" : "Ho capito") : "Avanti ›";
      const kicker = `Come si gioca · ${m.page + 1} di ${HOWTO_PAGES}`;
      if (m.page === 0)
        return {
          kicker,
          kColor: "#1f5f8f",
          title: "L'acqua è tutto",
          lines: ["Tocca le gocce che cadono dal cielo e quelle spruzzate dai Ravanelli.", "Ogni ortaggio costa acqua: il numero blu sulla sua bustina."],
          tip: "All'inizio pianta tanti Ravanelli: più acqua, più ortaggi.",
          art: (x, y) => {
            drawCan(ctx, x, y + 10, 2.2);
            drawDrop(ctx, x - 60, y - 70, 16, clock);
            drawDrop(ctx, x + 55, y - 90, 13, clock + 1);
            drawDrop(ctx, x + 70, y - 30, 11, clock + 2);
          },
          btn,
        };
      if (m.page === 1)
        return {
          kicker,
          kColor: "#1f5f8f",
          title: "Pianta sulle file",
          lines: ["Scegli una bustina, poi tocca una casella dell'orto (o trascinala lì).", "Ogni ortaggio difende solo la sua fila: guarda da dove arrivano gli gnomi."],
          tip: hold,
          art: (x, y) => {
            shadow(ctx, x - 45, y + 58, 34);
            drawVeg(ctx, "carota", x - 45, y + 30, clock);
            shadow(ctx, x + 50, y + 58, 30);
            drawVeg(ctx, "ravanello", x + 50, y + 30, clock + 1);
            drawShot("dart", x + 20, y - 20, 0);
          },
          btn,
        };
      return {
        kicker,
        kColor: "#1f5f8f",
        title: "Non farli entrare",
        lines: ["Gli gnomi entrano da destra e si mangiano gli ortaggi.", "Se uno arriva in fondo, l'irrigatore pulisce la fila. Ma solo una volta: il secondo entra e hai perso."],
        tip: "Reggi tutte le ondate e l'orto è salvo.",
        art: (x, y) => {
          drawSprinkler(ctx, x - 60, y + 30, "ready", clock);
          drawGnome(ctx, { kind: "base", phase: clock * 1.2, state: "walk", st: 0, armor: 0, maxArmor: 0, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 3 }, x + 45, y + 20, clock);
        },
        btn,
      };
    }
    case "veg": {
      const v = VEG[m.id];
      return {
        kicker: "Nuovo ortaggio!",
        kColor: "#3f8a3a",
        title: v.name,
        lines: [v.desc, `Costa ${v.cost} gocce, la bustina si ricarica in ${v.cd} secondi.`],
        tip: VEG_TIP[m.id],
        art: (x, y) => {
          shadow(ctx, x, y + 62, 44);
          ctx.save();
          ctx.translate(x, y + 30);
          ctx.scale(1.5, 1.5);
          drawVeg(ctx, m.id, 0, -10, clock);
          ctx.restore();
        },
        btn: "Ho capito",
      };
    }
    case "gnome": {
      const g = GNOME[m.id];
      return {
        kicker: "Nuovo nemico!",
        kColor: "#d8362f",
        title: g.name,
        lines: [g.desc],
        tip: `Come batterlo: ${GNOME_TIP[m.id]}`,
        art: (x, y) => {
          const sc = m.id === "re" ? 0.8 : m.id === "gnomone" ? 1 : 1.35;
          shadow(ctx, x, y + 70, 46);
          ctx.save();
          ctx.translate(x, y + 60);
          ctx.scale(sc, sc);
          drawGnome(ctx, { kind: m.id, phase: clock * 1.2, state: "walk", st: 0, armor: 1, maxArmor: 1, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 5 }, 0, -40, clock);
          ctx.restore();
        },
        btn: "Ho capito",
      };
    }
    case "endless":
      return {
        kicker: "Nuova modalità",
        kColor: "#c0571a",
        title: ENDLESS.name,
        lines: ["Le ondate non finiscono mai e diventano sempre più forti.", "Ogni 5 ondate un'orda, ogni 20 il Re degli Gnomi. Hai gli ortaggi che hai sbloccato."],
        tip: "In classifica conta quante ondate reggi.",
        art: (x, y) => {
          ctx.save();
          ctx.translate(x - 30, y + 60);
          ctx.scale(0.7, 0.7);
          drawGnome(ctx, { kind: "re", phase: clock, state: "walk", st: 0, armor: 0, maxArmor: 0, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 6 }, 0, -40, clock);
          ctx.restore();
          drawGnome(ctx, { kind: "vaso", phase: clock * 1.3, state: "walk", st: 0, armor: 1, maxArmor: 1, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 7 }, x + 60, y + 30, clock);
        },
        btn: "Via!",
      };
  }
}

function drawModal() {
  if (!modal) return;
  const k = ease(modalT / 0.3);
  ctx.fillStyle = `rgba(20,15,10,${0.6 * k})`;
  ctx.fillRect(-2000, -2000, 6000, 6000);
  const c = modalContent(modal);
  const w = 760;
  const h = L.wide ? 420 : 470;
  const r = { x: L.W / 2 - w / 2, y: (L.H - h) / 2 + (1 - k) * 30, w, h };
  ctx.globalAlpha = k;
  woodBoard(r);
  const inner = { x: r.x + 14, y: r.y + 14, w: r.w - 28, h: r.h - 28 };
  rr(ctx, inner.x, inner.y, inner.w, inner.h, 12);
  fs(ctx, "#f6e7c4", 3);
  // a sinistra il disegno, a destra le parole
  const ax = inner.x + 130;
  const ay = inner.y + inner.h / 2 - 30;
  ell(ctx, ax, ay + 10, 112, 112);
  ctx.fillStyle = "#e6dcc0";
  ctx.fill();
  c.art(ax, ay);
  const tx = inner.x + 270;
  const tw = inner.x + inner.w - tx - 22;
  let y = inner.y + 40;
  text(c.kicker, tx, y, 19, c.kColor, "left");
  y += 40;
  text(c.title, tx, y, fitSize(c.title, tw, 40), INK, "left", 0);
  y += 42;
  for (const line of c.lines)
    for (const ln of wrap(line, tw, 20)) {
      text(ln, tx, y, 20, "#4a3a2a", "left", 0, BODY);
      y += 26;
    }
  if (c.tip) {
    const tl = wrap(c.tip, tw - 28, 19);
    y += 6;
    rr(ctx, tx - 4, y - 18, tw + 8, tl.length * 25 + 16, 10);
    ctx.fillStyle = modal.k === "gnome" ? "#fde3d6" : "#e6f4d6";
    ctx.fill();
    for (const ln of tl) {
      text(ln, tx + 10, y + 1, 19, modal.k === "gnome" ? "#a0331f" : "#3f6e2e", "left", 0, BODY);
      y += 25;
    }
  }
  // bottone (si chiude toccando ovunque) e pallini delle pagine
  const bw = 220;
  const br = { x: inner.x + inner.w - bw - 18, y: inner.y + inner.h - 66, w: bw, h: 52 };
  rr(ctx, br.x, br.y + 5, br.w, br.h, 14);
  ctx.fillStyle = "rgba(30,15,5,.4)";
  ctx.fill();
  rr(ctx, br.x, br.y, br.w, br.h, 14);
  fs(ctx, "#f28a1e", 3);
  text(c.btn, br.x + br.w / 2, br.y + br.h / 2 + 1, 26, "#fff", "center", 5);
  if (modal.k === "howto")
    for (let i = 0; i < HOWTO_PAGES; i++) {
      ell(ctx, tx + 8 + i * 22, br.y + br.h / 2, 6, 6);
      fs(ctx, i === modal.page ? "#f28a1e" : "#d8c8a4", 2);
    }
  else text(isTouch ? "tocca per continuare" : "clic o Invio per continuare", tx, br.y + br.h / 2 + 1, 15, MUTED, "left", 0, BODY);
  ctx.globalAlpha = 1;
}

function drawArrow(x: number, y: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(14, 4);
  ctx.lineTo(5, 4);
  ctx.lineTo(5, 18);
  ctx.lineTo(-5, 18);
  ctx.lineTo(-5, 4);
  ctx.lineTo(-14, 4);
  ctx.closePath();
  fs(ctx, "#ffe45c", 3);
  ctx.restore();
}

function drawCard(r: Rect, id: VegId | "zappa", i: number, t: number) {
  const sel = selected === id;
  const seed = id === "zappa" ? null : sim.seeds[i];
  const cost = id === "zappa" ? 0 : VEG[id].cost;
  const ready = !seed || seed.cd <= 0;
  const afford = sim.water >= cost;
  const lift = sel ? -5 : 0;
  ctx.save();
  ctx.translate(0, lift);
  // bustina di carta
  rr(ctx, r.x, r.y + 3, r.w, r.h, 8);
  ctx.fillStyle = "rgba(40,20,5,.35)";
  ctx.fill();
  rr(ctx, r.x, r.y, r.w, r.h, 8);
  fs(ctx, id === "zappa" ? "#d9cdb4" : "#fbf3df", sel ? 4 : 3);
  const band = id === "zappa" ? "#8d969c" : VEG_COLOR[id];
  ctx.save();
  rr(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.clip();
  ctx.fillStyle = band;
  ctx.globalAlpha = 0.28;
  if (L.wide) ctx.fillRect(r.x, r.y, 50, r.h);
  else ctx.fillRect(r.x, r.y, r.w, 56);
  ctx.globalAlpha = 1;
  ctx.restore();
  const icx = L.wide ? r.x + 26 : r.x + r.w / 2;
  const icy = L.wide ? r.y + r.h / 2 + 2 : r.y + 34;
  const sc = L.wide ? 0.52 : 0.62;
  if (id === "zappa") drawHoe(ctx, icx, icy - 2, L.wide ? 0.7 : 0.85);
  else {
    ctx.save();
    ctx.translate(icx, icy);
    ctx.scale(sc, sc);
    drawVeg(ctx, id, 0, -6, t * 0.5);
    ctx.restore();
  }
  if (id === "zappa") text("Zappa", L.wide ? r.x + 72 : r.x + r.w / 2, L.wide ? r.y + r.h / 2 + 1 : r.y + r.h - 15, L.wide ? 17 : 17, "#4a3a2a");
  else {
    const cx = L.wide ? r.x + 74 : r.x + r.w / 2 + 6;
    const cy = L.wide ? r.y + r.h / 2 + 1 : r.y + r.h - 15;
    drawDrop(ctx, cx - (L.wide ? 0 : 22), cy - (L.wide ? 13 : 0), L.wide ? 5 : 6, 0);
    text(String(cost), L.wide ? cx : cx + 2, L.wide ? cy + 6 : cy + 1, L.wide ? 19 : 20, afford ? "#1f5f8f" : "#c0392b");
  }
  if (!L.wide && i < 9) text(String(i + 1), r.x + 9, r.y + 11, 13, "rgba(60,40,20,.55)", "center", 0, BODY);
  if (seed && (!ready || !afford)) {
    ctx.save();
    rr(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.clip();
    ctx.fillStyle = "rgba(40,30,20,.35)";
    ctx.fillRect(r.x, r.y, r.w, r.h);
    if (!ready) {
      const k = seed.cd / seed.cdMax;
      ctx.fillStyle = "rgba(20,15,10,.45)";
      ctx.fillRect(r.x, r.y, r.w, r.h * k);
    }
    ctx.restore();
  }
  if (sel) {
    rr(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffe45c";
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- schermate ----------
function button(r: Rect, label: string, on: () => void, primary = false, size = 26) {
  buttons.push({ r, label, on, primary });
  const hov = hover && !isTouch && inR(r, hover.x, hover.y);
  rr(ctx, r.x, r.y + 5, r.w, r.h, 14);
  ctx.fillStyle = "rgba(30,15,5,.4)";
  ctx.fill();
  rr(ctx, r.x, r.y - (hov ? 2 : 0), r.w, r.h, 14);
  fs(ctx, primary ? "#f28a1e" : "#f6e7c4", 3);
  text(label, r.x + r.w / 2, r.y + r.h / 2 + 1 - (hov ? 2 : 0), size, primary ? "#fff" : "#4a2e1a", "center", primary ? 5 : 0);
}

function logo(cx: number, cy: number, s: number, carrot = true) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const word = (w: string, y: number, size: number, fill: string, wob: number) => {
    ctx.font = `${size}px ${FONT}`;
    let x = -ctx.measureText(w).width / 2 - (w.length - 1) * 1.5;
    for (let i = 0; i < w.length; i++) {
      const ch = w[i];
      const cw = ctx.measureText(ch).width;
      const dy = Math.sin(clock * 3 + i * 0.7) * wob;
      ctx.save();
      ctx.translate(x + cw / 2, y + dy);
      ctx.rotate(Math.sin(i * 1.9) * 0.06);
      text(ch, 0, 6, size, "rgba(30,15,5,.45)", "center");
      text(ch, 0, 0, size, fill, "center", 12);
      ctx.restore();
      x += cw + 3;
    }
  };
  word("ORTO", -38, 84, "#f28a1e", 3);
  word("ASSEDIATO", 40, 64, "#8fd16a", 2.5);
  ctx.restore();
  // una carota e uno gnomo ai lati del titolo
  if (carrot) drawVeg(ctx, "carota", cx - 230 * s, cy - 30 * s, clock);
}

function drawTitle() {
  // velo sul prato che gioca da solo
  ctx.fillStyle = "rgba(20,30,10,.35)";
  ctx.fillRect(-2000, -2000, 6000, 6000);
  const cy = L.wide ? 120 : 170;
  logo(L.W / 2, cy, L.wide ? 0.95 : 1.1);
  drawGnome(
    ctx,
    { kind: "base", phase: clock * 1.2, state: "walk", st: 0, armor: 0, maxArmor: 0, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 1 },
    L.W / 2 + (L.wide ? 255 : 280),
    cy - 40,
    clock,
  );
  text("Videogiochi della mia infanzia", L.W / 2, cy + (L.wide ? 98 : 112), 22, "#fff6dc", "center", 6);
  const hy = L.wide ? 440 : 590;
  text(isTouch ? "Telefono in orizzontale, tocca per giocare" : "Mouse o dito: scegli una bustina e piantala. M audio, P pausa", L.W / 2, hy, 18, "#fff6dc", "center", 5, FONT);
  // classifica in piccolo a sinistra del nick (il modulo sta al centro)
  const m = L.wide ? { x: 22, y: 222, w: 232, h: 184 } : { x: 22, y: 316, w: 232, h: 210 };
  panel(m, "#f6e7c4", 14);
  text("Classifica · ondate", m.x + m.w / 2, m.y + 22, 20, "#4a2e1a");
  drawBoard(m.x + 12, m.y + 42, m.w - 24, L.wide ? 5 : 6, 26, 15, false);
}

function drawLevels() {
  ctx.fillStyle = "rgba(20,30,10,.45)";
  ctx.fillRect(-2000, -2000, 6000, 6000);
  const top = L.wide ? 14 : 30;
  text("Scegli l'orto da difendere", L.W / 2, top + 22, L.wide ? 34 : 40, "#fff6dc", "center", 8);
  const gw = 196;
  const gh = L.wide ? 150 : 176;
  const gap = 14;
  const gx = L.wide ? 40 : 40;
  const gy = top + (L.wide ? 52 : 70);
  LEVELS.forEach((lv, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const r = { x: gx + col * (gw + gap), y: gy + row * (gh + gap), w: gw, h: gh };
    const open = i < save.open;
    if (open) buttons.push({ r, label: lv.name, on: () => startLevel(i), primary: i === save.open - 1 && !save.done[i] });
    const hov = open && hover && !isTouch && inR(r, hover.x, hover.y);
    ctx.save();
    if (hov) ctx.translate(0, -3);
    rr(ctx, r.x, r.y + 5, r.w, r.h, 14);
    ctx.fillStyle = "rgba(30,15,5,.4)";
    ctx.fill();
    rr(ctx, r.x, r.y, r.w, r.h, 14);
    const T = THEMES[lv.theme];
    const gr = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    gr.addColorStop(0, T.sky[0]);
    gr.addColorStop(0.55, T.sky[1]);
    gr.addColorStop(0.56, "#8a5a36");
    gr.addColorStop(1, "#6e4428");
    fs(ctx, open ? gr : "#5a5048", 3);
    if (open) {
      ctx.save();
      rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 12);
      ctx.clip();
      drawVeg(ctx, i === 0 ? "ravanello" : (seedsFor(i).at(-1) as VegId), r.x + 46, r.y + r.h * 0.5, clock);
      const gk = lv.newGnome ?? "base";
      const gsc = gk === "re" ? 0.5 : gk === "gnomone" ? 0.65 : 0.9;
      ctx.save();
      ctx.translate(r.x + r.w - 50, r.y + r.h * 0.52 + 30);
      ctx.scale(gsc, gsc);
      drawGnome(ctx, { kind: gk, phase: clock + i, state: "walk", st: 0, armor: 1, maxArmor: 1, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: i }, 0, -30, clock);
      ctx.restore();
      ctx.restore();
      text(`${i + 1}`, r.x + 22, r.y + 22, 30, "#fff", "center", 6);
      text(lv.name, r.x + r.w / 2, r.y + r.h - 34, lv.name.length > 16 ? 19 : 22, "#fff6dc", "center", 5);
      text(save.done[i] ? `Fatto · ${save.best[i]} punti` : save.best[i] ? `Record ${save.best[i]}` : "Da giocare", r.x + r.w / 2, r.y + r.h - 12, 15, save.done[i] ? "#c8f5a0" : "#fff6dc", "center", 4);
      if (save.done[i]) {
        ell(ctx, r.x + r.w - 20, r.y + 20, 13, 13);
        fs(ctx, "#8fd16a", 3);
        ctx.beginPath();
        ctx.moveTo(r.x + r.w - 26, r.y + 20);
        ctx.lineTo(r.x + r.w - 21, r.y + 25);
        ctx.lineTo(r.x + r.w - 13, r.y + 15);
        ctx.lineWidth = 3;
        ctx.strokeStyle = OUT;
        ctx.stroke();
      }
    } else {
      // lucchetto
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2 - 8;
      ctx.beginPath();
      ctx.arc(cx, cy - 8, 13, Math.PI, 0);
      ctx.lineWidth = 6;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      rr(ctx, cx - 20, cy - 8, 40, 32, 6);
      fs(ctx, "#e8b923", 3);
      text(`${i + 1}. ${lv.name}`, cx, r.y + r.h - 20, 18, "#cfc4b6", "center", 4);
    }
    ctx.restore();
  });
  // a destra l'Assedio infinito: record, bottone, classifica (ondate rette)
  const px = gx + 3 * (gw + gap) + 6;
  const pr = { x: px, y: gy, w: L.W - px - 30, h: gh * 2 + gap };
  panel(pr, "#f6e7c4", 14);
  const pcx = pr.x + pr.w / 2;
  text(ENDLESS.name, pcx, pr.y + 26, 24, "#c0571a");
  if (endlessOpen()) {
    text(save.endless ? `Record: ${save.endless} ${save.endless === 1 ? "ondata" : "ondate"}` : ENDLESS.sub, pcx, pr.y + 52, 17, INK, "center", 0, BODY);
    button({ x: pr.x + 16, y: pr.y + 68, w: pr.w - 32, h: 50 }, "Gioca ›", startEndless, true, 24);
  } else {
    wrap("Vinci il livello 1 per sbloccarlo: ondate senza fine, quante ne reggi?", pr.w - 30, 16).forEach((ln, i) =>
      text(ln, pcx, pr.y + 54 + i * 20, 16, MUTED, "center", 0, BODY),
    );
  }
  text("Classifica · ondate", pcx, pr.y + 142, 19, "#4a2e1a");
  drawBoard(pr.x + 14, pr.y + 160, pr.w - 28, L.wide ? 5 : 6, L.wide ? 26 : 28, 16, true);
  const by = gy + gh * 2 + gap + (L.wide ? 14 : 24);
  button({ x: gx, y: by, w: 150, h: 48 }, "‹ Titolo", toTitle, false, 22);
  button({ x: gx + 166, y: by, w: 210, h: 48 }, "Come si gioca", () => queueModal({ k: "howto", page: 0 }), false, 22);
  text(isMuted() ? "Audio spento (M)" : "Audio acceso (M)", L.W - 30, by + 24, 16, "#fff6dc", "right", 4, FONT);
}

// ---------- classifica ----------
// Nomi: il nick se c'è, altrimenti "Ortolano #TAG". La tua riga ha la pillola TU.
type Entry = { rank: number; name: string; anon: boolean; score: number; me: boolean } | null; // null = "···"
const MEDAL = ["#f2c230", "#c9ccd6", "#c98a4b"];
const INK = "#4a2e1a";
const MUTED = "#8a6a4a";

function fit(str: string, maxW: number, size: number, font = FONT): string {
  ctx.font = `${size}px ${font}`;
  if (ctx.measureText(str).width <= maxW) return str;
  let t = str;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
function fitSize(str: string, maxW: number, size: number, font = FONT): number {
  ctx.font = `${size}px ${font}`;
  const w = ctx.measureText(str).width;
  return w > maxW ? Math.floor((size * maxW) / w) : size;
}
function pillW(size: number) {
  ctx.font = `${size}px ${FONT}`;
  return ctx.measureText("TU").width + size;
}
function pill(x: number, y: number, size: number) {
  const w = pillW(size);
  rr(ctx, x, y - size * 0.72, w, size * 1.44, size * 0.72);
  fs(ctx, "#f28a1e", 2);
  text("TU", x + w / 2, y + 1, size, "#fff", "center", 3);
}
// nome (troncato) + pillola TU; align "left" parte da x, "center" centra il tutto su x
function nameTag(e: NonNullable<Entry>, x: number, y: number, maxW: number, size: number, align: "left" | "center") {
  const pw = e.me ? pillW(size * 0.75) + 5 : 0;
  const n = fit(e.name, maxW - pw, size);
  ctx.font = `${size}px ${FONT}`;
  const tw = ctx.measureText(n).width;
  const x0 = align === "center" ? x - (tw + pw) / 2 : x;
  text(n, x0, y, size, e.me ? "#c0571a" : e.anon ? MUTED : INK, "left");
  if (e.me) pill(x0 + tw + 5, y, size * 0.75);
}

const entry = (r: { rank: number | null; tag: string; name: string | null; score: number }, me: boolean): NonNullable<Entry> => ({
  rank: r.rank ?? 0,
  name: shownName(r),
  anon: !r.name?.trim(),
  score: r.score,
  me,
});
// righe da `from` (indice) in poi, al massimo `cap`; se sei più giù: "···" e la tua riga
function entries(from: number, cap: number): Entry[] {
  const b = lb!;
  const rest = b.rows.slice(from);
  const shown = rest.slice(0, cap);
  const me = b.me;
  if (!me?.rank || b.rows.slice(0, from).some((r) => r.me) || shown.some((r) => r.me)) return shown.map((r) => entry(r, !!r.me));
  const n = Math.max(0, cap - 2);
  const head = rest.slice(0, n).map((r) => entry(r, !!r.me));
  const last = head.at(-1)?.rank ?? b.rows[from - 1]?.rank ?? 0;
  return me.rank === last + 1 ? [...head, entry(me, true)] : [...head, null, entry(me, true)];
}
function nextLine(): string | null {
  const b = lb;
  if (!b?.me?.rank) return b && b.total ? "Finisci un orto per entrare in classifica" : null;
  if (b.me.rank === 1) return "Sei in testa!";
  if (!b.next) return null;
  const n = b.next.score - b.me.score + 1;
  return `+${n} ${n === 1 ? "punto" : "punti"} e superi "${shownName(b.next)}" (${b.next.rank}°)`;
}
// stato della classifica: true se ci sono righe da disegnare
function boardReady(cx: number, y: number): boolean {
  const msg = lbState === "loading" || lbState === "idle" ? "..." : lbState === "off" || !lb ? "Classifica offline" : !lb.rows.length ? "Sei il primo!" : "";
  if (msg) text(msg, cx, y, 17, MUTED);
  return !msg;
}

function drawRows(x: number, y: number, w: number, list: Entry[], rh: number, size: number, medals: boolean): number {
  let yy = y;
  list.forEach((e, i) => {
    if (!e) {
      text("···", x + w / 2, yy + rh * 0.3, size, MUTED);
      yy += rh * 0.6;
      return;
    }
    const cy = yy + rh / 2;
    if (e.me) {
      rr(ctx, x - 4, yy + 1, w + 8, rh - 2, 8);
      fs(ctx, "#ffe2b0", 2);
    } else if (i > 0 && list[i - 1] && !list[i - 1]!.me) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(74,46,26,.2)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.lineTo(x + w, yy);
      ctx.stroke();
      ctx.restore();
    }
    const rw = size * 2;
    if (medals && e.rank >= 1 && e.rank <= 3) {
      ell(ctx, x + rw / 2, cy, size * 0.68, size * 0.68);
      fs(ctx, MEDAL[e.rank - 1], 2);
      text(String(e.rank), x + rw / 2, cy + 1, size * 0.8, "#fff", "center", 3);
    } else text(String(e.rank), x + rw / 2, cy + 1, size * (e.rank > 99 ? 0.75 : 0.95), e.me ? INK : MUTED, "center");
    ctx.font = `${size + 1}px ${FONT}`;
    const sw = ctx.measureText(String(e.score)).width;
    nameTag(e, x + rw + 4, cy + 1, w - rw - sw - 14, size, "left");
    text(String(e.score), x + w - 4, cy + 1, size + 1, INK, "right");
    yy += rh;
  });
  return yy;
}

// lista compatta con le medaglie (titolo e scelta livelli)
function drawBoard(x: number, y: number, w: number, cap: number, rh: number, size: number, count: boolean) {
  if (!boardReady(x + w / 2, y + 12)) return;
  const yy = drawRows(x, y, w, entries(0, cap), rh, size, true);
  if (count) text(`${lb!.total} ${lb!.total === 1 ? "giocatore" : "giocatori"}`, x + w / 2, yy + 12, 14, MUTED, "center", 0, BODY);
}

function crown(x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, y + 7 * s);
  ctx.lineTo(x - 14 * s, y - 6 * s);
  ctx.lineTo(x - 6 * s, y);
  ctx.lineTo(x, y - 10 * s);
  ctx.lineTo(x + 6 * s, y);
  ctx.lineTo(x + 14 * s, y - 6 * s);
  ctx.lineTo(x + 13 * s, y + 7 * s);
  ctx.closePath();
  fs(ctx, MEDAL[0], 2.5);
  for (const dx of [-14, 0, 14]) {
    ell(ctx, x + dx * s, y + (dx ? -7 : -11) * s, 2.6 * s, 2.6 * s);
    fs(ctx, "#ff7a5c", 1.5);
  }
}

// podio dei primi 3 su un'aiuola: 2° a sinistra, 1° al centro con la corona, 3° a destra
function drawPodium(cx: number, base: number, w: number, k: number) {
  const top = lb!.rows.slice(0, 3);
  const cw = w / 3;
  const slot = [
    { i: 1, x: cx - cw, h: 54 },
    { i: 0, x: cx, h: 78 },
    { i: 2, x: cx + cw, h: 40 },
  ];
  // aiuola sotto i gradini
  rr(ctx, cx - w / 2 - 6, base - 2, w + 12, 14 * k, 6);
  fs(ctx, "#8a5a36", 3);
  for (const s of slot) {
    const r = top[s.i];
    if (!r) continue;
    const e = entry(r, !!r.me);
    const bw = cw - 10;
    const h = s.h * k;
    const bx = s.x - bw / 2;
    ctx.beginPath();
    ctx.roundRect(bx, base - h, bw, h + 4, [10, 10, 2, 2]);
    fs(ctx, MEDAL[s.i], 3);
    // ciuffo d'erba sul gradino
    rr(ctx, bx - 2, base - h - 3, bw + 4, 9 * k, 5);
    fs(ctx, "#8fd16a", 2.5);
    text(String(s.i + 1), s.x, base - h / 2 + 4, 28 * k, "#fff", "center", 5);
    const size = Math.max(14, 17 * k);
    text(String(r.score), s.x, base - h - 16 * k, size + 2, INK);
    nameTag(e, s.x, base - h - 16 * k - size - 4, cw - 6, size, "center");
    if (s.i === 0) crown(s.x, base - h - 16 * k - size * 2 - 14, k);
  }
}

// classifica grande di fine partita: podio, lista dal 4° e quanto manca per salire
function drawBigBoard(b: Rect) {
  const cx = b.x + b.w / 2;
  text("Classifica", b.x + 20, b.y + 28, 26, INK, "left");
  if (lb && lbState === "ok") text(`${lb.total} ${lb.total === 1 ? "giocatore" : "giocatori"}`, b.x + b.w - 20, b.y + 29, 15, MUTED, "right", 0, BODY);
  if (!boardReady(cx, b.y + b.h / 2)) return;
  const k = L.wide ? 0.85 : 1;
  const base = b.y + 52 + 128 * k;
  drawPodium(cx, base, b.w - 60, k);
  const nl = nextLine();
  const bottom = b.y + b.h - (nl ? 36 : 12);
  const ly = base + 14 * k + 10;
  const rh = L.wide ? 25 : 29;
  const cap = Math.max(3, Math.floor((bottom - ly) / rh));
  if (lb!.rows.length > 3 || (lb!.me?.rank ?? 0) > 3) drawRows(b.x + 22, ly, b.w - 44, entries(3, cap), rh, 17, false);
  if (nl) text(fit(nl, b.w - 30, 17), cx, b.y + b.h - 20, 17, "#3f8a3a");
}

function drawPause() {
  ctx.fillStyle = "rgba(20,15,10,.55)";
  ctx.fillRect(-2000, -2000, 6000, 6000);
  const cy = L.H / 2;
  text("Pausa", L.W / 2, cy - 110, 60, "#fff6dc", "center", 10);
  button({ x: L.W / 2 - 130, y: cy - 60, w: 260, h: 54 }, "Riprendi", togglePause, true);
  button({ x: L.W / 2 - 130, y: cy + 6, w: 260, h: 50 }, "Ricomincia", restart, false, 22);
  button({ x: L.W / 2 - 130, y: cy + 68, w: 260, h: 50 }, "Livelli", () => toLevels(), false, 22);
  text(isMuted() ? "Audio spento: M o il tasto in alto" : "M spegne l'audio", L.W / 2, cy + 150, 17, "#fff6dc", "center", 4);
}

function drawEnd() {
  const k = ease(overT / 0.5);
  if (overT < 0.6 && screen === "won") return;
  ctx.fillStyle = `rgba(20,15,10,${0.55 * k})`;
  ctx.fillRect(-2000, -2000, 6000, 6000);
  const won = screen === "won";
  const final = won && sim.li === LEVELS.length - 1;
  const pw = 900;
  const ph = L.wide ? 456 : 580;
  const r = { x: L.W / 2 - pw / 2, y: (L.H - ph) / 2 + (1 - k) * 40, w: pw, h: ph };
  ctx.globalAlpha = k;
  woodBoard(r);
  // a sinistra la partita, a destra la classifica
  const a = { x: r.x + 16, y: r.y + 16, w: 420, h: r.h - 32 };
  const b = { x: a.x + a.w + 12, y: a.y, w: r.w - 32 - a.w - 12, h: a.h };
  for (const p of [a, b]) {
    rr(ctx, p.x, p.y, p.w, p.h, 10);
    fs(ctx, "#f6e7c4", 3);
  }
  const cx = a.x + a.w / 2;
  let y = a.y + (L.wide ? 38 : 50);
  const inf = sim.endless;
  const title = inf ? "L'orto è caduto!" : final ? "Hai salvato l'orto!" : won ? "Orto salvo!" : "Gli gnomi sono in casa!";
  text(title, cx, y, fitSize(title, a.w - 40, 44), won ? "#8fd16a" : "#ff7a5c", "center", 9);
  y += 40;
  if (inf) text(`${ENDLESS.name} · ${runKills} gnomi fermati`, cx, y, 19, INK);
  else if (final) text("Il Re degli Gnomi è tornato sotto terra.", cx, y, fitSize("Il Re degli Gnomi è tornato sotto terra.", a.w - 30, 19), INK);
  else if (!won) text(`Ondata ${Math.max(1, sim.wave)} di ${sim.lv.waves} · ${runKills} gnomi fermati`, cx, y, 19, INK);
  else text(`${sim.lv.name} · livello ${sim.li + 1}`, cx, y, 19, INK);
  y += L.wide ? 44 : 56;
  // punteggio della partita e record del livello
  text(String(lastScore), a.x + 30, y, 56, "#f28a1e", "left", 7);
  ctx.font = `56px ${FONT}`;
  text(inf ? (lastScore === 1 ? "ondata retta" : "ondate rette") : "punti", a.x + 38 + ctx.measureText(String(lastScore)).width, y + 12, 20, INK, "left");
  text(newBest ? "NUOVO RECORD!" : "RECORD", a.x + a.w - 30, y - 14, 15, newBest ? "#3f8a3a" : MUTED, "right");
  text(String(inf ? save.endless : save.best[sim.li]), a.x + a.w - 30, y + 12, 28, "#c0571a", "right");
  y += L.wide ? 34 : 46;
  if (won && unlockedNow) {
    const v = VEG[unlockedNow];
    const cr = { x: a.x + 20, y, w: a.w - 40, h: 100 };
    rr(ctx, cr.x, cr.y, cr.w, cr.h, 12);
    fs(ctx, "#fffaf0", 3);
    const pulse = 1 + Math.sin(clock * 4) * 0.05;
    ctx.save();
    ctx.translate(cr.x + 50, cr.y + cr.h / 2 + 6);
    ctx.scale(pulse * 0.9, pulse * 0.9);
    drawVeg(ctx, unlockedNow, 0, -14, clock);
    ctx.restore();
    text("Nuovo ortaggio!", cr.x + 100, cr.y + 18, 17, "#c0571a", "left");
    text(v.name, cr.x + 100, cr.y + 40, 24, INK, "left");
    wrap(v.desc, cr.w - 112, 15)
      .slice(0, 3)
      .forEach((ln, i) => text(ln, cr.x + 100, cr.y + 62 + i * 16, 15, "#6a4a2a", "left", 0, BODY));
  }
  const by = a.y + a.h - 70;
  if (!(won && unlockedNow)) {
    // niente ortaggio nuovo: chi ha vinto la partita, in mezzo al pannello
    const my = (y + by - 50) / 2 + 30;
    shadow(ctx, cx, my + 2, 34, 0.18);
    if (won) drawVeg(ctx, sim.lv.unlock ?? "ravanello", cx, my - 14, clock);
    else if (inf) drawGnome(ctx, { kind: "vaso", phase: clock * 1.2, state: "walk", st: 0, armor: 1, maxArmor: 1, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 7 }, cx, my - 30, clock);
    else drawGnome(ctx, { kind: "base", phase: clock * 1.2, state: "walk", st: 0, armor: 0, maxArmor: 0, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 7 }, cx, my - 30, clock);
  }
  // la classifica è l'Assedio infinito: dopo un livello si ricorda dov'è
  if (inf) text(newBest ? "Il record va in classifica!" : `In classifica vale il record: ${save.endless}`, cx, by - 30, 18, newBest ? "#3f8a3a" : INK, "center", 0, BODY);
  else if (endlessOpen()) text(`La classifica è l'${ENDLESS.name}: lo trovi tra i livelli`, cx, by - 30, fitSize(`La classifica è l'${ENDLESS.name}: lo trovi tra i livelli`, a.w - 30, 17, BODY), MUTED, "center", 0, BODY);
  const bw = (a.w - 48) / 2;
  if (inf) button({ x: cx + 8, y: by, w: bw, h: 52 }, "Riprova", startEndless, true, 24);
  else if (won && !final && sim.li + 1 < LEVELS.length) button({ x: cx + 8, y: by, w: bw, h: 52 }, "Avanti ›", () => startLevel(sim.li + 1), true, 24);
  else if (!won) button({ x: cx + 8, y: by, w: bw, h: 52 }, "Riprova", () => startLevel(sim.li), true, 24);
  else button({ x: cx + 8, y: by, w: bw, h: 52 }, "Rigioca", () => startLevel(sim.li), true, 24);
  button({ x: cx - 8 - bw, y: by, w: bw, h: 52 }, "Livelli", () => toLevels(), false, 24);
  drawBigBoard(b);
  ctx.globalAlpha = 1;
}

// ---------- copertina ----------
function drawCover() {
  // prato con ortaggi e gnomi in posa, logo grande
  layout();
  const c = ctx;
  c.setTransform(L.s, 0, 0, L.s, L.ox, L.oy);
  const sky = c.createLinearGradient(0, 0, 0, 260);
  sky.addColorStop(0, "#86ccf5");
  sky.addColorStop(1, "#e0f6ff");
  c.fillStyle = sky;
  c.fillRect(-500, -500, 2000, 800);
  c.fillStyle = "#3f8a3a";
  c.fillRect(-500, 250, 2000, 40);
  for (let x = -40; x < 700; x += 34) {
    ell(c, x, 252, 24, 20);
    c.fillStyle = (x / 34) % 2 ? "#4c9c42" : "#3f8a3a";
    c.fill();
  }
  c.fillStyle = "#79bf4f";
  c.fillRect(-500, 280, 2000, 1000);
  const fond = art("fondale");
  if (fond) for (let i = 0; i < 2; i++) spr(c, "fondale", -60 + i * ((200 * fond.naturalWidth) / fond.naturalHeight - 2), 300, 200, 0, 1);
  for (let r = 0; r < 2; r++) {
    rr(c, -20, 300 + r * 100, 680, 86, 14);
    fs(c, "#8a5a36", 3);
  }
  const t = 1.3;
  drawVeg(c, "zucca", 330, 334, t);
  drawVeg(c, "carota", 90, 334, t);
  drawVeg(c, "ravanello", 30, 434, t);
  drawVeg(c, "cavolo", 170, 434, t, { kick: 0.2, hp: 1, bitten: 0, t: 1, uid: 3 });
  drawVeg(c, "peperoncino", 240, 334, t);
  drawVeg(c, "cipolla", 300, 434, t);
  const pose = (kind: GnomeId, ph: number): GnomePose => ({ kind, phase: ph, state: "walk", st: 0, armor: 1, maxArmor: 1, hp: 1, maxHp: 1, slow: 0, jumped: false, uid: 1 });
  drawGnome(c, pose("vaso", 0.4), 440, 334, t);
  drawGnome(c, pose("gnomone", 1.1), 560, 420, t);
  drawGnome(c, pose("base", 2.2), 430, 434, t);
  drawShot("dart", 150, 320, 0);
  drawShot("dart", 185, 320, 0);
  drawShot("cabbage", 330, 270, 0.5);
  drawDrop(c, 520, 290, 16, 0);
  drawDrop(c, 120, 250, 13, 1);
  logo(315, 120, 1, false);
  text("Videogiochi della mia infanzia", 315, 210, 20, "#fff6dc", "center", 6);
}

// ---------- avvio ----------
layout();
const fontsReady = (document as Document & { fonts?: FontFaceSet }).fonts?.ready ?? Promise.resolve();
if (COVER) {
  void fontsReady.then(() => setTimeout(drawCover, 50));
  setTimeout(drawCover, 1500);
} else {
  newDemo();
  showForm(true);
  refreshBoard(false);
  void fontsReady.then(() => {
    bgDirty = true;
    firstLoad = false;
  });
  requestAnimationFrame(frame);
}
void firstLoad;

// ---------- aiuti per i test (solo in locale) ----------
if (location.hostname === "localhost" || location.hostname === "127.0.0.1")
  Object.assign(window, {
    __oa: {
      get sim() {
        return sim;
      },
      get screen() {
        return screen;
      },
      get fps() {
        return fps;
      },
      get save() {
        return save;
      },
      start: (li: number) => startLevel(li),
      endless: () => startEndless(),
      get modal() {
        return modal;
      },
      close: () => {
        modalT = 1;
        closeModal();
      },
      hold: (i: number) => (cardHold = { i, t0: -10 }),
      levels: () => toLevels(),
      speed: (n: number) => (speed = n),
      unlockAll: () => {
        save.open = LEVELS.length;
        writeSave();
      },
      // centro di una casella / bustina / goccia in pixel CSS del documento
      tile: (c: number, r: number) => css(L.lawnX + colX(c), L.lawnY + rowY(r)),
      card: (i: number) => css(L.cards[i].x + L.cards[i].w / 2, L.cards[i].y + L.cards[i].h / 2),
      drops: () => sim.drops.map((d) => ({ id: d.id, ...css(L.lawnX + d.x, L.lawnY + d.y) })),
      buttons: () => buttons.map((b) => ({ label: b.label, ...css(b.r.x + b.r.w / 2, b.r.y + b.r.h / 2) })),
      win: () => {
        sim.wave = sim.lv.waves;
        sim.queue = [];
        for (const g of sim.gnomes) sim.damage(g, 99999, "fire");
      },
    },
  });
function css(x: number, y: number) {
  return { x: (L.ox + x * L.s) / L.dpr, y: (L.oy + y * L.s) / L.dpr };
}
void [ROWS, COLS];
