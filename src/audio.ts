// Musica ed effetti con Web Audio, niente file. Melodia originale da marimba con basso pizzicato e percussioni leggere;
// ogni livello cambia tonalità e passo, le ondate enormi aggiungono la batteria.

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let noiseBuf: AudioBuffer;
let muted = false;
const VOL = 0.55;
const MUTE_KEY = "orto-assediato-muted";

try {
  muted = localStorage.getItem(MUTE_KEY) === "1";
} catch {
  /* niente storage */
}

export function initAudio() {
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : VOL;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.0001;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.7;
  sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function toggleMute() {
  muted = !muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* pazienza */
  }
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : VOL, ctx.currentTime, 0.02);
  return muted;
}
export const isMuted = () => muted;

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function tone(bus: GainNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, attack = 0.005) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.03);
}

function noise(bus: GainNode, t: number, dur: number, vol: number, freq = 3000, type: BiquadFilterType = "bandpass", q = 1, f1 = 0) {
  if (!ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(bus);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.03);
}

// ---------- musica ----------
type Mood = { bpm: number; root: number; minor: boolean };
const MOODS: Record<string, Mood> = {
  menu: { bpm: 96, root: 65, minor: false },
  day: { bpm: 112, root: 67, minor: false },
  noon: { bpm: 116, root: 69, minor: false },
  sunset: { bpm: 108, root: 64, minor: true },
  rain: { bpm: 118, root: 62, minor: true },
  fog: { bpm: 100, root: 64, minor: true },
  storm: { bpm: 126, root: 62, minor: true },
};
const MAJ = [0, 2, 4, 5, 7, 9, 11];
const MIN = [0, 2, 3, 5, 7, 8, 10];
// melodia: gradi della scala (null = pausa), 4 battute da 16 sedicesimi
const _ = null;
const MEL: (number | null)[] = [
  4, _, 2, _, 4, 5, 4, _, 2, _, 0, _, 1, 2, _, _,
  5, _, 4, _, 2, _, 4, 5, 7, _, 6, 5, 4, _, _, _,
  4, _, 2, _, 4, 5, 4, _, 7, _, 8, 7, 5, 4, _, 2,
  1, _, 2, 4, _, 2, 1, _, 0, _, _, _, -1, 0, _, _,
];
const MEL_B: (number | null)[] = [
  7, _, _, 6, 5, _, 4, _, 5, _, _, 4, 2, _, 0, _,
  1, _, 2, _, 4, _, 2, _, 1, _, _, _, -3, _, _, _,
  7, _, _, 6, 5, _, 4, _, 5, _, 7, _, 9, _, 8, 7,
  6, _, 4, _, 5, _, 6, _, 7, _, _, _, _, _, _, _,
];
const CHORDS = [0, 3, 4, 0, 5, 1, 4, 4]; // gradi delle radici per battuta (8 battute)

let mood: Mood = MOODS.menu;
let playing = false;
let step = 0;
let nextT = 0;
let timer = 0;
let drums = 0; // 0..1
let paused = false;

function deg(d: number, sc: number[]) {
  const o = Math.floor(d / 7);
  const i = ((d % 7) + 7) % 7;
  return sc[i] + o * 12;
}

function schedule() {
  if (!ctx || !playing) return;
  const spb = 60 / mood.bpm / 4;
  while (nextT < ctx.currentTime + 0.15) {
    if (!paused) playStep(step, nextT, spb);
    nextT += spb;
    step = (step + 1) % 128;
  }
}

function playStep(s: number, t: number, spb: number) {
  const sc = mood.minor ? MIN : MAJ;
  const bar = Math.floor(s / 16) % 8;
  const i = s % 16;
  const melody = bar < 4 ? MEL : MEL_B;
  const m = melody[(bar % 4) * 16 + i];
  const root = mood.root;
  const ch = CHORDS[bar];
  if (m !== null) {
    const f = hz(root + deg(m, sc));
    tone(musicBus, "sine", f, f, t, 0.32, 0.22);
    tone(musicBus, "triangle", f * 2, f * 2, t, 0.09, 0.05);
  }
  // basso pizzicato
  if (i % 4 === 0) {
    const n = root - 24 + deg(ch + (i === 8 ? 4 : 0), sc);
    tone(musicBus, "triangle", hz(n), hz(n), t, spb * 3, 0.32);
  }
  // accordo a sbuffi in levare
  if (i % 4 === 2) for (const k of [0, 2, 4]) tone(musicBus, "square", hz(root - 12 + deg(ch + k, sc)), hz(root - 12 + deg(ch + k, sc)), t, 0.07, 0.025);
  // percussioni
  if (i % 2 === 1) noise(musicBus, t, 0.03, 0.05, 8000, "highpass");
  if (drums > 0) {
    if (i % 8 === 0) tone(musicBus, "sine", 140, 45, t, 0.18, 0.5 * drums);
    if (i % 8 === 4) noise(musicBus, t, 0.12, 0.25 * drums, 1800, "bandpass", 0.8);
    if (i % 16 === 14) tone(musicBus, "sine", 140, 45, t, 0.15, 0.35 * drums);
  }
}

export function startMusic(name: string) {
  if (!ctx) return;
  mood = MOODS[name] ?? MOODS.day;
  drums = name === "storm" ? 0.5 : 0;
  paused = false;
  if (!playing) {
    playing = true;
    step = 0;
    nextT = ctx.currentTime + 0.08;
    timer = window.setInterval(schedule, 40);
  }
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setTargetAtTime(0.42, ctx.currentTime, 0.3);
}
export function stopMusic() {
  if (!ctx || !playing) return;
  musicBus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
  const c = ctx;
  setTimeout(() => {
    if (c && musicBus.gain.value < 0.01) {
      playing = false;
      clearInterval(timer);
    }
  }, 700);
}
export function setDrums(v: number) {
  drums = v;
}
export function pauseMusic(p: boolean) {
  paused = p;
}

// ---------- effetti ----------
const T = () => (ctx ? ctx.currentTime : 0);
let lastChomp = 0;
let lastShoot = 0;
let lastHit = 0;

export const sfx = {
  click() {
    tone(sfxBus, "triangle", 900, 1200, T(), 0.06, 0.2);
  },
  pick() {
    tone(sfxBus, "triangle", 600, 900, T(), 0.08, 0.25);
  },
  deny() {
    tone(sfxBus, "square", 220, 160, T(), 0.15, 0.12);
  },
  plant() {
    const t = T();
    noise(sfxBus, t, 0.12, 0.4, 500, "lowpass");
    tone(sfxBus, "sine", 220, 90, t, 0.14, 0.5);
    tone(sfxBus, "triangle", 660, 990, t + 0.06, 0.1, 0.12);
  },
  dig() {
    noise(sfxBus, T(), 0.25, 0.4, 900, "bandpass", 1.2, 300);
  },
  shoot(kind: string) {
    const t = T();
    if (t - lastShoot < 0.05) return;
    lastShoot = t;
    if (kind === "cavolo") tone(sfxBus, "sine", 300, 160, t, 0.18, 0.3);
    else if (kind === "cetriolo") tone(sfxBus, "triangle", 1400, 700, t, 0.1, 0.12);
    else tone(sfxBus, "sine", 520, 260, t, 0.08, 0.28);
  },
  hit(armor: boolean, kind: string) {
    const t = T();
    if (t - lastHit < 0.035) return;
    lastHit = t;
    if (armor) tone(sfxBus, "square", 900 + Math.random() * 200, 700, t, 0.06, 0.1);
    else if (kind === "cabbage") noise(sfxBus, t, 0.14, 0.45, 700, "lowpass");
    else if (kind === "ice") (noise(sfxBus, t, 0.08, 0.25, 5000, "highpass"), tone(sfxBus, "sine", 1800, 2400, t, 0.06, 0.06));
    else noise(sfxBus, t, 0.07, 0.35, 1200 + Math.random() * 600, "bandpass", 1.5);
  },
  armor() {
    const t = T();
    noise(sfxBus, t, 0.3, 0.5, 2500, "bandpass", 0.8, 600);
    tone(sfxBus, "square", 700, 300, t, 0.15, 0.08);
  },
  chomp() {
    const t = T();
    if (t - lastChomp < 0.12) return;
    lastChomp = t;
    noise(sfxBus, t, 0.08, 0.35, 600, "bandpass", 2);
    tone(sfxBus, "square", 120, 80, t, 0.06, 0.06);
  },
  eaten() {
    const t = T();
    tone(sfxBus, "sine", 400, 120, t, 0.25, 0.25);
    noise(sfxBus, t, 0.2, 0.3, 900, "lowpass");
  },
  crash() {
    const t = T();
    noise(sfxBus, t, 0.35, 0.6, 1500, "bandpass", 0.6, 300);
    tone(sfxBus, "square", 200, 60, t, 0.2, 0.12);
  },
  boing() {
    const t = T();
    const o = ctx?.createOscillator();
    if (!ctx || !o) return;
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.25);
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 22;
    lg.gain.value = 60;
    lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(sfxBus);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.4);
    lfo.stop(t + 0.4);
  },
  smash() {
    const t = T();
    tone(sfxBus, "sine", 120, 30, t, 0.5, 0.9);
    noise(sfxBus, t, 0.4, 0.6, 400, "lowpass");
  },
  cry() {
    const t = T();
    tone(sfxBus, "triangle", 700, 500, t, 0.18, 0.12);
    tone(sfxBus, "triangle", 650, 420, t + 0.2, 0.25, 0.12);
  },
  fire() {
    const t = T();
    noise(sfxBus, t, 0.9, 0.7, 300, "lowpass", 0.7, 2500);
    tone(sfxBus, "sawtooth", 90, 40, t, 0.6, 0.18);
  },
  drop() {
    tone(sfxBus, "sine", 1200, 1700, T(), 0.08, 0.06);
  },
  collect() {
    const t = T();
    tone(sfxBus, "sine", 700, 1400, t, 0.12, 0.25);
    tone(sfxBus, "sine", 1400, 2100, t + 0.06, 0.1, 0.12);
  },
  sprinkler() {
    const t = T();
    noise(sfxBus, t, 1.6, 0.4, 4000, "bandpass", 0.6, 2000);
    tone(sfxBus, "square", 300, 600, t, 0.2, 0.06);
  },
  groan() {
    if (!ctx) return;
    const t = T();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = "sawtooth";
    const b = 90 + Math.random() * 40;
    o.frequency.setValueAtTime(b, t);
    o.frequency.linearRampToValueAtTime(b * 0.75, t + 0.7);
    f.type = "lowpass";
    f.frequency.value = 700;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(f).connect(g).connect(sfxBus);
    o.start(t);
    o.stop(t + 0.85);
  },
  die() {
    const t = T();
    tone(sfxBus, "triangle", 500, 150, t, 0.3, 0.18);
  },
  wave() {
    const t = T();
    for (let i = 0; i < 3; i++) tone(sfxBus, "sawtooth", hz(50 + i * 7), hz(50 + i * 7), t, 0.6, 0.06, 0.08);
  },
  warn() {
    const t = T();
    for (let k = 0; k < 2; k++) {
      tone(sfxBus, "sawtooth", hz(57), hz(55), t + k * 0.55, 0.45, 0.14, 0.05);
      tone(sfxBus, "sawtooth", hz(64), hz(62), t + k * 0.55, 0.45, 0.1, 0.05);
    }
  },
  won() {
    const t = T();
    [72, 76, 79, 84, 79, 84].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n), t + i * 0.12, 0.3, 0.22));
  },
  lost() {
    const t = T();
    [67, 63, 60, 55].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n * 0.995), t + i * 0.25, 0.4, 0.22));
  },
  unlock() {
    const t = T();
    [79, 83, 86, 91].forEach((n, i) => tone(sfxBus, "sine", hz(n), hz(n), t + i * 0.08, 0.5, 0.18));
  },
};
