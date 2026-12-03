// Simulazione pura (niente DOM): la usano il gioco e il bot di bilanciamento (tools/balance.ts).
// Coordinate del prato: x 0..720 da sinistra, la fila r ha il centro a y = r*TH + TH/2.
import { COLS, ENDLESS, ENDLESS_BIG, ENDLESS_BOSS, ENDLESS_POOL, GNOME, LAWN_W, LEVELS, ROWS, TH, TW, VEG, seedsFor, type GnomeId, type LevelDef, type VegId } from "./data";

export interface Plant {
  uid: number;
  kind: VegId;
  col: number;
  row: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  t: number; // timer dell'azione
  kick: number; // animazione di sparo / goccia (1 -> 0)
  flash: number;
  born: number;
  bitten: number; // da quanto la stanno mordendo
}

export interface Gnome {
  uid: number;
  kind: GnomeId;
  row: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  speed: number;
  wave: number;
  state: "walk" | "eat" | "jump" | "cross" | "smash";
  st: number; // tempo nello stato
  x0: number;
  y0: number;
  toRow: number;
  slow: number;
  flash: number;
  phase: number; // fase della camminata
  jumped: boolean;
  lastOnion: number;
  chomp: number;
}

export interface Shot {
  kind: "dart" | "ice" | "cabbage";
  row: number;
  x: number;
  y: number;
  dmg: number;
  // parabola del cavolo
  x0: number;
  y0: number;
  x1: number;
  t: number;
  dur: number;
  target: number;
  spin: number;
}

export interface Drop {
  id: number;
  x: number;
  y: number;
  ty: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  sky: boolean;
  landed: boolean;
}

export interface Sprinkler {
  row: number;
  state: "ready" | "run" | "used";
  x: number;
}

export interface Seed {
  id: VegId;
  cd: number;
  cdMax: number;
}

export type Ev =
  | { k: "plant" | "dig"; x: number; y: number; kind: VegId }
  | { k: "shoot"; x: number; y: number; kind: VegId }
  | { k: "hit"; x: number; y: number; shot: Shot["kind"]; armor: boolean }
  | { k: "armor"; x: number; y: number; kind: GnomeId }
  | { k: "die"; g: Gnome; how: "hit" | "fire" | "water" }
  | { k: "eaten"; x: number; y: number; kind: VegId }
  | { k: "chomp" | "crash" | "boing" | "smash" | "cry"; x: number; y: number }
  | { k: "fire"; row: number }
  | { k: "drop"; d: Drop }
  | { k: "collect"; x: number; y: number; value: number }
  | { k: "sprinkler"; row: number }
  | { k: "wave"; n: number; big: boolean; final: boolean }
  | { k: "warn"; final: boolean }
  | { k: "arrive"; kind: GnomeId }
  | { k: "groan"; x: number; y: number }
  | { k: "won"; x: number; y: number }
  | { k: "lost"; row: number };

export const rowY = (r: number) => r * TH + TH / 2;
export const colX = (c: number) => c * TW + TW / 2;

type Rng = () => number;

export class Sim {
  li: number;
  lv: LevelDef;
  rng: Rng;
  t = 0;
  water: number;
  grid: (Plant | null)[][];
  plants: Plant[] = [];
  gnomes: Gnome[] = [];
  shots: Shot[] = [];
  drops: Drop[] = [];
  sprinklers: Sprinkler[];
  seeds: Seed[];
  wave = 0;
  waveT = 0;
  waveHp0 = 1;
  warn = 0; // avviso dell'ondata enorme in corso
  queue: { at: number; kind: GnomeId; row: number; wave: number }[] = [];
  nextSky: number;
  state: "play" | "won" | "lost" = "play";
  score = 0;
  kills = 0;
  ev: Ev[] = [];
  uid = 1;
  lastRow = -1;
  lastDeath = { x: LAWN_W / 2, y: rowY(2) };
  bigWarned = false;

  endless: boolean;

  // endless: gli ortaggi sbloccati (Assedio infinito); senza, il livello li
  constructor(li: number, rng: Rng = Math.random, endless?: VegId[]) {
    this.li = li;
    this.endless = !!endless;
    this.lv = endless ? ENDLESS : LEVELS[li];
    this.rng = rng;
    this.water = this.lv.start;
    this.grid = Array.from({ length: ROWS }, () => Array<Plant | null>(COLS).fill(null));
    this.sprinklers = Array.from({ length: ROWS }, (_, row) => ({ row, state: "ready" as const, x: -40 }));
    this.seeds = (endless ?? seedsFor(li)).map((id) => ({ id, cd: VEG[id].firstCd, cdMax: VEG[id].firstCd || VEG[id].cd }));
    this.nextSky = this.lv.sky ? 4 : Infinity;
  }

  // ---------- azioni del giocatore ----------
  canPlant(id: VegId, c: number, r: number): string | null {
    if (this.state !== "play") return "fine";
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return "fuori";
    const s = this.seeds.find((s) => s.id === id);
    if (!s) return "bloccato";
    if (this.grid[r][c]) return "occupato";
    if (s.cd > 0) return "ricarica";
    if (this.water < VEG[id].cost) return "acqua";
    return null;
  }

  plant(id: VegId, c: number, r: number): boolean {
    if (this.canPlant(id, c, r)) return false;
    const d = VEG[id];
    const s = this.seeds.find((s) => s.id === id)!;
    this.water -= d.cost;
    s.cd = s.cdMax = d.cd;
    const p: Plant = {
      uid: this.uid++,
      kind: id,
      col: c,
      row: r,
      x: colX(c),
      y: rowY(r),
      hp: d.hp,
      maxHp: d.hp,
      t: id === "ravanello" ? 7 + this.rng() * 2 : id === "peperoncino" ? d.rate : 0.3,
      kick: 0,
      flash: 0,
      born: this.t,
      bitten: 0,
    };
    this.grid[r][c] = p;
    this.plants.push(p);
    this.ev.push({ k: "plant", x: p.x, y: p.y, kind: id });
    return true;
  }

  dig(c: number, r: number): boolean {
    const p = this.grid[r]?.[c];
    if (!p || this.state !== "play") return false;
    this.removePlant(p);
    this.ev.push({ k: "dig", x: p.x, y: p.y, kind: p.kind });
    return true;
  }

  collect(id: number): boolean {
    const i = this.drops.findIndex((d) => d.id === id);
    if (i < 0) return false;
    const d = this.drops[i];
    this.drops.splice(i, 1);
    this.water = Math.min(9990, this.water + d.value);
    this.ev.push({ k: "collect", x: d.x, y: d.y, value: d.value });
    return true;
  }

  private removePlant(p: Plant) {
    if (this.grid[p.row][p.col] === p) this.grid[p.row][p.col] = null;
    const i = this.plants.indexOf(p);
    if (i >= 0) this.plants.splice(i, 1);
  }

  // ---------- ondate ----------
  /** Ondate rette nell'Assedio infinito: quella in cui l'orto cade non conta. */
  get held(): number {
    return Math.max(0, this.wave - 1);
  }

  private waveBig(n: number) {
    if (this.endless) return n % ENDLESS_BIG === 0;
    return this.lv.big.includes(n) || n === this.lv.waves;
  }

  private spawnWave() {
    const n = ++this.wave;
    const lv = this.lv;
    const big = this.waveBig(n);
    const final = n === lv.waves;
    // Assedio infinito: il budget cresce un po' più che in linea retta, gli gnomi entrano man mano
    let budget = this.endless ? lv.b0 + lv.b1 * n * (1 + n / 28) : lv.b0 + lv.b1 * n;
    const pool: [GnomeId, number][] = this.endless ? ENDLESS_POOL.filter(([, from]) => n >= from).map(([k, , w]) => [k, w]) : lv.pool;
    if (big) budget = budget * 1.8 + 1;
    budget = Math.max(1, Math.round(budget));
    const kinds: GnomeId[] = [];
    if ((final && lv.boss) || (this.endless && n % ENDLESS_BOSS === 0)) {
      kinds.push("re");
      budget = Math.max(4, budget - 8);
    }
    // Assedio infinito: lo gnomo che entra oggi arriva sicuro
    const fresh = this.endless ? ENDLESS_POOL.find(([k, from]) => from === n && k !== "base") : undefined;
    if (fresh) {
      kinds.push(fresh[0]);
      budget -= GNOME[fresh[0]].cost;
    }
    // gnomo "nuovo" garantito presto, per farlo conoscere
    if (lv.newGnome && lv.newGnome !== "re" && lv.newGnome !== "base" && n === 2) {
      kinds.push(lv.newGnome);
      budget -= GNOME[lv.newGnome].cost;
    }
    let guard = 0;
    while (budget > 0 && guard++ < 200) {
      const opts = pool.filter(([k]) => GNOME[k].cost <= budget && (n > 2 || GNOME[k].cost <= 2));
      if (!opts.length) break;
      const tot = opts.reduce((a, [, w]) => a + w, 0);
      let r = this.rng() * tot;
      let k = opts[0][0];
      for (const [kk, w] of opts) {
        r -= w;
        if (r <= 0) {
          k = kk;
          break;
        }
      }
      kinds.push(k);
      budget -= GNOME[k].cost;
    }
    let at = this.t;
    let hp = 0;
    for (const kind of kinds) {
      let row = Math.floor(this.rng() * ROWS);
      if (row === this.lastRow && this.rng() < 0.6) row = (row + 1 + Math.floor(this.rng() * (ROWS - 1))) % ROWS;
      this.lastRow = row;
      this.queue.push({ at, kind, row, wave: n });
      hp += GNOME[kind].hp + GNOME[kind].armor;
      at += big ? 0.25 + this.rng() * 0.6 : 0.6 + this.rng() * 1.6;
    }
    this.waveHp0 = Math.max(1, hp);
    this.waveT = 0;
    this.bigWarned = false;
    this.ev.push({ k: "wave", n, big, final });
  }

  private spawnGnome(kind: GnomeId, row: number, wave: number) {
    const d = GNOME[kind];
    const g: Gnome = {
      uid: this.uid++,
      kind,
      row,
      x: LAWN_W + 30 + this.rng() * 30,
      y: rowY(row),
      hp: d.hp,
      maxHp: d.hp,
      armor: d.armor,
      maxArmor: d.armor,
      speed: d.speed * this.speedMul(wave) * (0.92 + this.rng() * 0.16),
      wave,
      state: "walk",
      st: 0,
      x0: 0,
      y0: 0,
      toRow: row,
      slow: 0,
      flash: 0,
      phase: this.rng() * 10,
      jumped: false,
      lastOnion: 0,
      chomp: 0,
    };
    this.gnomes.push(g);
    this.ev.push({ k: "arrive", kind });
    if (this.rng() < 0.35) this.ev.push({ k: "groan", x: g.x, y: g.y });
  }

  speedMul(wave: number) {
    return this.endless ? 1 + Math.min(0.25, (wave - 1) * 0.008) : (this.lv.speedMul ?? 1);
  }

  waveAliveHp(): number {
    let hp = 0;
    for (const g of this.gnomes) if (g.wave === this.wave) hp += Math.max(0, g.hp) + Math.max(0, g.armor);
    for (const q of this.queue) if (q.wave === this.wave) hp += GNOME[q.kind].hp + GNOME[q.kind].armor;
    return hp;
  }

  // avanzamento del livello 0..1 (barra in alto)
  progress(): number {
    if (this.wave === 0 || this.endless) return 0;
    return Math.min(1, (this.wave - 1 + Math.min(1, this.waveT / this.lv.interval)) / (this.lv.waves - 1 || 1));
  }

  // ---------- passo ----------
  step(dt: number) {
    if (this.state !== "play") {
      this.t += dt;
      this.stepDrops(dt);
      return;
    }
    this.t += dt;
    for (const s of this.seeds) s.cd = Math.max(0, s.cd - dt);

    // gocce dal cielo
    if (this.t >= this.nextSky) {
      this.nextSky = this.t + this.lv.sky * (0.8 + this.rng() * 0.45);
      const d: Drop = {
        id: this.uid++,
        x: 40 + this.rng() * (LAWN_W - 80),
        y: -110,
        ty: 40 + this.rng() * (ROWS * TH - 70),
        vx: 0,
        vy: 75,
        value: 25,
        life: 9,
        sky: true,
        landed: false,
      };
      this.drops.push(d);
      this.ev.push({ k: "drop", d });
    }

    // ondate
    const lv = this.lv;
    if (this.wave < lv.waves) {
      this.waveT += dt;
      let ready = false;
      if (this.wave === 0) ready = this.t >= lv.firstWave;
      else {
        const alive = this.waveAliveHp();
        ready = this.waveT >= lv.interval || (this.waveT >= 7 && alive < this.waveHp0 * 0.3);
      }
      if (ready) {
        if (this.waveBig(this.wave + 1)) {
          if (!this.bigWarned) {
            this.bigWarned = true;
            this.warn = 4;
            this.ev.push({ k: "warn", final: this.wave + 1 === lv.waves });
          }
          this.warn -= dt;
          if (this.warn <= 0) this.spawnWave();
        } else this.spawnWave();
      }
    }
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if (this.t >= q.at) {
        this.queue.splice(i, 1);
        this.spawnGnome(q.kind, q.row, q.wave);
      }
    }

    this.stepPlants(dt);
    this.stepShots(dt);
    this.stepGnomes(dt);
    this.stepSprinklers(dt);
    this.stepDrops(dt);

    // vittoria
    if (this.wave >= lv.waves && !this.queue.length && !this.gnomes.length && this.state === "play") {
      this.state = "won";
      const left = this.sprinklers.filter((s) => s.state === "ready").length;
      this.score += 250 + 50 * this.li + 100 * left + Math.floor(this.water / 10);
      this.ev.push({ k: "won", x: this.lastDeath.x, y: this.lastDeath.y });
    }
  }

  private front(row: number, fromX: number): Gnome | null {
    let best: Gnome | null = null;
    for (const g of this.gnomes) {
      if (g.row !== row || g.hp <= 0 || g.x < fromX - 20 || g.x > LAWN_W + 25) continue;
      if (g.state === "cross" && g.st > 0.5) continue;
      if (!best || g.x < best.x) best = g;
    }
    return best;
  }

  private stepPlants(dt: number) {
    for (const p of [...this.plants]) {
      p.kick = Math.max(0, p.kick - dt * 3);
      p.flash = Math.max(0, p.flash - dt);
      p.bitten = Math.max(0, p.bitten - dt);
      const d = VEG[p.kind];
      switch (p.kind) {
        case "carota":
        case "cetriolo": {
          p.t -= dt;
          if (p.t <= 0 && this.front(p.row, p.x)) {
            p.t = d.rate;
            p.kick = 1;
            const ice = p.kind === "cetriolo";
            this.shots.push({
              kind: ice ? "ice" : "dart",
              row: p.row,
              x: p.x + 22,
              y: p.y - 14,
              dmg: 20,
              x0: 0,
              y0: 0,
              x1: 0,
              t: 0,
              dur: 0,
              target: 0,
              spin: 0,
            });
            this.ev.push({ k: "shoot", x: p.x, y: p.y, kind: p.kind });
          }
          break;
        }
        case "cavolo": {
          p.t -= dt;
          const g = p.t <= 0 ? this.front(p.row, p.x) : null;
          if (g) {
            p.t = d.rate;
            p.kick = 1;
            const dur = 0.9;
            const sp = g.state === "walk" ? g.speed * (g.slow > 0 ? 0.5 : 1) : 0;
            this.shots.push({
              kind: "cabbage",
              row: p.row,
              x: p.x,
              y: p.y - 30,
              dmg: 45,
              x0: p.x,
              y0: p.y - 30,
              x1: Math.max(p.x + 10, g.x - sp * dur),
              t: 0,
              dur,
              target: g.uid,
              spin: 0,
            });
            this.ev.push({ k: "shoot", x: p.x, y: p.y, kind: p.kind });
          }
          break;
        }
        case "ravanello": {
          p.t -= dt;
          if (p.t <= 0) {
            p.t = d.rate * (0.92 + this.rng() * 0.16);
            p.kick = 1;
            const drop: Drop = {
              id: this.uid++,
              x: p.x,
              y: p.y - 30,
              ty: p.y + 18,
              vx: (this.rng() - 0.5) * 70,
              vy: -230,
              value: 25,
              life: 10,
              sky: false,
              landed: false,
            };
            this.drops.push(drop);
            this.ev.push({ k: "drop", d: drop });
          }
          break;
        }
        case "peperoncino": {
          p.t -= dt;
          if (p.t <= 0) {
            for (const g of this.gnomes) if (g.row === p.row && g.x < LAWN_W + 60 && g.hp > 0) this.damage(g, 1800, "fire");
            this.ev.push({ k: "fire", row: p.row });
            this.removePlant(p);
          }
          break;
        }
      }
    }
  }

  private stepShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (s.kind === "cabbage") {
        s.t += dt;
        s.spin += dt * 10;
        const k = Math.min(1, s.t / s.dur);
        s.x = s.x0 + (s.x1 - s.x0) * k;
        const ground = rowY(s.row) - 22;
        s.y = s.y0 + (ground - s.y0) * k - Math.sin(Math.PI * k) * 120;
        if (k >= 1) {
          let g = this.gnomes.find((g) => g.uid === s.target && g.hp > 0 && g.row === s.row && Math.abs(g.x - s.x1) < 55);
          if (!g) g = this.gnomes.find((g) => g.hp > 0 && g.row === s.row && Math.abs(g.x - s.x1) < 40);
          if (g) {
            this.ev.push({ k: "hit", x: g.x, y: s.y, shot: "cabbage", armor: g.kind === "vaso" && g.armor > 0 });
            this.damage(g, s.dmg, "lob");
          } else this.ev.push({ k: "hit", x: s.x, y: s.y + 10, shot: "cabbage", armor: false });
          this.shots.splice(i, 1);
        }
        continue;
      }
      s.x += 420 * dt;
      let hit: Gnome | null = null;
      for (const g of this.gnomes) {
        if (g.row !== s.row || g.hp <= 0 || g.state === "jump") continue;
        if (g.state === "cross" && g.st > 0.5) continue;
        const reach = g.kind === "gnomone" || g.kind === "re" ? 30 : 20;
        if (s.x > g.x - reach && s.x < g.x + reach + 10 && (!hit || g.x < hit.x)) hit = g;
      }
      if (hit) {
        const armored = hit.armor > 0 && (hit.kind === "vaso" || hit.kind === "carriola");
        this.ev.push({ k: "hit", x: s.x, y: s.y, shot: s.kind, armor: armored });
        this.damage(hit, s.dmg, "shot");
        if (s.kind === "ice") hit.slow = 4;
        this.shots.splice(i, 1);
      } else if (s.x > LAWN_W + 80) this.shots.splice(i, 1);
    }
  }

  damage(g: Gnome, dmg: number, how: "shot" | "lob" | "fire" | "water") {
    if (g.hp <= 0) return;
    g.flash = 0.12;
    const armorHit = g.armor > 0 && how !== "fire" && how !== "water" && (g.kind === "vaso" || how === "shot");
    if (armorHit) {
      g.armor -= dmg;
      if (g.armor <= 0) {
        this.ev.push({ k: "armor", x: g.x, y: g.y, kind: g.kind });
        if (g.kind === "carriola") this.dropBarrow(g);
        g.hp += g.armor; // il resto passa allo gnomo
        g.armor = 0;
      }
    } else {
      if (how === "fire" || how === "water") {
        if (g.armor > 0 && g.kind === "carriola") this.dropBarrow(g);
        g.armor = 0;
      }
      g.hp -= dmg;
    }
    if (g.hp <= 0) {
      this.score += GNOME[g.kind].value;
      this.kills++;
      this.lastDeath = { x: g.x, y: g.y };
      this.ev.push({ k: "die", g, how: how === "fire" ? "fire" : how === "water" ? "water" : "hit" });
    }
  }

  private dropBarrow(g: Gnome) {
    g.armor = 0;
    g.speed = GNOME.base.speed * this.speedMul(g.wave) * (0.92 + this.rng() * 0.16);
  }

  private blocker(g: Gnome): Plant | null {
    let best: Plant | null = null;
    const reach = g.kind === "gnomone" || g.kind === "re" ? 52 : 44;
    for (const p of this.grid[g.row]) {
      if (!p) continue;
      if (p.x <= g.x - 4 && p.x >= g.x - reach && (!best || p.x > best.x)) best = p;
    }
    return best;
  }

  private stepGnomes(dt: number) {
    for (let i = this.gnomes.length - 1; i >= 0; i--) {
      const g = this.gnomes[i];
      if (g.hp <= 0) {
        this.gnomes.splice(i, 1);
        continue;
      }
      g.flash = Math.max(0, g.flash - dt);
      g.slow = Math.max(0, g.slow - dt);
      g.st += dt;
      const slowK = g.slow > 0 ? 0.5 : 1;
      g.phase += dt * slowK * (g.speed / 15);
      if (g.state === "cross") {
        const k = Math.min(1, g.st / 1.3);
        g.y = g.y0 + (rowY(g.toRow) - g.y0) * (k * k * (3 - 2 * k));
        g.x -= g.speed * 0.4 * slowK * dt;
        if (k >= 1) {
          g.row = g.toRow;
          g.y = rowY(g.row);
          g.state = "walk";
          g.st = 0;
        }
        continue;
      }
      if (g.state === "jump") {
        const k = Math.min(1, g.st / 0.75);
        g.x = g.x0 - 105 * k;
        g.y = rowY(g.row) - Math.sin(Math.PI * k) * 70;
        if (k >= 1) {
          g.y = rowY(g.row);
          g.state = "walk";
          g.st = 0;
          g.speed = GNOME.base.speed * (this.lv.speedMul ?? 1);
        }
        continue;
      }
      if (g.state === "smash") {
        if (g.st >= 1.1) {
          const p = this.blocker(g);
          if (p) {
            this.removePlant(p);
            this.ev.push({ k: "smash", x: p.x, y: p.y });
            this.ev.push({ k: "eaten", x: p.x, y: p.y, kind: p.kind });
          }
          g.state = "walk";
          g.st = 0;
        }
        continue;
      }
      const p = this.blocker(g);
      if (p) {
        if (g.kind === "molla" && !g.jumped) {
          g.jumped = true;
          g.state = "jump";
          g.st = 0;
          g.x0 = g.x;
          this.ev.push({ k: "boing", x: g.x, y: g.y });
          continue;
        }
        if (g.kind === "carriola" && g.armor > 0) {
          p.hp -= 220;
          p.flash = 0.15;
          this.ev.push({ k: "crash", x: p.x + 20, y: p.y });
          this.dropBarrow(g);
          if (p.hp <= 0) {
            this.removePlant(p);
            this.ev.push({ k: "eaten", x: p.x, y: p.y, kind: p.kind });
          }
          continue;
        }
        if (g.kind === "re") {
          if (g.state !== "smash" as string) {
            g.state = "smash";
            g.st = 0;
          }
          continue;
        }
        if (g.state !== "eat") {
          g.state = "eat";
          g.st = 0;
        }
        p.hp -= GNOME[g.kind].dps * slowK * dt;
        p.bitten = 0.2;
        g.chomp -= dt * slowK;
        if (g.chomp <= 0) {
          g.chomp = 0.5;
          p.flash = 0.08;
          this.ev.push({ k: "chomp", x: p.x + 14, y: p.y - 10 });
        }
        if (p.kind === "cipolla" && g.st > 0.45 && g.lastOnion !== p.uid) {
          g.lastOnion = p.uid;
          const opts = [g.row - 1, g.row + 1].filter((r) => r >= 0 && r < ROWS);
          g.toRow = opts[Math.floor(this.rng() * opts.length)];
          g.state = "cross";
          g.st = 0;
          g.y0 = g.y;
          this.ev.push({ k: "cry", x: g.x, y: g.y });
          continue;
        }
        if (p.hp <= 0) {
          this.removePlant(p);
          this.ev.push({ k: "eaten", x: p.x, y: p.y, kind: p.kind });
          g.state = "walk";
          g.st = 0;
        }
        continue;
      }
      if (g.state !== "walk") {
        g.state = "walk";
        g.st = 0;
      }
      g.x -= g.speed * slowK * dt;
      if (g.x < -12) {
        const sp = this.sprinklers[g.row];
        if (sp.state === "ready") {
          sp.state = "run";
          sp.x = -40;
          this.ev.push({ k: "sprinkler", row: g.row });
        } else if (sp.state === "used" && g.x < -60) {
          this.state = "lost";
          this.ev.push({ k: "lost", row: g.row });
          return;
        }
      }
    }
  }

  private stepSprinklers(dt: number) {
    for (const sp of this.sprinklers) {
      if (sp.state !== "run") continue;
      sp.x += 430 * dt;
      for (const g of this.gnomes) {
        if (g.row === sp.row && g.hp > 0 && g.x <= sp.x + 25 && g.state !== "jump") this.damage(g, 99999, "water");
      }
      if (sp.x > LAWN_W + 60) sp.state = "used";
    }
  }

  private stepDrops(dt: number) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (!d.landed) {
        if (d.sky) {
          d.y += d.vy * dt;
          if (d.y >= d.ty) {
            d.y = d.ty;
            d.landed = true;
          }
        } else {
          d.vy += 700 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.vy > 0 && d.y >= d.ty) {
            d.y = d.ty;
            d.landed = true;
          }
        }
      } else {
        d.life -= dt;
        if (d.life <= 0) this.drops.splice(i, 1);
      }
    }
  }
}
