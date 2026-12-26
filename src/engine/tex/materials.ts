// Procedural surface materials: brick, wood, fabric, roof shingles and road asphalt.
// Every texture is painted in code on a 2D canvas (no image files), seeded so renders are
// reproducible, and drawn to tile seamlessly in both axes (patterns wrap at the edges).
// Canvases are cached by (kind, colours, seed, size): a street of houses sharing a palette
// paints each surface once, then each material gets its own texture instance for its repeat.
// The same canvas doubles as a bump map, so mortar joints, grain lines and shingle shadows
// catch the light instead of reading as flat print.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas } from "./textures";

export interface SurfaceOpts {
  /** main colour of the surface (sRGB hex) */
  base: string;
  /** joints / grain / shadow lines; default is a darker shade of `base` */
  dark?: string;
  /** brick only: mortar colour (default warm off-white) */
  mortar?: string;
  /** fabric only: stripe colour; stripes are drawn when this and `stripes` are set */
  accent?: string;
  /** fabric only: number of stripe bands across one tile (even counts tile cleanly) */
  stripes?: number;
  /** wood only: planks run vertically (doors) instead of horizontally (floors, tabletops) */
  vertical?: boolean;
  seed?: number;
  /** texture repeat across the surface it is applied to */
  repeat?: [number, number];
  roughness?: number;
  /** canvas edge in px (default 512) */
  size?: number;
  /** bump strength from the same canvas; 0 disables (default per surface, subtle) */
  bump?: number;
}

const shade = (hex: string, k: number) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

/** draw `fn` at (x, y) plus wrapped copies when the mark crosses a tile edge */
const wrapped = (S: number, x: number, y: number, r: number, fn: (x: number, y: number) => void) => {
  for (const dx of x < r ? [0, S] : x > S - r ? [0, -S] : [0])
    for (const dy of y < r ? [0, S] : y > S - r ? [0, -S] : [0]) fn(x + dx, y + dy);
};

/** scatter small aggregate/speckle dots in two tones, wrapped so the tile has no seam */
const speckleDots = (ctx: CanvasRenderingContext2D, S: number, r: () => number, n: number, tones: string[], rMax = 2.2) => {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rad = 0.6 + r() * rMax;
    ctx.fillStyle = tones[i % tones.length];
    ctx.globalAlpha = 0.18 + r() * 0.5;
    wrapped(S, x, y, rad + 1, (wx, wy) => { ctx.beginPath(); ctx.arc(wx, wy, rad, 0, 7); ctx.fill(); });
  }
  ctx.globalAlpha = 1;
};

// ---------------------------------------------------------------- painters (all tileable)

const paintBrick = (ctx: CanvasRenderingContext2D, S: number, o: SurfaceOpts) => {
  const r = rng(o.seed ?? 5);
  const rows = 12, cols = 4, bw = S / cols, bh = S / rows, joint = Math.max(4, S * 0.014);
  ctx.fillStyle = o.mortar ?? "#d8cbb8";
  ctx.fillRect(0, 0, S, S);
  // mortar grain so the joints are not flat bands
  speckleDots(ctx, S, r, 700, [shade(o.mortar ?? "#d8cbb8", 0.82), shade(o.mortar ?? "#d8cbb8", 1.08)], 1.6);
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * bw * 0.5;
    for (let col = -1; col < cols + 1; col++) {
      const x = col * bw + off, y = row * bh;
      // occasional darker "burnt" brick among the normal shade spread
      const k = r() < 0.09 ? 0.58 + r() * 0.12 : 0.82 + r() * 0.38;
      ctx.fillStyle = shade(o.base, k);
      ctx.fillRect(x + joint / 2, y + joint / 2, bw - joint, bh - joint);
      // lit top edge, shaded bottom edge: cheap relief that agrees with the bump map
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(x + joint / 2, y + joint / 2, bw - joint, 3);
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(x + joint / 2, y + bh - joint / 2 - 4, bw - joint, 4);
      // pitting inside the brick face
      ctx.fillStyle = shade(o.base, k * 0.72);
      for (let i = 0; i < 14; i++) {
        ctx.globalAlpha = 0.12 + r() * 0.3;
        ctx.beginPath();
        ctx.arc(x + joint + r() * (bw - joint * 2), y + joint + r() * (bh - joint * 2), 0.7 + r() * 1.8, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
};

const paintWood = (ctx: CanvasRenderingContext2D, S: number, o: SurfaceOpts) => {
  const r = rng(o.seed ?? 4);
  const dark = o.dark ?? shade(o.base, 0.6);
  if (o.vertical) { ctx.translate(S, 0); ctx.rotate(Math.PI / 2); } // same tile, planks upright
  const planks = 5, ph = S / planks;
  for (let i = 0; i < planks; i++) {
    const y0 = i * ph, k = 0.88 + r() * 0.26;
    ctx.fillStyle = shade(o.base, k);
    ctx.fillRect(0, y0, S, ph);
    // long grain: sine waves with whole cycles across the tile, so they wrap in x
    for (let gLine = 0; gLine < 11; gLine++) {
      const gy = y0 + 4 + r() * (ph - 8), amp = 1 + r() * 3.2, cycles = 1 + Math.floor(r() * 3), phase = r() * 7;
      ctx.strokeStyle = r() < 0.72 ? dark : shade(o.base, k * 1.22);
      ctx.globalAlpha = 0.13 + r() * 0.3;
      ctx.lineWidth = 0.8 + r() * 1.7;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const y = gy + Math.sin((x / S) * cycles * Math.PI * 2 + phase) * amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // butt joint where this plank's length ends, plus two nail heads beside it
    const jx = r() * S;
    ctx.fillStyle = dark;
    ctx.globalAlpha = 0.75;
    wrapped(S, jx, y0, 3, (wx) => ctx.fillRect(wx - 1.5, y0, 3, ph));
    ctx.globalAlpha = 0.55;
    for (const nx of [jx - 9, jx + 9]) wrapped(S, nx, y0 + ph / 2, 3, (wx, wy) => {
      ctx.beginPath(); ctx.arc(wx, wy, 2.2, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    // shadow gap under each plank, highlight on its top edge
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fillRect(0, y0 + ph - 3, S, 3);
    ctx.fillStyle = "rgba(255,255,255,0.13)";
    ctx.fillRect(0, y0, S, 2);
  }
  // a couple of knots: concentric rings, wrapped
  for (let i = 0; i < 2; i++) {
    const x = r() * S, y = r() * S;
    for (let ring = 4; ring >= 1; ring--) {
      ctx.strokeStyle = dark;
      ctx.globalAlpha = 0.16 + (4 - ring) * 0.13;
      ctx.lineWidth = 1.6;
      wrapped(S, x, y, ring * 4.5, (wx, wy) => {
        ctx.beginPath(); ctx.ellipse(wx, wy, ring * 4.5, ring * 3, 0.3, 0, 7); ctx.stroke();
      });
    }
    ctx.globalAlpha = 1;
  }
};

const paintFabric = (ctx: CanvasRenderingContext2D, S: number, o: SurfaceOpts) => {
  const r = rng(o.seed ?? 6);
  ctx.fillStyle = o.base;
  ctx.fillRect(0, 0, S, S);
  if (o.accent && o.stripes) {
    const n = Math.max(2, Math.round(o.stripes)), w = S / n;
    for (let i = 0; i < n; i += 2) { ctx.fillStyle = o.accent; ctx.fillRect(i * w, 0, w, S); }
    // soft shadow at each stripe edge so bands read as folded cloth, not print
    for (let i = 0; i <= n; i++) {
      const x = (i * w) % S, grd = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
      grd.addColorStop(0, "rgba(0,0,0,0)");
      grd.addColorStop(0.5, "rgba(0,0,0,0.18)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(x - 7, 0, 14, S);
      if (x < 7) ctx.fillRect(x - 7 + S, 0, 14, S);
    }
  }
  // woven threads: alternating dark/light hairlines both ways (period divides the tile)
  const step = 4;
  for (let y = 0; y < S; y += step) {
    ctx.fillStyle = (y / step) % 2 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.07)";
    ctx.fillRect(0, y, S, 2);
  }
  for (let x = 0; x < S; x += step) {
    ctx.fillStyle = (x / step) % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.07)";
    ctx.fillRect(x, 0, 2, S);
  }
  // slubs: short brighter thread flecks
  speckleDots(ctx, S, r, 500, [shade(o.base, 1.18), shade(o.base, 0.8)], 1.4);
};

const paintRoof = (ctx: CanvasRenderingContext2D, S: number, o: SurfaceOpts) => {
  const r = rng(o.seed ?? 7);
  const dark = o.dark ?? shade(o.base, 0.62);
  const rows = 8, cols = 6, tw = S / cols, th = S / rows;
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, S, S);
  // draw one extra row at the top so the bottom row's overlap wraps to the tile top
  for (let row = -1; row < rows; row++) {
    const y = row * th, off = ((row % 2) + 2) % 2 * tw * 0.5;
    for (let col = -1; col < cols + 1; col++) {
      const x = col * tw + off, k = 0.8 + r() * 0.42, h = th * 1.32; // tiles overlap the row below
      const grd = ctx.createLinearGradient(0, y, 0, y + h);
      grd.addColorStop(0, shade(o.base, k * 0.82));
      grd.addColorStop(0.55, shade(o.base, k));
      grd.addColorStop(1, shade(o.base, k * 1.1));
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.roundRect(x + 2, y, tw - 4, h, [0, 0, 9, 9]);
      ctx.fill();
      // centre rib highlight (pantile feel) + grime speckle
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(x + tw * 0.42, y + 3, tw * 0.16, h - 8);
      ctx.fillStyle = dark;
      for (let i = 0; i < 10; i++) {
        ctx.globalAlpha = 0.08 + r() * 0.22;
        ctx.beginPath();
        ctx.arc(x + 4 + r() * (tw - 8), y + r() * h, 0.7 + r() * 1.9, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // cast shadow this tile drops on the row beneath
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.fillRect(x + 2, y + h - 5, tw - 4, 5);
    }
  }
};

const paintRoad = (ctx: CanvasRenderingContext2D, S: number, o: SurfaceOpts) => {
  const r = rng(o.seed ?? 8);
  const dark = o.dark ?? shade(o.base, 0.66);
  ctx.fillStyle = o.base;
  ctx.fillRect(0, 0, S, S);
  // broad tonal patches (repairs, worn areas), wrapped
  for (let i = 0; i < 7; i++) {
    const x = r() * S, y = r() * S, rad = 60 + r() * 150, tone = r() < 0.5 ? dark : shade(o.base, 1.22);
    wrapped(S, x, y, rad, (wx, wy) => {
      const grd = ctx.createRadialGradient(wx, wy, 0, wx, wy, rad);
      grd.addColorStop(0, tone + "55"); // hex alpha: soft centre
      grd.addColorStop(1, tone + "00");
      ctx.fillStyle = grd;
      ctx.fillRect(wx - rad, wy - rad, rad * 2, rad * 2);
    });
  }
  // exposed aggregate: the sparkle that stops asphalt reading as flat grey
  speckleDots(ctx, S, r, 3400, [shade(o.base, 1.45), dark, shade(o.base, 1.15)], 2.1);
  // hairline cracks wandering across the tile, drawn wrapped so they survive tiling
  ctx.strokeStyle = dark;
  for (let i = 0; i < 5; i++) {
    let x = r() * S, y = r() * S;
    const pts: [number, number][] = [[x, y]];
    const ang = r() * Math.PI * 2;
    for (let sIdx = 0; sIdx < 9; sIdx++) {
      x += Math.cos(ang + (r() - 0.5) * 1.1) * (18 + r() * 30);
      y += Math.sin(ang + (r() - 0.5) * 1.1) * (18 + r() * 30);
      pts.push([x, y]);
    }
    ctx.globalAlpha = 0.35 + r() * 0.3;
    ctx.lineWidth = 1 + r() * 1.4;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      ctx.beginPath();
      pts.forEach(([px, py], j) => (j ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy)));
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
};

// ---------------------------------------------------------------- canvas cache + materials

type Kind = "brick" | "wood" | "fabric" | "roof" | "road";
const PAINTERS: Record<Kind, (ctx: CanvasRenderingContext2D, S: number, o: SurfaceOpts) => void> = {
  brick: paintBrick, wood: paintWood, fabric: paintFabric, roof: paintRoof, road: paintRoad,
};
const canvasCache = new Map<string, HTMLCanvasElement>();
const CACHE_MAX = 96;

const surfaceCanvas = (kind: Kind, o: SurfaceOpts): HTMLCanvasElement => {
  const S = o.size ?? 512;
  const key = [kind, S, o.base, o.dark ?? "", o.mortar ?? "", o.accent ?? "", o.stripes ?? 0, o.vertical ? 1 : 0, o.seed ?? ""].join("|");
  let canvas = canvasCache.get(key);
  if (!canvas) {
    const made = makeCanvas(S);
    PAINTERS[kind](made.ctx, S, o);
    canvas = made.canvas;
    if (canvasCache.size >= CACHE_MAX) canvasCache.delete(canvasCache.keys().next().value as string);
    canvasCache.set(key, canvas);
  }
  return canvas;
};

const surfaceTexture = (canvas: HTMLCanvasElement, repeat: [number, number], srgb: boolean) => {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
};

const surfaceMaterial = (kind: Kind, o: SurfaceOpts, roughness: number, bump: number) => {
  const canvas = surfaceCanvas(kind, o);
  const repeat = o.repeat ?? [1, 1];
  const b = o.bump ?? bump;
  return new THREE.MeshStandardMaterial({
    map: surfaceTexture(canvas, repeat, true),
    ...(b > 0 ? { bumpMap: surfaceTexture(canvas, repeat, false), bumpScale: b } : {}),
    roughness: o.roughness ?? roughness,
    metalness: 0,
  });
};

/** running-bond brickwork with mortar joints and per-brick shade spread */
export const brickMaterial = (o: SurfaceOpts) => surfaceMaterial("brick", o, 0.92, 0.6);
/** plank wood with grain, butt joints, nails and knots (`vertical` for doors) */
export const woodMaterial = (o: SurfaceOpts) => surfaceMaterial("wood", o, 0.72, 0.25);
/** woven cloth, optionally striped (curtains, awnings, canopies, carpet) */
export const fabricMaterial = (o: SurfaceOpts) => surfaceMaterial("fabric", o, 0.96, 0.12);
/** overlapping roof shingles/tiles with cast shadow lines between rows */
export const roofMaterial = (o: SurfaceOpts) => surfaceMaterial("roof", o, 0.88, 0.7);
/** asphalt with aggregate, tonal patches and hairline cracks (markings stay as geometry) */
export const roadMaterial = (o: SurfaceOpts) => surfaceMaterial("road", o, 0.94, 0.2);

/** raw canvases for callers that build their own material (e.g. ground planes with a wet roughness) */
export const woodCanvas = (o: SurfaceOpts) => surfaceCanvas("wood", o);
export const roadCanvas = (o: SurfaceOpts) => surfaceCanvas("road", o);
export const brickCanvas = (o: SurfaceOpts) => surfaceCanvas("brick", o);
