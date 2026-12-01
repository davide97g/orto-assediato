// Disegni nel codice: ortaggi, gnomi zombie, gocce, irrigatori, bustine. Tutto vettoriale su canvas, contorno scuro.
import type { GnomeId, VegId } from "./data";
import { art, spr, type ArtName } from "./art";

export type Ctx = CanvasRenderingContext2D;
export const OUT = "#2a1a12";
const TAU = Math.PI * 2;

export function fs(c: Ctx, fill: string | CanvasGradient, lw = 3) {
  c.fillStyle = fill;
  c.fill();
  if (lw > 0) {
    c.lineWidth = lw;
    c.strokeStyle = OUT;
    c.lineJoin = "round";
    c.lineCap = "round";
    c.stroke();
  }
}
export function ell(c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
}
export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
export function shadow(c: Ctx, x: number, y: number, rx: number, a = 0.22) {
  ell(c, x, y, rx, rx * 0.32);
  c.fillStyle = `rgba(20,10,0,${a})`;
  c.fill();
}

// occhio cartoon: bianco, pupilla, riflesso
function eye(c: Ctx, x: number, y: number, r: number, lx = 0.3, ly = 0, shut = false) {
  if (shut) {
    c.beginPath();
    c.moveTo(x - r, y);
    c.quadraticCurveTo(x, y + r * 0.6, x + r, y);
    c.lineWidth = 2.2;
    c.strokeStyle = OUT;
    c.stroke();
    return;
  }
  ell(c, x, y, r, r * 1.08);
  fs(c, "#fffdf4", 2);
  ell(c, x + lx * r * 0.45, y + ly * r * 0.4, r * 0.52, r * 0.58);
  c.fillStyle = OUT;
  c.fill();
  ell(c, x + lx * r * 0.45 - r * 0.18, y + ly * r * 0.4 - r * 0.22, r * 0.17, r * 0.17);
  c.fillStyle = "#fff";
  c.fill();
}
function brow(c: Ctx, x: number, y: number, w: number, tilt: number) {
  c.beginPath();
  c.moveTo(x - w, y - tilt);
  c.lineTo(x + w, y + tilt);
  c.lineWidth = 3;
  c.strokeStyle = OUT;
  c.stroke();
}
function leaf(c: Ctx, x: number, y: number, len: number, wid: number, ang: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(wid, -len * 0.5, 0, -len);
  c.quadraticCurveTo(-wid, -len * 0.5, 0, 0);
  fs(c, fill, 2.4);
  c.beginPath();
  c.moveTo(0, -2);
  c.lineTo(0, -len * 0.75);
  c.lineWidth = 1.4;
  c.strokeStyle = "rgba(20,60,10,.5)";
  c.stroke();
  c.restore();
}
function cheek(c: Ctx, x: number, y: number, r: number) {
  ell(c, x, y, r, r * 0.6);
  c.fillStyle = "rgba(255,120,120,.45)";
  c.fill();
}
function mound(c: Ctx, x: number, gy: number, w: number) {
  c.beginPath();
  c.moveTo(x - w, gy + 4);
  c.quadraticCurveTo(x, gy - 9, x + w, gy + 4);
  c.closePath();
  fs(c, "#7a4a2a", 2.4);
}

export interface VegPose {
  kick: number;
  hp: number; // 0..1
  bitten: number;
  t: number; // timer dell'azione (per il peperoncino e il ravanello)
  uid: number;
}
const REST: VegPose = { kick: 0, hp: 1, bitten: 0, t: 5, uid: 0 };

// x, y = centro della casella; la terra è a y + 28
export function drawVeg(c: Ctx, kind: VegId, x: number, y: number, time: number, p: VegPose = REST) {
  const gy = y + 28;
  const sway = Math.sin(time * 2.2 + p.uid * 1.7);
  const wob = p.bitten > 0 ? Math.sin(time * 40) * 1.5 : 0;
  c.save();
  c.translate(x + wob, 0);
  x = 0;
  if (art(kind)) {
    vegSprite(c, kind, gy, time, p, sway);
    c.restore();
    return;
  }
  switch (kind) {
    case "carota": {
      shadow(c, x, gy + 2, 22);
      const sq = 1 + p.kick * 0.12;
      c.save();
      c.translate(x, gy);
      c.scale(1 / sq, sq);
      c.rotate(sway * 0.03);
      leaf(c, -4, -50, 22, 8, -0.5 + sway * 0.1, "#3f9f36");
      leaf(c, 3, -51, 26, 8, 0.1 + sway * 0.12, "#4cbb3e");
      leaf(c, 8, -49, 20, 7, 0.6 + sway * 0.1, "#3f9f36");
      c.beginPath();
      c.moveTo(-17, -46);
      c.bezierCurveTo(-19, -54, 19, -54, 17, -46);
      c.bezierCurveTo(16, -24, 6, -4, 0, 4);
      c.bezierCurveTo(-6, -4, -16, -24, -17, -46);
      fs(c, "#f28a1e");
      c.beginPath();
      c.moveTo(-11, -44);
      c.bezierCurveTo(-12, -30, -6, -14, -2, -4);
      c.lineWidth = 4;
      c.strokeStyle = "rgba(255,200,120,.6)";
      c.stroke();
      for (const [yy, w] of [
        [-30, 7],
        [-18, 5],
        [-38, 6],
      ])
        (c.beginPath(), c.moveTo(-w, yy), c.lineTo(w * 0.3, yy + 2), (c.lineWidth = 1.8), (c.strokeStyle = "#b9590f"), c.stroke());
      eye(c, -2, -38, 5.2, 0.6);
      eye(c, 9, -38, 5.2, 0.6);
      brow(c, 9, -46, 5, 1.5);
      // bocca a cannoncino
      ell(c, 15 + p.kick * 3, -29, 4 + p.kick * 1.5, 4.5);
      fs(c, "#7a2a10", 2.2);
      c.restore();
      mound(c, x, gy, 18);
      break;
    }
    case "ravanello": {
      shadow(c, x, gy + 2, 22);
      const st = 1 + p.kick * 0.18;
      const glow = p.t < 1.6 ? (1.6 - p.t) / 1.6 : 0;
      c.save();
      c.translate(x, gy);
      c.scale(1 / Math.sqrt(st), st);
      leaf(c, -3, -38, 26, 11, -0.55 + sway * 0.12, "#4cbb3e");
      leaf(c, 3, -38, 28, 11, 0.45 - sway * 0.12, "#3f9f36");
      leaf(c, 0, -40, 20, 8, sway * 0.08, "#5fd04c");
      if (glow > 0) {
        ell(c, 0, -20, 30 + glow * 6, 28 + glow * 6);
        c.fillStyle = `rgba(120,210,255,${glow * 0.35})`;
        c.fill();
      }
      c.beginPath();
      c.moveTo(-2, -2);
      c.quadraticCurveTo(0, 10, 2, 12);
      c.quadraticCurveTo(3, 6, 4, -2);
      fs(c, "#fff1e6", 2);
      ell(c, 0, -20, 22, 20);
      fs(c, "#e8436a");
      ell(c, -8, -28, 7, 5, -0.5);
      c.fillStyle = "rgba(255,180,200,.7)";
      c.fill();
      c.beginPath();
      c.moveTo(-14, -6);
      c.quadraticCurveTo(0, 2, 14, -6);
      c.lineWidth = 0;
      c.fillStyle = "#fff1e6";
      c.fill();
      eye(c, -7, -22, 5, 0.2, 0.1, glow > 0.7);
      eye(c, 7, -22, 5, 0.2, 0.1, glow > 0.7);
      cheek(c, -13, -14, 4);
      cheek(c, 13, -14, 4);
      c.beginPath();
      c.arc(0, -15, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      c.lineWidth = 2.4;
      c.strokeStyle = OUT;
      c.stroke();
      c.restore();
      break;
    }
    case "zucca": {
      shadow(c, x, gy + 2, 34);
      const dmg = 1 - p.hp;
      c.save();
      c.translate(x, gy);
      c.beginPath();
      c.moveTo(-2, -50);
      c.quadraticCurveTo(2, -60, 9, -62);
      c.lineWidth = 7;
      c.strokeStyle = OUT;
      c.stroke();
      c.lineWidth = 4;
      c.strokeStyle = "#6b8f2a";
      c.stroke();
      leaf(c, 6, -52, 16, 8, 1.1 + sway * 0.1, "#5ea844");
      ell(c, -18, -24, 18, 26);
      fs(c, "#d9741a");
      ell(c, 18, -24, 18, 26);
      fs(c, "#d9741a");
      ell(c, 0, -25, 21, 28);
      fs(c, "#ee8a1c");
      ell(c, -6, -36, 6, 9, 0.2);
      c.fillStyle = "rgba(255,210,140,.55)";
      c.fill();
      // faccia decisa
      brow(c, -8, -32, 6, -3);
      brow(c, 9, -32, 6, 3);
      eye(c, -7, -25, 4.5, 0.5, 0.2);
      eye(c, 9, -25, 4.5, 0.5, 0.2);
      c.beginPath();
      c.moveTo(-6, -12);
      c.quadraticCurveTo(2, -15, 10, -12);
      c.lineWidth = 2.6;
      c.strokeStyle = OUT;
      c.stroke();
      if (dmg > 0.33) crack(c, -22, -36, 1);
      if (dmg > 0.6) crack(c, 20, -14, -1), crack(c, 4, -48, 1);
      if (dmg > 0.8) crack(c, -16, -10, 1);
      c.restore();
      break;
    }
    case "peperoncino": {
      shadow(c, x, gy + 2, 20);
      const armK = Math.max(0, 1 - p.t / 0.9); // 0 -> 1 mentre si carica
      const puff = 1 + armK * 0.35 + Math.sin(time * 50) * armK * 0.04;
      c.save();
      c.translate(x + Math.sin(time * 60) * armK * 2, gy);
      c.scale(puff, puff);
      c.rotate(sway * 0.05);
      c.beginPath();
      c.moveTo(-6, -50);
      c.quadraticCurveTo(-2, -60, 6, -60);
      c.lineWidth = 6;
      c.strokeStyle = OUT;
      c.stroke();
      c.lineWidth = 3.5;
      c.strokeStyle = "#3f9f36";
      c.stroke();
      c.beginPath();
      c.moveTo(-14, -48);
      c.bezierCurveTo(-18, -54, 4, -56, 8, -48);
      c.bezierCurveTo(16, -30, 12, -8, -4, 2);
      c.bezierCurveTo(4, -14, -10, -30, -14, -48);
      const r = Math.round(227 + armK * 28);
      fs(c, `rgb(${r},${Math.round(39 + armK * 90)},${Math.round(30 + armK * 20)})`);
      c.beginPath();
      c.moveTo(-8, -46);
      c.quadraticCurveTo(-4, -36, 2, -30);
      c.lineWidth = 3;
      c.strokeStyle = "rgba(255,190,170,.6)";
      c.stroke();
      brow(c, -6, -42, 5, -2.5);
      brow(c, 6, -42, 5, 2.5);
      eye(c, -5, -36, 4, 0.5);
      eye(c, 6, -36, 4, 0.5);
      c.beginPath();
      c.moveTo(-4, -26);
      c.lineTo(0, -28);
      c.lineTo(4, -26);
      c.lineTo(8, -28);
      c.lineWidth = 2.2;
      c.strokeStyle = OUT;
      c.stroke();
      c.restore();
      if (armK > 0) {
        for (let i = 0; i < 3; i++) {
          const a = time * 8 + i * 2.1;
          ell(c, Math.cos(a) * 20, gy - 30 + Math.sin(a) * 18, 2.5, 2.5);
          c.fillStyle = "#ffd35c";
          c.fill();
        }
      }
      break;
    }
    case "cavolo": {
      shadow(c, x, gy + 2, 26);
      c.save();
      c.translate(x, gy);
      // braccio-foglia che lancia
      const arm = -0.2 - p.kick * 1.6 + sway * 0.05;
      c.save();
      c.translate(-6, -30);
      c.rotate(arm);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(-18, -6, -24, -24);
      c.lineWidth = 6;
      c.strokeStyle = OUT;
      c.stroke();
      c.lineWidth = 3.5;
      c.strokeStyle = "#5ea844";
      c.stroke();
      if (p.kick < 0.5) {
        ell(c, -25, -30, 9, 8);
        fs(c, "#a6e07c", 2.2);
        c.beginPath();
        c.arc(-25, -30, 5, 0.2, 2.6);
        c.lineWidth = 1.5;
        c.strokeStyle = "#5ea844";
        c.stroke();
      }
      c.restore();
      ell(c, -16, -18, 14, 14);
      fs(c, "#6fbf52");
      ell(c, 16, -18, 14, 14);
      fs(c, "#6fbf52");
      ell(c, 0, -24, 20, 20);
      fs(c, "#8fd16a");
      c.beginPath();
      c.arc(0, -24, 12, 0.3, 2.8);
      c.lineWidth = 2;
      c.strokeStyle = "#4f9a3a";
      c.stroke();
      c.beginPath();
      c.moveTo(0, -44);
      c.lineTo(0, -10);
      c.stroke();
      ell(c, -16, -8, 12, 9);
      fs(c, "#7ccb5c", 2.4);
      ell(c, 16, -8, 12, 9);
      fs(c, "#7ccb5c", 2.4);
      eye(c, -7, -28, 4.5, 0.6);
      eye(c, 8, -28, 4.5, 0.6);
      c.beginPath();
      c.arc(1, -20, 4, 0.1 * Math.PI, 0.9 * Math.PI);
      c.lineWidth = 2.2;
      c.strokeStyle = OUT;
      c.stroke();
      c.restore();
      break;
    }
    case "cipolla": {
      shadow(c, x, gy + 2, 22);
      c.save();
      c.translate(x, gy);
      c.rotate(sway * 0.04);
      leaf(c, -2, -52, 20, 5, -0.25 + sway * 0.15, "#5fb04a");
      leaf(c, 2, -52, 24, 5, 0.2 - sway * 0.1, "#4c9c3c");
      c.beginPath();
      c.moveTo(0, -56);
      c.bezierCurveTo(10, -44, 26, -34, 24, -16);
      c.bezierCurveTo(22, 0, -22, 0, -24, -16);
      c.bezierCurveTo(-26, -34, -10, -44, 0, -56);
      fs(c, "#a64ca6");
      for (const k of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, -54);
        c.bezierCurveTo(k * 12, -40, k * 16, -20, k * 8, -2);
        c.lineWidth = 1.8;
        c.strokeStyle = "#7a347e";
        c.stroke();
      }
      ell(c, -10, -30, 4, 8, 0.3);
      c.fillStyle = "rgba(240,190,240,.55)";
      c.fill();
      c.beginPath();
      c.moveTo(-4, 0);
      c.lineTo(-6, 6);
      c.moveTo(0, 0);
      c.lineTo(0, 7);
      c.moveTo(4, 0);
      c.lineTo(6, 6);
      c.lineWidth = 1.8;
      c.strokeStyle = "#e9dcc6";
      c.stroke();
      brow(c, -8, -32, 5, 2.5);
      brow(c, 8, -32, 5, -2.5);
      eye(c, -7, -25, 4.5, 0, 0.4);
      eye(c, 8, -25, 4.5, 0, 0.4);
      c.beginPath();
      c.moveTo(-5, -12);
      c.quadraticCurveTo(0, -17, 5, -12);
      c.lineWidth = 2.2;
      c.strokeStyle = OUT;
      c.stroke();
      // lacrime
      for (const k of [-1, 1]) {
        const ty = ((time * 0.9 + (k > 0 ? 0.5 : 0) + p.uid * 0.37) % 1) * 14;
        ell(c, k * 11, -20 + ty, 2.2, 3);
        c.fillStyle = "#7fd3ff";
        c.fill();
      }
      c.restore();
      break;
    }
    case "cetriolo": {
      shadow(c, x, gy + 2, 22);
      const sq = 1 + p.kick * 0.12;
      c.save();
      c.translate(x, gy);
      c.scale(1 / sq, sq);
      c.rotate(sway * 0.03);
      rr(c, -15, -60, 30, 62, 15);
      fs(c, "#3f9b4b");
      rr(c, -9, -54, 8, 46, 4);
      c.fillStyle = "rgba(170,240,170,.45)";
      c.fill();
      for (const [bx, by] of [
        [-9, -48],
        [6, -52],
        [9, -14],
        [-8, -10],
        [-2, -4],
        [10, -30],
      ]) {
        ell(c, bx, by, 1.8, 1.8);
        c.fillStyle = "#2a6e33";
        c.fill();
      }
      // brina in testa
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        c.moveTo(0, -60);
        c.lineTo(Math.cos(a) * 9, -60 + Math.sin(a) * 9);
      }
      c.lineWidth = 3;
      c.strokeStyle = "#e8fbff";
      c.stroke();
      c.lineWidth = 1.2;
      c.strokeStyle = "#7cc8e8";
      c.stroke();
      eye(c, -4, -40, 5, 0.6);
      eye(c, 8, -40, 5, 0.6);
      ell(c, 13 + p.kick * 2, -28, 3.6 + p.kick, 4);
      fs(c, "#1f4f2a", 2);
      c.restore();
      mound(c, x, gy, 17);
      break;
    }
  }
  c.restore();
}

function crack(c: Ctx, x: number, y: number, k: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + 6 * k, y + 5);
  c.lineTo(x + 3 * k, y + 10);
  c.lineTo(x + 9 * k, y + 15);
  c.lineWidth = 2.2;
  c.strokeStyle = OUT;
  c.stroke();
}

// ---------- gnomi ----------
export interface GnomePose {
  kind: GnomeId;
  phase: number;
  state: string;
  st: number;
  armor: number;
  maxArmor: number;
  hp: number;
  maxHp: number;
  slow: number;
  jumped: boolean;
  uid: number;
}

const HAT: Record<GnomeId, string> = {
  base: "#d8362f",
  vaso: "#2f8ad8",
  carriola: "#e0a21e",
  molla: "#29a37a",
  gnomone: "#7b3fb8",
  re: "#c22a3a",
};

// x, y = centro fila; i piedi sono a y + 30. Guarda a sinistra.
export function drawGnome(c: Ctx, g: GnomePose, x: number, y: number, time: number) {
  if (art("g-base")) return gnomeSprite(c, g, x, y);
  const big = g.kind === "gnomone" ? 1.4 : g.kind === "re" ? 1.8 : 1;
  const walk = g.state === "walk" || g.state === "cross";
  const ph = g.phase * (g.kind === "carriola" && g.armor > 0 ? 1.6 : 1) * 2.6;
  const bob = walk ? Math.abs(Math.sin(ph)) * 3 : 0;
  const eat = g.state === "eat" ? Math.sin(g.st * 12) : 0;
  const fy = y + 30;
  shadow(c, x, fy + 1, 20 * big);
  c.save();
  c.translate(x, fy);
  c.scale(big, big);
  const springs = g.kind === "molla" && !g.jumped;
  if (springs || g.state === "jump") c.translate(0, -12);
  // gambe
  const lg = walk ? Math.sin(ph) * 6 : 0;
  for (const [k, off] of [
    [1, -lg],
    [-1, lg],
  ] as const) {
    c.beginPath();
    c.moveTo(k * 5, -18);
    c.lineTo(k * 5 + off, -4);
    c.lineWidth = 7;
    c.strokeStyle = OUT;
    c.stroke();
    c.lineWidth = 4;
    c.strokeStyle = "#5c7a4e";
    c.stroke();
    ell(c, k * 5 + off - 3, -3, 6.5, 4);
    fs(c, "#5a3b26", 2.2);
    if (springs || g.state === "jump") {
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        c.moveTo(k * 5 + off - 6, 1 + i * 3);
        c.lineTo(k * 5 + off + 2, 2.5 + i * 3);
      }
      c.lineWidth = 2.4;
      c.strokeStyle = "#c9d1d8";
      c.stroke();
    }
  }
  const lean = g.kind === "carriola" && g.armor > 0 ? 0.22 : walk ? 0.08 + Math.sin(ph * 0.5) * 0.03 : 0.12 + eat * 0.06;
  c.translate(0, -16 - bob);
  c.rotate(-lean);
  // braccio dietro
  const reach = g.kind === "carriola" && g.armor > 0 ? 0 : Math.sin(ph * 0.5 + 1) * 0.15;
  arm(c, 4, -22, -0.9 + reach, g);
  // corpo: tunica
  c.beginPath();
  c.moveTo(-11, -26);
  c.lineTo(11, -26);
  c.lineTo(15, 2);
  c.quadraticCurveTo(0, 6, -15, 2);
  c.closePath();
  fs(c, g.kind === "re" ? "#3a2a66" : g.kind === "gnomone" ? "#4a5a2c" : "#3e6db5");
  rr(c, -14, -8, 28, 5, 2);
  fs(c, "#4a2e1a", 2);
  rr(c, -4, -9, 8, 7, 1.5);
  fs(c, "#e8c54a", 1.6);
  // strappi / toppe
  c.beginPath();
  c.moveTo(6, -20);
  c.lineTo(9, -16);
  c.lineTo(5, -14);
  c.lineWidth = 1.6;
  c.strokeStyle = OUT;
  c.stroke();
  if (g.kind === "re") {
    // mantello
    c.beginPath();
    c.moveTo(8, -26);
    c.quadraticCurveTo(26, -10, 22 + Math.sin(time * 3) * 2, 6);
    c.lineTo(10, 4);
    c.closePath();
    fs(c, "#c22a3a", 2.4);
  }
  // testa
  c.save();
  c.translate(-2 + eat * 2, -32 + eat * 1.5);
  c.rotate(eat * 0.1);
  ell(c, 0, 0, 13, 12);
  fs(c, "#a9c49a");
  // barba sfilacciata
  c.beginPath();
  c.moveTo(-13, -1);
  c.quadraticCurveTo(-16, 14, -8, 20);
  c.lineTo(-5, 15);
  c.lineTo(-2, 22);
  c.lineTo(2, 15);
  c.lineTo(6, 20);
  c.quadraticCurveTo(14, 12, 12, 0);
  c.quadraticCurveTo(0, 6, -13, -1);
  fs(c, "#e4ddcb", 2.4);
  if (g.state === "eat") {
    ell(c, -5, 8, 4, 2 + Math.abs(eat) * 3);
    fs(c, "#3a1410", 1.8);
  }
  // naso
  ell(c, -8, 1, 5, 4.2);
  fs(c, "#c99a8a", 2.2);
  // occhiaie da zombie e una cucitura sulla guancia
  ell(c, -6, -4, 10, 6);
  c.fillStyle = "rgba(60,80,50,.45)";
  c.fill();
  c.beginPath();
  c.moveTo(4, 2);
  c.lineTo(10, -2);
  for (const k of [5.5, 8]) (c.moveTo(k, -2.5), c.lineTo(k + 1.5, 2));
  c.lineWidth = 1.3;
  c.strokeStyle = "#4a3a30";
  c.stroke();
  // occhi che brillano
  const sad = g.state === "cross";
  eyeZ(c, -8, -5, 3.6, sad, time);
  eyeZ(c, 2, -5, 2.8, sad, time);
  c.beginPath();
  c.moveTo(-1, -9);
  c.lineTo(5, -8);
  c.lineWidth = 2;
  c.strokeStyle = OUT;
  c.stroke();
  if (sad) {
    const tt = (time * 2) % 1;
    ell(c, -12, -2 + tt * 12, 2, 3);
    c.fillStyle = "#7fd3ff";
    c.fill();
  }
  // cappello a punta, la punta ciondola
  const flop = Math.sin(ph * 0.5) * 3 + (g.state === "jump" ? 6 : 0);
  c.beginPath();
  c.moveTo(-14, -6);
  c.quadraticCurveTo(-6, -30, 8 + flop, -34);
  c.quadraticCurveTo(10, -18, 13, -6);
  c.quadraticCurveTo(0, -2, -14, -6);
  fs(c, HAT[g.kind]);
  c.beginPath();
  c.moveTo(-6, -12);
  c.lineTo(-2, -17);
  c.lineWidth = 1.6;
  c.strokeStyle = "rgba(0,0,0,.35)";
  c.stroke();
  if (g.kind === "vaso" && g.armor > 0) {
    // vaso di coccio rovesciato
    const k = g.armor / g.maxArmor;
    c.beginPath();
    c.moveTo(-16, -9);
    c.lineTo(15, -9);
    c.lineTo(11, -33);
    c.lineTo(-12, -33);
    c.closePath();
    fs(c, "#c8643a");
    rr(c, -18, -13, 35, 7, 2);
    fs(c, "#b2532d", 2.4);
    ell(c, -6, -23, 3, 6, 0.1);
    c.fillStyle = "rgba(255,190,150,.4)";
    c.fill();
    if (k < 0.66) crack(c, -9, -31, 1);
    if (k < 0.33) crack(c, 6, -29, -1), crack(c, -2, -21, 1);
  }
  if (g.kind === "re") {
    c.beginPath();
    c.moveTo(-10, -10);
    c.lineTo(-10, -22);
    c.lineTo(-5, -16);
    c.lineTo(0, -25);
    c.lineTo(5, -16);
    c.lineTo(10, -22);
    c.lineTo(10, -10);
    c.closePath();
    fs(c, "#f2c230", 2.2);
    ell(c, 0, -13, 2, 2);
    c.fillStyle = "#e23a5a";
    c.fill();
  }
  c.restore();
  // braccio davanti
  arm(c, -8, -22, -1.35 - reach + eat * 0.3, g);
  c.restore();
  if (g.kind === "carriola" && g.armor > 0) barrow(c, x - 34, fy, g.armor / g.maxArmor, ph);
  if (g.kind === "gnomone") rake(c, x, fy, big, ph);
  if (g.kind === "re") scepter(c, x, fy, big, g);
  if (g.slow > 0) {
    // brina
    c.save();
    c.globalAlpha = Math.min(1, g.slow) * 0.28;
    ell(c, x, fy - 28 * big, 18 * big, 30 * big);
    c.fillStyle = "#9fe2ff";
    c.fill();
    c.restore();
  }
}

function eyeZ(c: Ctx, x: number, y: number, r: number, sad: boolean, time: number) {
  ell(c, x, y, r + 1.5, r + 1.5);
  c.fillStyle = "rgba(255,230,90,.35)";
  c.fill();
  ell(c, x, y, r, sad ? r * 0.6 : r);
  fs(c, "#ffe45c", 1.6);
  ell(c, x - 0.6, y, r * 0.35, r * 0.35 + Math.sin(time * 3) * 0.2);
  c.fillStyle = "#6a1a10";
  c.fill();
}

function arm(c: Ctx, x: number, y: number, ang: number, g: GnomePose) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, 16);
  c.lineWidth = 7.5;
  c.strokeStyle = OUT;
  c.stroke();
  c.lineWidth = 4.5;
  c.strokeStyle = g.kind === "re" ? "#3a2a66" : "#3e6db5";
  c.stroke();
  ell(c, 0, 18, 4.2, 4.2);
  fs(c, "#a9c49a", 2);
  c.restore();
}

function barrow(c: Ctx, x: number, fy: number, k: number, ph: number) {
  c.save();
  c.translate(x, fy);
  // ruota
  ell(c, -10, -7, 8, 8);
  fs(c, "#3b3b3b", 2.4);
  c.beginPath();
  const a = -ph * 2;
  c.moveTo(-10 + Math.cos(a) * 6, -7 + Math.sin(a) * 6);
  c.lineTo(-10 - Math.cos(a) * 6, -7 - Math.sin(a) * 6);
  c.lineWidth = 2;
  c.strokeStyle = "#999";
  c.stroke();
  // cassone
  c.beginPath();
  c.moveTo(-22, -30);
  c.lineTo(20, -28);
  c.lineTo(14, -10);
  c.lineTo(-12, -10);
  c.closePath();
  fs(c, k > 0.5 ? "#4f86a8" : "#5d7f92");
  c.beginPath();
  c.moveTo(-20, -30);
  c.quadraticCurveTo(0, -42, 18, -28);
  fs(c, "#6b4428", 2.2);
  // manici
  c.beginPath();
  c.moveTo(16, -24);
  c.lineTo(34, -18);
  c.lineWidth = 3.5;
  c.strokeStyle = OUT;
  c.stroke();
  if (k < 0.6) crack(c, -6, -28, 1);
  if (k < 0.3) crack(c, 8, -26, -1);
  c.restore();
}

function rake(c: Ctx, x: number, fy: number, s: number, ph: number) {
  c.save();
  c.translate(x + 6 * s, fy - 40 * s);
  c.rotate(-0.5 + Math.sin(ph * 0.5) * 0.06);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -46);
  c.lineWidth = 6;
  c.strokeStyle = OUT;
  c.stroke();
  c.lineWidth = 3.5;
  c.strokeStyle = "#9a6a3a";
  c.stroke();
  rr(c, -12, -52, 24, 6, 2);
  fs(c, "#8d969c", 2);
  c.beginPath();
  for (let i = -10; i <= 10; i += 5) {
    c.moveTo(i, -46);
    c.lineTo(i, -40);
  }
  c.lineWidth = 2;
  c.strokeStyle = OUT;
  c.stroke();
  c.restore();
}

function scepter(c: Ctx, x: number, fy: number, s: number, g: GnomePose) {
  const up = g.state === "smash" ? Math.min(1, g.st / 0.8) : 0;
  const slam = g.state === "smash" && g.st > 0.8 ? Math.min(1, (g.st - 0.8) / 0.15) : 0;
  c.save();
  c.translate(x - 8 * s, fy - 44 * s);
  c.rotate(-0.4 - up * 1.6 + slam * 2.2);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(-8, -40);
  c.lineWidth = 7;
  c.strokeStyle = OUT;
  c.stroke();
  c.lineWidth = 4;
  c.strokeStyle = "#e0b02a";
  c.stroke();
  ell(c, -9, -46, 9, 9);
  fs(c, "#7a52c8", 2.4);
  ell(c, -11, -49, 3, 3);
  c.fillStyle = "rgba(255,255,255,.6)";
  c.fill();
  c.restore();
}

// ---------- oggetti ----------
export function drawDrop(c: Ctx, x: number, y: number, r: number, time: number, alpha = 1) {
  if (drawDropArt(c, x, y, r, time, alpha)) return;
  c.save();
  c.globalAlpha = alpha;
  const b = Math.sin(time * 5) * 0.06;
  c.translate(x, y);
  c.scale(1 + b, 1 - b);
  ell(c, 0, 0, r * 1.5, r * 1.5);
  c.fillStyle = "rgba(140,220,255,.25)";
  c.fill();
  c.beginPath();
  c.moveTo(0, -r * 1.35);
  c.bezierCurveTo(r * 0.5, -r * 0.6, r, -r * 0.1, r, r * 0.25);
  c.arc(0, r * 0.25, r, 0, Math.PI);
  c.bezierCurveTo(-r, -r * 0.1, -r * 0.5, -r * 0.6, 0, -r * 1.35);
  const gr = c.createLinearGradient(0, -r, 0, r);
  gr.addColorStop(0, "#8fe3ff");
  gr.addColorStop(1, "#2e8fe0");
  fs(c, gr, Math.max(1.6, r * 0.14));
  ell(c, -r * 0.35, -r * 0.05, r * 0.22, r * 0.38, 0.3);
  c.fillStyle = "rgba(255,255,255,.85)";
  c.fill();
  c.restore();
}

export function drawSprinkler(c: Ctx, x: number, y: number, state: string, time: number) {
  // irrigatore a fine fila, collegato al tubo
  c.save();
  c.translate(x, y);
  if (state === "used") c.globalAlpha = 0.35;
  rr(c, -9, 10, 18, 12, 3);
  fs(c, "#4a5560", 2.4);
  rr(c, -4, -4, 8, 16, 2);
  fs(c, "#c7ccd1", 2.2);
  c.save();
  c.translate(0, -6);
  c.rotate(state === "run" ? time * 20 : Math.sin(time * 1.5) * 0.15);
  rr(c, -12, -3, 24, 6, 3);
  fs(c, "#e8b923", 2.2);
  c.restore();
  ell(c, 0, -6, 3, 3);
  fs(c, "#555", 1.5);
  c.restore();
}

export function drawHoe(c: Ctx, x: number, y: number, s: number) {
  if (spr(c, "zappa", x, y, 52 * s, 0.5, 0.5)) return;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.rotate(-0.6);
  c.beginPath();
  c.moveTo(0, 26);
  c.lineTo(0, -22);
  c.lineWidth = 7;
  c.strokeStyle = OUT;
  c.stroke();
  c.lineWidth = 4;
  c.strokeStyle = "#a8753f";
  c.stroke();
  c.beginPath();
  c.moveTo(-2, -24);
  c.lineTo(14, -26);
  c.lineTo(16, -14);
  c.lineTo(4, -16);
  c.closePath();
  fs(c, "#9aa4ab", 2.4);
  c.restore();
}

// annaffiatoio per il contatore dell'acqua
export function drawCan(c: Ctx, x: number, y: number, s: number) {
  if (spr(c, "annaffiatoio", x + 6 * s, y, 40 * s, 0.5, 0.5)) return;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(10, -4);
  c.lineTo(28, -18);
  c.lineTo(31, -14);
  c.lineTo(14, 4);
  fs(c, "#2f9ad0", 2.4);
  rr(c, -16, -12, 28, 24, 5);
  fs(c, "#46b3e6");
  c.beginPath();
  c.arc(-2, -12, 10, Math.PI, 0);
  c.lineWidth = 6;
  c.strokeStyle = OUT;
  c.stroke();
  c.lineWidth = 3;
  c.strokeStyle = "#46b3e6";
  c.stroke();
  rr(c, -12, -8, 6, 16, 3);
  c.fillStyle = "rgba(255,255,255,.5)";
  c.fill();
  c.restore();
}

export const VEG_COLOR: Record<VegId, string> = {
  carota: "#f28a1e",
  ravanello: "#e8436a",
  zucca: "#ee8a1c",
  peperoncino: "#e3271e",
  cavolo: "#6fbf52",
  cipolla: "#a64ca6",
  cetriolo: "#3f9b4b",
};

// ---------- sprite dipinti (v04) ----------
const VEG_H: Record<VegId, number> = { carota: 80, ravanello: 72, zucca: 70, peperoncino: 76, cavolo: 58, cipolla: 78, cetriolo: 78 };

function vegSprite(c: Ctx, kind: VegId, gy: number, time: number, p: VegPose, sway: number) {
  shadow(c, 0, gy + 4, kind === "zucca" || kind === "cavolo" ? 32 : 24);
  let sq = 1 + p.kick * 0.12;
  let shake = 0;
  let glow = 0;
  if (kind === "ravanello") {
    sq = 1 + p.kick * 0.18;
    glow = p.t < 1.6 ? (1.6 - p.t) / 1.6 : 0;
  }
  if (kind === "peperoncino") {
    const armK = Math.max(0, 1 - p.t / 0.9);
    sq = 1 + armK * 0.35;
    shake = armK * Math.sin(time * 60) * 2.5;
    glow = armK;
  }
  c.save();
  c.translate(shake, gy + 8);
  if (glow > 0) {
    ell(c, 0, -34, 34 + glow * 10, 34 + glow * 10);
    c.fillStyle = kind === "peperoncino" ? `rgba(255,90,30,${0.45 * glow})` : `rgba(140,220,255,${0.5 * glow})`;
    c.fill();
  }
  c.scale(1 / Math.sqrt(sq), sq);
  c.rotate(sway * 0.035);
  const name: ArtName = kind === "zucca" && p.hp < 0.5 ? "zucca-rotta" : kind;
  // sprite col mucchietto di terra: la base è 8 px sotto la terra
  spr(c, name, 0, 0, VEG_H[kind], kind === "cavolo" ? 0.42 : 0.5);
  c.restore();
}

const GNOME_SPR: Record<GnomeId, { h: number; ax: number }> = {
  base: { h: 86, ax: 0.55 },
  vaso: { h: 86, ax: 0.55 },
  carriola: { h: 88, ax: 0.62 },
  molla: { h: 112, ax: 0.55 },
  gnomone: { h: 120, ax: 0.58 },
  re: { h: 150, ax: 0.52 },
};

function gnomeSprite(c: Ctx, g: GnomePose, x: number, y: number) {
  const walk = g.state === "walk" || g.state === "cross";
  const fast = g.kind === "carriola" && g.armor > 0;
  const ph = g.phase * (fast ? 1.6 : 1) * 2.6;
  const big = g.kind === "gnomone" ? 1.4 : g.kind === "re" ? 1.8 : 1;
  const fy = y + 30;
  let name: ArtName = "g-base";
  let h = GNOME_SPR[g.kind].h;
  let ax = GNOME_SPR[g.kind].ax;
  if (g.kind === "vaso") name = g.armor > 0 ? "g-vaso" : "g-blu";
  else if (g.kind === "carriola") name = g.armor > 0 ? "g-carriola" : "g-gialla";
  else if (g.kind === "molla") name = !g.jumped ? "g-molla" : "g-verde";
  else if (g.kind === "gnomone") name = "g-gnomone";
  else if (g.kind === "re") name = "g-re";
  if (name === "g-blu" || name === "g-gialla" || name === "g-verde") {
    h = 86;
    ax = 0.55;
  }
  const springs = g.kind === "molla" && !g.jumped;
  let lift = 0;
  if (springs) lift = Math.abs(Math.sin(ph * 1.2)) * 14;
  if (g.state === "jump") lift = 28;
  const bob = walk && !springs ? Math.abs(Math.sin(ph)) * 3 : 0;
  const eat = g.state === "eat" ? Math.sin(g.st * 12) : 0;
  let rot = walk && !springs ? Math.sin(ph) * 0.05 : 0;
  if (g.state === "eat") rot = -0.1 - eat * 0.06;
  let sx = 1;
  let sy = 1;
  if (g.state === "smash") {
    const up = Math.min(1, g.st / 0.8);
    const slam = g.st > 0.8 ? Math.min(1, (g.st - 0.8) / 0.15) : 0;
    rot = up * 0.18 - slam * 0.38;
    sy = 1 + up * 0.06 - slam * 0.1;
    sx = 1 / sy;
  }
  if (g.state === "cross") rot += 0.06;
  shadow(c, x, fy + 1, 20 * big * (1 - lift / 80));
  c.save();
  c.translate(x, fy - bob - lift);
  c.rotate(rot);
  c.scale(sx, sy);
  const tint = g.slow > 0 ? "rgba(140,215,255,.42)" : undefined;
  spr(c, name, 0, 4, h, ax, 1, false, tint);
  c.restore();
}

export function drawDropArt(c: Ctx, x: number, y: number, r: number, time: number, alpha = 1): boolean {
  if (!art("goccia")) return false;
  c.save();
  c.globalAlpha = alpha;
  const b = Math.sin(time * 5) * 0.06;
  c.translate(x, y);
  c.scale(1 + b, 1 - b);
  ell(c, 0, 0, r * 1.6, r * 1.6);
  c.fillStyle = "rgba(140,220,255,.28)";
  c.fill();
  spr(c, "goccia", 0, r * 0.15, r * 2.6, 0.5, 0.5);
  c.restore();
  return true;
}
