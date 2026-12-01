// Grafica dipinta (v04): sprite generati con Codex image_gen (art/raw/gen.sh, stile concept/01-cartoon), scontornati
// da tools/art.sh in art/game e copiati in dist/art dal build. Finché un'immagine non è caricata si usa il disegno
// vettoriale di draw.ts, quindi ogni funzione qui ritorna false se non ha disegnato.
type Ctx = CanvasRenderingContext2D;

const NAMES = [
  "carota", "ravanello", "zucca", "zucca-rotta", "peperoncino", "cavolo", "cipolla", "cetriolo",
  "g-base", "g-vaso", "g-carriola", "g-molla", "g-gnomone", "g-re", "g-gialla", "g-verde", "g-blu",
  "goccia", "irrigatore", "dardo", "palla", "ghiaccio", "zappa", "annaffiatoio", "bustina", "fondale",
] as const;
export type ArtName = (typeof NAMES)[number];

const imgs = new Map<string, HTMLImageElement>();
export const artLoaded = Promise.all(
  NAMES.map(
    (n) =>
      new Promise<void>((ok) => {
        const i = new Image();
        i.onload = i.onerror = () => ok();
        i.src = `art/${n}.png`;
        imgs.set(n, i);
      }),
  ),
);

export function art(n: ArtName): HTMLImageElement | null {
  const i = imgs.get(n);
  return i && i.complete && i.naturalWidth > 0 ? i : null;
}

// copie già ridotte alla dimensione in pixel reali: ridurre un PNG grande a ogni frame costa e sfoca male
const cache = new Map<string, HTMLCanvasElement>();
function scaled(n: string, i: HTMLImageElement, ph: number, tint?: string): CanvasImageSource {
  if (!tint && ph >= i.naturalHeight * 0.8) return i;
  const bucket = Math.max(8, Math.ceil(ph / 6) * 6);
  const key = n + "@" + bucket + (tint ?? "");
  let c = cache.get(key);
  if (c) return c;
  let src: CanvasImageSource = i;
  let w = i.naturalWidth;
  let h = i.naturalHeight;
  // dimezza a passi per una riduzione pulita
  while (h / 2 > bucket) {
    const t = document.createElement("canvas");
    t.width = Math.round(w / 2);
    t.height = Math.round(h / 2);
    const x = t.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, t.width, t.height);
    src = t;
    w = t.width;
    h = t.height;
  }
  c = document.createElement("canvas");
  c.height = bucket;
  c.width = Math.max(1, Math.round((bucket * i.naturalWidth) / i.naturalHeight));
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, c.width, c.height);
  if (tint) {
    x.globalCompositeOperation = "source-atop";
    x.fillStyle = tint;
    x.fillRect(0, 0, c.width, c.height);
  }
  cache.set(key, c);
  return c;
}

// disegna lo sprite alto h (unità logiche) con l'ancora (ax, ay) in (x, y); ay = 1 vuol dire i piedi in y
export function spr(c: Ctx, n: ArtName, x: number, y: number, h: number, ax = 0.5, ay = 1, flip = false, tint?: string): boolean {
  const i = art(n);
  if (!i) return false;
  const m = c.getTransform();
  const s = Math.hypot(m.c, m.d);
  const w = (h * i.naturalWidth) / i.naturalHeight;
  const src = scaled(n, i, Math.ceil(h * s), tint);
  if (flip) {
    c.save();
    c.translate(x, y);
    c.scale(-1, 1);
    c.drawImage(src, -w * (1 - ax), -h * ay, w, h);
    c.restore();
  } else c.drawImage(src, x - w * ax, y - h * ay, w, h);
  return true;
}
