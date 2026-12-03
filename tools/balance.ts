// Bilanciamento senza browser: bot che giocano ogni livello con la simulazione vera.
// bun tools/balance.ts [partite per livello]
import { COLS, GNOME, LEVELS, ROWS, VEG, seedsFor, type VegId } from "../src/data";
import { Sim } from "../src/sim";

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Skill = { name: string; react: number; collect: number; radish: number; maxShoot: number; think: number; walls: boolean; chili: boolean };
export const SKILLS: Skill[] = [
  { name: "bravo", react: 0.8, collect: 1, radish: 8, maxShoot: 5, think: 0.4, walls: true, chili: true },
  { name: "medio", react: 2, collect: 0.85, radish: 6, maxShoot: 4, think: 1.2, walls: true, chili: true },
  { name: "pigro", react: 3.5, collect: 0.6, radish: 4, maxShoot: 3, think: 2.5, walls: false, chili: false },
];

const SHOOTERS: VegId[] = ["cetriolo", "cavolo", "carota"];

export function play(li: number, sk: Skill, seed: number, endless?: VegId[]) {
  const rng = mulberry(seed);
  const s = new Sim(li, rng, endless);
  const seen = new Map<number, number>();
  const has = (id: VegId) => s.seeds.some((x) => x.id === id);
  let thinkAt = 0;
  const dt = 1 / 60;
  while (s.state === "play" && s.t < (endless ? 6000 : 1500)) {
    s.step(dt);
    s.ev.length = 0;
    for (const d of s.drops) {
      if (!seen.has(d.id)) seen.set(d.id, rng() < sk.collect ? s.t + sk.react * (0.5 + rng()) : Infinity);
      if (s.t >= seen.get(d.id)!) s.collect(d.id);
    }
    if (s.t < thinkAt) continue;
    thinkAt = s.t + sk.think;
    const count = (k: VegId) => s.plants.filter((p) => p.kind === k).length;
    const rowShoot = (r: number) => s.plants.filter((p) => p.row === r && SHOOTERS.includes(p.kind)).length;
    const threat = (r: number) => s.gnomes.filter((g) => g.row === r).reduce((a, g) => a + g.hp + g.armor, 0);
    const tryAt = (id: VegId, r: number, cols: number[]) => {
      for (const c of cols) if (s.plant(id, c, r)) return true;
      return false;
    };
    const best = () => SHOOTERS.find((k) => has(k) && s.canPlant(k, 8, 0) !== "ricarica" && s.water >= VEG[k].cost) ?? null;
    // peperoncino sui gruppi grossi
    if (sk.chili && has("peperoncino")) {
      for (let r = 0; r < ROWS; r++) {
        const near = s.gnomes.filter((g) => g.row === r && g.x < 520);
        const hp = near.reduce((a, g) => a + g.hp + g.armor, 0);
        if (hp > 1100 || near.some((g) => g.kind === "re" && g.x < 450)) {
          const x = Math.min(...near.map((g) => g.x));
          const c = Math.max(0, Math.min(COLS - 1, Math.floor(x / 80) - 1));
          if (tryAt("peperoncino", r, [c, c - 1, c - 2, c + 1].filter((v) => v >= 0 && v < COLS))) break;
        }
      }
    }
    // fila minacciata senza difesa
    let did = false;
    for (let r = 0; r < ROWS && !did; r++) {
      if (threat(r) > 0 && rowShoot(r) === 0) {
        const k = best();
        if (k) did = tryAt(k, r, [1, 2, 3, 0, 4]);
      }
    }
    if (did) continue;
    if (count("ravanello") < sk.radish && s.t < (endless ? 400 : 260)) {
      for (let r = 0; r < ROWS && !did; r++) did = tryAt("ravanello", (r + 2) % ROWS, [0]);
      for (let r = 0; r < ROWS && !did; r++) did = tryAt("ravanello", (r + 2) % ROWS, [1]);
      if (did) continue;
    }
    if (sk.walls && has("zucca")) {
      for (let r = 0; r < ROWS && !did; r++) if (threat(r) > 500) did = tryAt("zucca", r, [6, 5]);
      if (did) continue;
    }
    // rinforzo la fila più debole
    const rows = [...Array(ROWS).keys()].sort((a, b) => threat(b) / (rowShoot(b) + 1) - threat(a) / (rowShoot(a) + 1) || rowShoot(a) - rowShoot(b));
    const k = best();
    if (k)
      for (const r of rows) {
        if (rowShoot(r) >= sk.maxShoot) continue;
        if (tryAt(k, r, [1, 2, 3, 4, 5, 0])) break;
      }
  }
  return { won: s.state === "won", t: s.t, used: s.sprinklers.filter((x) => x.state !== "ready").length, score: s.score, wave: s.wave, held: s.held };
}

if (import.meta.main) {
  const N = Number(process.argv[2] || 20);
  for (let li = 0; li < LEVELS.length; li++) {
    const line = [`L${li + 1} ${LEVELS[li].name.padEnd(20)}`];
    for (const sk of SKILLS) {
      let w = 0,
        used = 0,
        t = 0,
        sc = 0;
      const waves: number[] = [];
      for (let i = 0; i < N; i++) {
        const r = play(li, sk, 1000 + i * 7919 + li);
        if (r.won) w++;
        else waves.push(r.wave);
        used += r.used;
        t += r.t;
        sc += r.score;
      }
      line.push(
        `${sk.name} ${String(Math.round((w / N) * 100)).padStart(3)}% irr ${(used / N).toFixed(1)} ${Math.round(t / N)}s pts ${Math.round(sc / N)}${waves.length ? ` (perde ~onda ${Math.round(waves.reduce((a, b) => a + b, 0) / waves.length)})` : ""}`,
      );
    }
    console.log(line.join(" | "));
  }
  // Assedio infinito: con i 2 ortaggi di partenza + zucca (dopo il livello 1) e con tutti
  for (const [label, seeds] of [
    ["inf. L1", seedsFor(1)],
    ["inf. tutti", seedsFor(LEVELS.length)],
  ] as const) {
    const line = [label.padEnd(23)];
    for (const sk of SKILLS) {
      const held: number[] = [];
      for (let i = 0; i < N; i++) held.push(play(0, sk, 5000 + i * 7919, [...seeds]).held);
      held.sort((a, b) => a - b);
      line.push(`${sk.name} ondate ~${Math.round(held.reduce((a, b) => a + b, 0) / N)} (min ${held[0]}, max ${held.at(-1)})`);
    }
    console.log(line.join(" | "));
  }
  void GNOME;
}
