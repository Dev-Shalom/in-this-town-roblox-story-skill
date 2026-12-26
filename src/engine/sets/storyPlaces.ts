// Story places for "In This Town": the everyday locations stories actually happen in, built as reusable sets.
// Convention (same as townStreet/kitchen/borough): units are studs, ground is y=0, actors stand near the origin
// facing +Z, camera looks toward -Z. Every set is composed in three depth layers so a narrow 9:16 crop still
// reads: foreground props low at the frame edges (z +2..+6, |x| large), the named place mid-frame (z -3..-9,
// its sign centred above head height ~y 7-10), and a background that closes the world (z -12..-32: houses,
// trees, skyline, end wall). No flat grey: every large surface gets a procedural canvas texture and a colour.
// `time` only drives what the set itself emits (lit windows, lamps, window panes); pair it with a look preset
// (TOWN_DAY / TOWN_DUSK / TOWN_NIGHT / TOWN_RAIN / INTERIOR_WARM) for sky, fog and grade.
// Animated bits (rain, swings, flag, ceiling fan) are returned as Vfx[]; the shot updates them per frame and
// each is a pure function of frame + seed, like the rest of the engine.
import * as THREE from "three";
import { hash01, rng } from "../core/rng";
import { makeCanvas, noiseCanvas, softDiscTexture, toTexture } from "../tex/textures";
import { brickMaterial, fabricMaterial, roadCanvas, roofMaterial, woodCanvas, woodMaterial } from "../tex/materials";
import type { Vfx } from "../vfx";

export type StoryTime = "day" | "dusk" | "night" | "rain";

/** Params every story place accepts (all optional; per-shot overrides come from setParams in shots.json). */
export interface StoryPlaceParams {
  seed?: number;
  /** day | dusk | night | rain — lit windows, lamps on/off, window-pane sky. Default is per set. */
  time?: StoryTime;
  /** main sign text (school name, shop name, ward, banner...). Default is per set. */
  signText?: string;
  /** smaller line under the main sign. */
  subText?: string;
  /** hero colour: shelter trim, gate, awnings, carpet, blanket... */
  accent?: string;
  /** main wall colour. */
  wall?: string;
  /** roof colour (exteriors). */
  roof?: string;
  /** 0..1 share of background windows lit; default follows `time`. */
  lit?: number;
  /** rain streaks + splashes: true, false, or 0..1 intensity. Default on for busStopNight / time:"rain". */
  rain?: boolean | number;
}
export interface BusStopParams extends StoryPlaceParams { timeText?: string; routeText?: string; posterText?: string; flicker?: boolean }
export interface SchoolGateParams extends StoryPlaceParams { motto?: string }
export interface ClassroomParams extends StoryPlaceParams { boardText?: string; classText?: string }
export interface BedroomParams extends StoryPlaceParams { timeText?: string; posterText?: string; blanket?: string }
export interface ShopStreetParams extends StoryPlaceParams { shopNames?: string[]; stallText?: string }
export interface HospitalParams extends StoryPlaceParams { wardText?: string }
export interface PlaygroundParams extends StoryPlaceParams { rulesText?: string }
export type ChurchHallParams = StoryPlaceParams;

// ---------------------------------------------------------------- palette / small helpers
type Pal = { lit: number; win: string; winGain: number; lamp: number; lampGlow: number; pane: string; darkWin: string };
const PAL: Record<StoryTime, Pal> = {
  day:   { lit: 0.08, win: "#cfeaf7", winGain: 0.8,  lamp: 0,  lampGlow: 0.18, pane: "#bfe3f7", darkWin: "#33506b" },
  dusk:  { lit: 0.65, win: "#ffca7a", winGain: 1.55, lamp: 15, lampGlow: 1,    pane: "#f7a56b", darkWin: "#2c3550" },
  night: { lit: 0.55, win: "#ffc978", winGain: 1.75, lamp: 21, lampGlow: 1,    pane: "#16264d", darkWin: "#101a30" },
  rain:  { lit: 0.45, win: "#ffd9a0", winGain: 1.4,  lamp: 17, lampGlow: 1,    pane: "#7d94ab", darkWin: "#24344a" },
};
const resolve = (p: StoryPlaceParams, seed: number, defTime: StoryTime, defAccent: string) => {
  const time = p.time ?? defTime;
  return { seed: p.seed ?? seed, time, pal: PAL[time], accent: p.accent ?? defAccent, lit: p.lit ?? PAL[time].lit,
           rain: p.rain === undefined ? time === "rain" : p.rain };
};
type R = ReturnType<typeof resolve>;

const shade = (hex: string, k: number) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();
const M = (color: string, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
/** emissive-looking flat colour; gain > 1 pushes it into the bloom threshold of the town looks */
const glowM = (color: string, gain = 1.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), fog: false });
const glassM = (color = "#9fd4e8", opacity = 0.28) =>
  new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: 0.12, metalness: 0, depthWrite: false });

type Opts = { rx?: number; ry?: number; rz?: number; shadow?: boolean; receive?: boolean };
const place = (parent: THREE.Object3D, m: THREE.Mesh, x: number, y: number, z: number, o: Opts = {}) => {
  m.position.set(x, y, z);
  m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
  m.castShadow = o.shadow !== false;
  m.receiveShadow = o.receive !== false;
  parent.add(m);
  return m;
};
const box = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, c: string | THREE.Material, o: Opts = {}) =>
  place(g, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === "string" ? M(c) : c), x, y, z, o);
const cyl = (g: THREE.Object3D, x: number, y: number, z: number, rt: number, rb: number, h: number, c: string | THREE.Material, o: Opts & { seg?: number } = {}) =>
  place(g, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 14), typeof c === "string" ? M(c) : c), x, y, z, o);
const ball = (g: THREE.Object3D, x: number, y: number, z: number, r: number, c: string | THREE.Material, o: Opts & { sy?: number } = {}) => {
  const m = place(g, new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), typeof c === "string" ? M(c, 0.9) : c), x, y, z, o);
  if (o.sy) m.scale.y = o.sy;
  return m;
};
const cone = (g: THREE.Object3D, x: number, y: number, z: number, r: number, h: number, c: string | THREE.Material, o: Opts & { seg?: number } = {}) =>
  place(g, new THREE.Mesh(new THREE.ConeGeometry(r, h, o.seg ?? 14), typeof c === "string" ? M(c, 0.9) : c), x, y, z, o);
const panel = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, c: string | THREE.Material, o: Opts = {}) =>
  place(g, new THREE.Mesh(new THREE.PlaneGeometry(w, h), typeof c === "string" ? M(c, 0.9, { side: THREE.DoubleSide }) : c), x, y, z, { shadow: false, ...o });
/** flat ellipse on the ground: puddles, rugs, light pools, footprints */
const flatDisc = (g: THREE.Object3D, x: number, z: number, rx: number, rz: number, c: string | THREE.Material, y = 0.03, o: Opts = {}) => {
  const m = panel(g, x, y, z, rx * 2, rz * 2, c, { rx: -Math.PI / 2, ...o });
  m.geometry = new THREE.CircleGeometry(0.5, 28);
  m.scale.set(rx * 2, rz * 2, 1);
  m.receiveShadow = true;
  return m;
};
const group = (g: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) => {
  const q = new THREE.Group();
  q.position.set(x, y, z);
  q.rotation.y = ry;
  g.add(q);
  return q;
};

// ---------------------------------------------------------------- procedural textures
// brick/wood/fabric/roof/road surfaces come from ../tex/materials; the helpers below are set-specific
const tex = (w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const { canvas, ctx } = makeCanvas(w, h);
  paint(ctx, w, h);
  return canvas;
};
const matTex = (canvas: HTMLCanvasElement, repeat: [number, number] = [1, 1], roughness = 0.9) =>
  new THREE.MeshStandardMaterial({ map: toTexture(canvas, repeat), roughness });
/** plaster / painted wall in a colour, never flat */
const plaster = (color: string, repeat: [number, number], seed = 7) =>
  matTex(noiseCanvas({ size: 256, seed, dark: shade(color, 0.86), light: shade(color, 1.1), baseCells: 10, octaves: 4, contrast: 1.25, grain: 0.35 }), repeat, 0.95);
const speckle = (base: string, dots: string[], n: number, seed: number, rMax = 3) => tex(512, 512, (ctx) => {
  ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
  const r = rng(seed);
  for (let i = 0; i < n; i++) { ctx.fillStyle = dots[i % dots.length]; ctx.globalAlpha = 0.25 + r() * 0.55;
    ctx.beginPath(); ctx.arc(r() * 512, r() * 512, 0.6 + r() * rMax, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
});
const tiles = (a: string, b: string, n: number, grout: string) => tex(512, 512, (ctx) => {
  const s = 512 / n;
  ctx.fillStyle = grout; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    ctx.fillStyle = shade((i + j) % 2 ? a : b, 0.96 + hash01(i * 31 + j, 3) * 0.08);
    ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
  }
});
const paving = (base: string, joint: string, seed = 9) => tex(512, 512, (ctx) => {
  const r = rng(seed);
  ctx.fillStyle = joint; ctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
    ctx.fillStyle = shade(base, 0.88 + r() * 0.26);
    ctx.beginPath(); ctx.roundRect(col * 256 + (row % 2) * 128 + 5, row * 128 + 5, 246, 118, 10); ctx.fill();
  }
});
const groundPlane = (g: THREE.Object3D, w: number, d: number, canvas: HTMLCanvasElement, repeat: [number, number], x = 0, z = 0, y = 0, rough = 0.95) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matTex(canvas, repeat, rough));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  g.add(m);
  return m;
};

const fitFont = (ctx: CanvasRenderingContext2D, text: string, maxW: number, base: number, weight = 900, family = "Arial") => {
  let s = base;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxW && s > 18) { s -= 4; ctx.font = `${weight} ${s}px ${family}`; }
  return s;
};
/** framed sign board with readable text — the story clue the camera can actually read */
const sign = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, title: string,
              o: { sub?: string; bg?: string; fg?: string; accent?: string; frame?: string; ry?: number; glow?: number } = {}) => {
  const bg = o.bg ?? "#123a3f", fg = o.fg ?? "#fff3d6", accent = o.accent ?? "#ffb637";
  const H = Math.max(128, Math.min(512, Math.round((1024 * h) / w)));
  const canvas = tex(1024, H, (ctx) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, H);
    ctx.strokeStyle = accent; ctx.lineWidth = 10; ctx.strokeRect(14, 14, 996, H - 28);
    ctx.fillStyle = accent; ctx.fillRect(0, H - 26, 1024, 26);
    ctx.textAlign = "center"; ctx.fillStyle = fg;
    const base = o.sub ? H * 0.42 : H * 0.52;
    fitFont(ctx, title, 930, base);
    ctx.fillText(title, 512, o.sub ? H * 0.52 : H * 0.64);
    if (o.sub) { ctx.fillStyle = accent; fitFont(ctx, o.sub, 900, H * 0.24, 700); ctx.fillText(o.sub, 512, H * 0.84); }
  });
  const q = group(g, x, y, z, o.ry ?? 0);
  box(q, 0, 0, -0.09, w + 0.22, h + 0.22, 0.18, o.frame ?? "#3a2a20");
  const face = panel(q, 0, 0, 0.02, w, h, new THREE.MeshBasicMaterial({ map: toTexture(canvas), fog: false }));
  if (o.glow) face.material = new THREE.MeshBasicMaterial({ map: toTexture(canvas), fog: false,
    color: new THREE.Color().setScalar(o.glow) });
  return q;
};
/** paper poster / notice with a simple motif; slight tilt sells it as pasted paper */
const poster = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, title: string, lines: string[],
                o: { bg?: string; fg?: string; accent?: string; motif?: "sun" | "cross" | "star" | "bus" | "book" | "none"; ry?: number; tilt?: number } = {}) => {
  const bg = o.bg ?? "#fff2ca", fg = o.fg ?? "#26303a", accent = o.accent ?? "#d64533";
  const canvas = tex(512, Math.round((512 * h) / w), (ctx, W, H) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = accent; ctx.fillRect(12, 12, W - 24, H * 0.2);
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
    fitFont(ctx, title, W - 60, H * 0.13);
    ctx.fillText(title, W / 2, H * 0.165);
    const cy = H * 0.48;
    ctx.fillStyle = accent; ctx.strokeStyle = accent;
    if (o.motif === "sun") { ctx.beginPath(); ctx.arc(W / 2, cy, H * 0.11, 0, 7); ctx.fill();
      ctx.lineWidth = 9; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * H * 0.14, cy + Math.sin(a) * H * 0.14);
        ctx.lineTo(W / 2 + Math.cos(a) * H * 0.19, cy + Math.sin(a) * H * 0.19); ctx.stroke(); } }
    else if (o.motif === "cross") { ctx.fillRect(W / 2 - H * 0.045, cy - H * 0.16, H * 0.09, H * 0.32);
      ctx.fillRect(W / 2 - H * 0.13, cy - H * 0.07, H * 0.26, H * 0.09); }
    else if (o.motif === "star") { ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? H * 0.07 : H * 0.16;
        const px = W / 2 + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill(); }
    else if (o.motif === "bus") { ctx.beginPath(); ctx.roundRect(W / 2 - W * 0.3, cy - H * 0.14, W * 0.6, H * 0.24, 18); ctx.fill();
      ctx.fillStyle = bg; for (let i = 0; i < 4; i++) ctx.fillRect(W / 2 - W * 0.26 + i * W * 0.14, cy - H * 0.1, W * 0.1, H * 0.1);
      ctx.fillStyle = fg; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(W / 2 + s * W * 0.18, cy + H * 0.11, H * 0.045, 0, 7); ctx.fill(); } }
    else if (o.motif === "book") { ctx.fillRect(W / 2 - W * 0.26, cy - H * 0.13, W * 0.52, H * 0.26);
      ctx.fillStyle = bg; ctx.fillRect(W / 2 - 3, cy - H * 0.13, 6, H * 0.26); }
    ctx.fillStyle = fg;
    lines.forEach((ln, i) => { fitFont(ctx, ln, W - 70, H * 0.085, 700);
      ctx.fillText(ln, W / 2, H * 0.74 + i * H * 0.11); });
  });
  return panel(g, x, y, z, w, h, new THREE.MeshBasicMaterial({ map: toTexture(canvas), fog: false }),
               { ry: o.ry ?? 0, rz: o.tilt ?? 0 });
};
/** wall clock; timeText like "3:07" sets the hands (a recurring clue) */
const clockFace = (g: THREE.Object3D, x: number, y: number, z: number, r: number, timeText: string, rim = "#26303a", o: Opts = {}) => {
  const [hh, mm] = timeText.split(":").map((v) => parseInt(v) || 0);
  const canvas = tex(256, 256, (ctx) => {
    ctx.fillStyle = rim; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#fff8e6"; ctx.beginPath(); ctx.arc(128, 128, 116, 0, 7); ctx.fill();
    ctx.fillStyle = "#26303a"; ctx.textAlign = "center"; ctx.font = "900 34px Arial";
    for (let i = 1; i <= 12; i++) ctx.fillText(String(i), 128 + 88 * Math.sin((i * Math.PI) / 6), 140 - 88 * Math.cos((i * Math.PI) / 6));
    const hand = (a: number, len: number, w: number, c: string) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); ctx.stroke(); };
    hand(((hh % 12) + mm / 60) * Math.PI / 6, 58, 13, "#26303a");
    hand((mm / 60) * Math.PI * 2, 88, 9, "#26303a");
    hand(0, 96, 4, "#d64533");
    ctx.fillStyle = "#d64533"; ctx.beginPath(); ctx.arc(128, 128, 9, 0, 7); ctx.fill();
  });
  const q = group(g, x, y, z, o.ry ?? 0);
  cyl(q, 0, 0, -0.08, r + 0.09, r + 0.09, 0.16, rim, { rx: Math.PI / 2 });
  return panel(q, 0, 0, 0.02, r * 2, r * 2, new THREE.MeshBasicMaterial({ map: toTexture(canvas), transparent: true, fog: false }));
};

// ---------------------------------------------------------------- shared props
const LEAF = ["#2e7d46", "#3d9955", "#256b3a", "#57ab5e"];
const tree = (g: THREE.Object3D, x: number, z: number, s = 1, seed = 1, leaf?: string) => {
  const q = group(g, x, 0, z), r = rng(seed);
  const bark = woodMaterial({ base: "#6a4a32", dark: "#46301e", seed, vertical: true, repeat: [1.5, 1] });
  cyl(q, 0, 1.9 * s, 0, 0.32 * s, 0.48 * s, 3.8 * s, bark, { seg: 9 });
  cyl(q, 0.7 * s, 3.4 * s, 0, 0.16 * s, 0.24 * s, 2.2 * s, bark, { rz: -0.6, seg: 8 });
  for (let i = 0; i < 5; i++)
    ball(q, (r() - 0.5) * 3.4 * s, (4.6 + r() * 1.8) * s, (r() - 0.5) * 3 * s, (1.5 + r() * 1.1) * s,
         leaf ?? LEAF[i % LEAF.length], { sy: 0.88 });
  return q;
};
const bush = (g: THREE.Object3D, x: number, z: number, s = 1, seed = 2) => {
  const r = rng(seed);
  for (let i = 0; i < 3; i++) ball(g, x + (r() - 0.5) * s, 0.55 * s, z + (r() - 0.5) * 0.6 * s, (0.65 + r() * 0.4) * s, LEAF[i % 4], { sy: 0.75 });
};
const hedge = (g: THREE.Object3D, x: number, z: number, w: number, h = 1.5, ry = 0) => {
  const q = group(g, x, 0, z, ry);
  box(q, 0, h / 2, 0, w, h, 1.1, matTex(speckle("#2c6e3e", ["#3d9955", "#1f5229", "#57ab5e"], 2600, 11, 4), [w / 2, 1]));
  for (let i = 0; i < Math.floor(w * 1.4); i++)
    ball(q, -w / 2 + hash01(i, 5) * w, h - 0.08, (hash01(i, 6) - 0.5) * 0.9, 0.3 + hash01(i, 7) * 0.24, LEAF[i % 4], { sy: 0.7 });
  return q;
};
const flowers = (g: THREE.Object3D, x: number, z: number, w: number, seed = 3, n = 26) => {
  const cols = ["#ff5d73", "#ffb637", "#ffffff", "#c77dff", "#ff8c42"];
  for (let i = 0; i < n; i++) {
    const fx = x + (hash01(i, seed) - 0.5) * w, fz = z + (hash01(i, seed + 1) - 0.5) * 1.1;
    cyl(g, fx, 0.28, fz, 0.035, 0.035, 0.56, "#2e7d46", { seg: 5, shadow: false });
    ball(g, fx, 0.62, fz, 0.15, cols[i % cols.length], { shadow: false });
  }
};
let DISC: THREE.Texture | null = null;
const halo = (g: THREE.Object3D, x: number, y: number, z: number, size: number, color: string, k: number) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: (DISC ??= softDiscTexture(128, 0.05)),
    color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  g.add(s);
  return s;
};
/** street lamp with a real point light + halo + pool of light; returns the light so callers can flicker it */
const lampPost = (g: THREE.Object3D, x: number, z: number, pal: Pal, o: { h?: number; color?: string; light?: boolean; arm?: number } = {}) => {
  const h = o.h ?? 8.4, color = o.color ?? "#ffca7a", arm = o.arm ?? 1.5;
  const q = group(g, x, 0, z);
  cyl(q, 0, 0.35, 0, 0.42, 0.55, 0.7, "#22303c", { seg: 10 });
  cyl(q, 0, h / 2, 0, 0.13, 0.18, h, "#22303c", { seg: 10 });
  box(q, arm / 2, h - 0.1, 0, arm, 0.16, 0.16, "#22303c");
  box(q, arm, h - 0.32, 0, 0.85, 0.3, 0.5, "#16222c");
  box(q, arm, h - 0.5, 0, 0.66, 0.14, 0.36, glowM(color, 0.4 + pal.lampGlow * 1.9), { shadow: false });
  let light: THREE.PointLight | null = null;
  if (pal.lamp > 0 && o.light !== false) {
    light = new THREE.PointLight(color, pal.lamp, 26, 1.8);
    light.position.set(arm, h - 0.7, 0);
    q.add(light);
    halo(q, arm, h - 0.55, 0, 4.6, color, 0.5);
    flatDisc(q, arm, 0, 3.6, 3.6, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.13,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0.045);
  }
  return { group: q, light, head: [x + arm, h - 0.55, z] as [number, number, number] };
};
const bench = (g: THREE.Object3D, x: number, z: number, ry = 0, wood = "#9a6a42", iron = "#22303c") => {
  const q = group(g, x, 0, z, ry);
  const slat = woodMaterial({ base: wood, seed: 3, repeat: [2, 0.4] });
  for (let i = 0; i < 3; i++) box(q, 0, 1.55, -0.42 + i * 0.42, 4.6, 0.16, 0.36, slat);
  for (let i = 0; i < 2; i++) box(q, 0, 2.25 + i * 0.62, -0.78 - i * 0.1, 4.6, 0.42, 0.14, slat, { rx: -0.16 });
  for (const s of [-1, 1]) {
    box(q, s * 2.05, 0.78, 0.28, 0.18, 1.56, 0.18, iron);
    box(q, s * 2.05, 1.15, -0.62, 0.18, 2.3, 0.18, iron, { rx: 0.1 });
    box(q, s * 2.05, 2.25, -0.05, 0.16, 0.14, 1.5, iron);
  }
  return q;
};
const bin = (g: THREE.Object3D, x: number, z: number, color = "#1f7a5c") => {
  cyl(g, x, 1.05, z, 0.72, 0.6, 2.1, color, { seg: 14 });
  cyl(g, x, 2.18, z, 0.8, 0.8, 0.18, shade(color, 0.7), { seg: 14 });
  box(g, x, 1.55, z + 0.68, 0.8, 0.42, 0.08, "#10181f");
};
const crateFruit = (g: THREE.Object3D, x: number, y: number, z: number, fruit: string, ry = 0, s = 1) => {
  const q = group(g, x, y, z, ry);
  box(q, 0, 0.42 * s, 0, 2.2 * s, 0.85 * s, 1.7 * s, woodMaterial({ base: "#b0824f", dark: "#7a5a34", seed: 6, repeat: [1, 0.5] }));
  for (let i = 0; i < 12; i++)
    ball(q, (-0.8 + (i % 4) * 0.53) * s, (0.95 + Math.floor(i / 8) * 0.34) * s, (-0.42 + (Math.floor(i / 4) % 2) * 0.8) * s,
         0.3 * s, shade(fruit, 0.9 + hash01(i, 8) * 0.25), { shadow: false });
  return q;
};
const BOOKS = ["#d64533", "#1f7a8c", "#ffb637", "#5b4bc4", "#2e9e5b", "#e86aa8", "#f2ead8"];
const booksRow = (g: THREE.Object3D, x: number, y: number, z: number, n: number, ry = 0) => {
  const q = group(g, x, y, z, ry);
  let cx = -n * 0.21;
  for (let i = 0; i < n; i++) {
    const h = 1.05 + hash01(i, 12) * 0.5;
    box(q, cx, h / 2, 0, 0.34, h, 0.85, BOOKS[i % BOOKS.length], { rz: i === n - 1 ? -0.18 : 0 });
    cx += 0.42;
  }
  return q;
};
const chair = (g: THREE.Object3D, x: number, z: number, ry: number, color = "#2e7fb8", seatY = 1.5) => {
  const q = group(g, x, 0, z, ry);
  box(q, 0, seatY, 0, 1.7, 0.16, 1.6, color);
  box(q, 0, seatY + 0.95, -0.78, 1.7, 1.5, 0.15, color, { rx: -0.08 });
  box(q, 0, seatY + 0.95, -0.68, 1.3, 0.9, 0.08, shade(color, 1.25), { rx: -0.08 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cyl(q, sx * 0.72, seatY / 2, sz * 0.66, 0.07, 0.07, seatY, "#8a939c", { seg: 8 });
  return q;
};
const table = (g: THREE.Object3D, x: number, z: number, w: number, d: number, ry = 0, top = "#c8a468", h = 2.5) => {
  const q = group(g, x, 0, z, ry);
  box(q, 0, h, 0, w, 0.22, d, woodMaterial({ base: top, seed: 4, repeat: [w / 3, 1] }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(q, sx * (w / 2 - 0.35), h / 2, sz * (d / 2 - 0.35), 0.3, h, 0.3, shade(top, 0.72));
  return q;
};
const plantPot = (g: THREE.Object3D, x: number, y: number, z: number, s = 1) => {
  cyl(g, x, y + 0.45 * s, z, 0.55 * s, 0.4 * s, 0.9 * s, "#c45a36", { seg: 12 });
  const q = group(g, x, y + 0.8 * s, z);
  for (let i = 0; i < 4; i++) ball(q, (hash01(i, 22) - 0.5) * s, 0.45 * s, (hash01(i, 23) - 0.5) * s, 0.42 * s, LEAF[i % 4], { sy: 0.85 });
};
/** window unit on a wall facing +Z (rotate the parent group for side walls) */
const windowUnit = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, pal: Pal,
                    o: { lit?: boolean; frame?: string; curtain?: string; arch?: boolean } = {}) => {
  const q = group(g, x, y, z);
  const frame = o.frame ?? "#f2ead8";
  box(q, 0, 0, -0.06, w + 0.34, h + 0.34, 0.22, frame);
  const pane = o.lit ? glowM(pal.win, pal.winGain) : M(pal.pane, 0.25, { metalness: 0.1 });
  panel(q, 0, 0, 0.07, w, h, pane);
  if (o.arch) { const a = panel(q, 0, h / 2, 0.07, w, w, pane); a.geometry = new THREE.CircleGeometry(w / 2, 24, 0, Math.PI); }
  box(q, 0, 0, 0.12, 0.14, h, 0.1, frame);
  box(q, 0, 0, 0.12, w, 0.14, 0.1, frame);
  box(q, 0, -h / 2 - 0.24, 0.16, w + 0.6, 0.2, 0.5, frame);
  if (o.curtain) for (const s of [-1, 1]) {
    box(q, s * (w / 2 - 0.32), 0.1, 0.2, 0.62, h - 0.1, 0.14, fabricMaterial({ base: o.curtain, accent: shade(o.curtain, 0.78), stripes: 6, repeat: [1, 1.6] }));
    box(q, s * (w / 2 - 0.32), -h * 0.18, 0.26, 0.66, 0.18, 0.16, "#ffb637");
  }
  return q;
};
const doorUnit = (g: THREE.Object3D, x: number, z: number, color: string, o: { w?: number; h?: number; ry?: number; glass?: string; sign?: string } = {}) => {
  const w = o.w ?? 2.6, h = o.h ?? 5.6, q = group(g, x, 0, z, o.ry ?? 0);
  box(q, 0, h / 2, -0.05, w + 0.4, h + 0.3, 0.24, "#f2ead8");
  box(q, 0, h / 2, 0.05, w, h, 0.2, woodMaterial({ base: color, seed: 8, vertical: true, repeat: [0.8, 1] }));
  if (o.glass) panel(q, 0, h * 0.72, 0.17, w * 0.58, h * 0.34, glowM(o.glass, 1.15));
  ball(q, w / 2 - 0.42, h * 0.48, 0.28, 0.17, "#d9a441", { shadow: false });
  box(q, 0, 0.12, 0.55, w + 0.9, 0.24, 1.1, "#9aa3ab");
  if (o.sign) sign(q, 0, h + 0.85, 0.1, Math.min(4.4, w + 1.4), 0.95, o.sign, { bg: "#26303a", accent: "#ffb637" });
  return q;
};
/** simple town house for backgrounds: coloured walls, gable roof slabs, lit/dark window grid, door */
const house = (g: THREE.Object3D, x: number, z: number, w: number, h: number, wall: string, roof: string,
               pal: Pal, seed: number, litRatio: number, ry = 0) => {
  const q = group(g, x, 0, z, ry), r = rng(seed), d = 7;
  box(q, 0, h / 2, 0, w, h, d, plaster(wall, [w / 4, h / 4], seed));
  const rh = 2.6 + r() * 1.4;
  for (const s of [-1, 1])
    box(q, 0, h + rh / 2, s * d * 0.24, w + 0.9, 0.32, d * 0.62, roofMaterial({ base: roof, seed, repeat: [3, 1.2] }), { rx: s * 0.62 });
  box(q, w * 0.28, h + rh * 0.72, 0, 1.1, 2.2, 1.1, brickMaterial({ base: shade(wall, 0.85), mortar: shade(wall, 0.6), seed, repeat: [0.7, 1.4] }));
  const cols = Math.max(2, Math.round(w / 3.4)), rows = Math.max(1, Math.round(h / 4.2));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const wx = ((i + 0.5) / cols - 0.5) * w * 0.78, wy = 2.6 + j * 3.9;
    if (wy > h - 1.2) continue;
    const lit = r() < litRatio;
    box(q, wx, wy, d / 2 + 0.04, 1.5, 2.1, 0.14, "#f2ead8", { shadow: false });
    panel(q, wx, wy, d / 2 + 0.13, 1.24, 1.84, lit ? glowM(pal.win, pal.winGain) : M(pal.darkWin, 0.35));
    box(q, wx, wy, d / 2 + 0.16, 0.1, 1.84, 0.06, "#f2ead8", { shadow: false });
  }
  doorUnit(q, (r() - 0.5) * w * 0.5, d / 2 + 0.1, ["#b03a2e", "#1f7a8c", "#2e6b46", "#5b4bc4"][seed % 4], { w: 2.1, h: 4.6 });
  return q;
};
const bgHouses = (g: THREE.Object3D, z: number, pal: Pal, litRatio: number, seed: number, span = 64, n = 7) => {
  const walls = ["#e8d8b8", "#d9a08a", "#a8c8b8", "#e6c9d8", "#b8cfe0", "#f0e0a8", "#d8b898"];
  const roofs = ["#9a4a40", "#4a6a7a", "#6b4a8a", "#8a5a34", "#3f6b5a"];
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * span + (hash01(i, seed) - 0.5) * 3;
    house(g, x, z - hash01(i, seed + 1) * 7, 8.5 + hash01(i, seed + 2) * 3.5, 8 + hash01(i, seed + 3) * 5,
          walls[i % walls.length], roofs[i % roofs.length], pal, seed + i * 13, litRatio);
  }
};
const pickets = (g: THREE.Object3D, x: number, z: number, w: number, color: string, ry = 0, h = 2.1) => {
  const q = group(g, x, 0, z, ry), n = Math.floor(w / 0.85);
  box(q, 0, h * 0.62, -0.08, w, 0.22, 0.12, shade(color, 0.9));
  box(q, 0, h * 0.28, -0.08, w, 0.22, 0.12, shade(color, 0.9));
  for (let i = 0; i <= n; i++) {
    const px = -w / 2 + (i / n) * w;
    box(q, px, h / 2, 0, 0.42, h, 0.14, i % 5 === 4 ? shade(color, 1.18) : color);
    cone(q, px, h + 0.22, 0, 0.3, 0.46, color, { seg: 4, ry: Math.PI / 4 });
  }
  return q;
};
const ironFence = (g: THREE.Object3D, x: number, z: number, w: number, ry = 0, h = 3.4, color = "#1d2b33") => {
  const q = group(g, x, 0, z, ry), n = Math.floor(w / 0.62);
  box(q, 0, h - 0.35, 0, w, 0.16, 0.12, color);
  box(q, 0, 0.55, 0, w, 0.16, 0.12, color);
  for (let i = 0; i <= n; i++) {
    const px = -w / 2 + (i / n) * w;
    cyl(q, px, h / 2, 0, 0.055, 0.055, h, color, { seg: 6, shadow: false });
    cone(q, px, h + 0.2, 0, 0.13, 0.42, "#d9a441", { seg: 6, shadow: false });
  }
  return q;
};
/** triangle bunting between two points; returned group can be swayed by a Vfx */
const bunting = (g: THREE.Object3D, a: [number, number, number], b: [number, number, number], sag = 1.1) => {
  const q = new THREE.Group();
  g.add(q);
  const cols = ["#ff5d73", "#ffb637", "#2ec4b6", "#5b8cff", "#ffffff", "#c77dff"];
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, p = A.clone().lerp(B, u);
    p.y -= Math.sin(u * Math.PI) * sag;
    pts.push(p);
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: "#26303a" }));
  q.add(line);
  const n = Math.max(5, Math.floor(A.distanceTo(B) / 1.35));
  for (let i = 1; i < n; i++) {
    const u = i / n, p = A.clone().lerp(B, u);
    p.y -= Math.sin(u * Math.PI) * sag;
    const flag = panel(q, p.x, p.y - 0.42, p.z, 0.85, 0.85, cols[i % cols.length], { ry: Math.atan2(B.x - A.x, B.z - A.z) + Math.PI / 2 });
    flag.geometry = new THREE.BufferGeometry();
    flag.geometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.42, 0.42, 0, 0.42, 0.42, 0, 0, -0.42, 0], 3));
    flag.geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
    flag.geometry.computeVertexNormals();
  }
  return q;
};
const stringLights = (g: THREE.Object3D, a: [number, number, number], b: [number, number, number], pal: Pal, sag = 1) => {
  const q = bunting(g, a, b, sag);
  q.children = q.children.slice(0, 1); // keep only the wire, hang bulbs instead of flags
  const cols = ["#ffd166", "#ff8fa3", "#8be9d8", "#a8c8ff"];
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const n = Math.max(6, Math.floor(A.distanceTo(B) / 1.5));
  for (let i = 1; i < n; i++) {
    const u = i / n, p = A.clone().lerp(B, u);
    p.y -= Math.sin(u * Math.PI) * sag;
    cyl(q, p.x, p.y - 0.16, p.z, 0.045, 0.045, 0.32, "#26303a", { seg: 5, shadow: false });
    ball(q, p.x, p.y - 0.48, p.z, 0.19, glowM(cols[i % cols.length], 0.5 + pal.lampGlow * 1.5), { shadow: false });
  }
  return q;
};
const puddle = (g: THREE.Object3D, x: number, z: number, rx: number, rz: number, pal: Pal, streak = "#ffca7a") => {
  flatDisc(g, x, z, rx, rz, M("#1c2f47", 0.06, { metalness: 0.35, emissive: new THREE.Color("#16283f"), emissiveIntensity: 0.7 }), 0.035);
  flatDisc(g, x - rx * 0.25, z, rx * 0.55, rz * 0.3,
    new THREE.MeshBasicMaterial({ color: streak, transparent: true, opacity: 0.1 + pal.lampGlow * 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0.05);
  flatDisc(g, x + rx * 0.4, z + rz * 0.3, rx * 0.3, rz * 0.16,
    new THREE.MeshBasicMaterial({ color: "#bfe3f7", transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0.05);
};
const noticeBoard = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, title: string, ry = 0) => {
  const q = group(g, x, y, z, ry);
  box(q, 0, 0, -0.08, w + 0.25, h + 0.25, 0.16, "#7a5a34");
  box(q, 0, 0, 0.02, w, h, 0.08, matTex(speckle("#c89a62", ["#a87c48", "#e0b87e"], 900, 31, 2), [1, 1]));
  sign(q, 0, h / 2 - 0.42, 0.1, w * 0.72, 0.72, title, { bg: "#26303a", accent: "#ffb637" });
  const cols = ["#ffffff", "#ffe9a8", "#ffd6dd", "#cdeffd", "#d8f5d0"];
  for (let i = 0; i < 6; i++)
    panel(q, -w / 2 + 0.75 + (i % 3) * (w / 3), h / 2 - 1.55 - Math.floor(i / 3) * (h / 2.6), 0.09,
          w / 3.6, h / 3.4, cols[i % cols.length], { rz: (hash01(i, 32) - 0.5) * 0.14 });
  return q;
};
/** rain streaks + splash rings over an area; deterministic in frame, intensity 0..1 */
const makeRain = (scene: THREE.Scene, r: R, area: [number, number, number, number] = [-16, 16, -12, 8]): Vfx | null => {
  const k = r.rain === true ? 0.7 : typeof r.rain === "number" ? r.rain : 0;
  if (k <= 0) return null;
  const n = Math.round(650 * Math.min(1, k)), H = 17;
  const base = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) base.set([
    area[0] + hash01(i, r.seed) * (area[1] - area[0]),
    hash01(i, r.seed + 1) * H,
    area[2] + hash01(i, r.seed + 2) * (area[3] - area[2])], i * 3);
  const pos = new Float32Array(n * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
    color: "#cfe4f7", transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
  streaks.frustumCulled = false;
  const root = new THREE.Group();
  root.add(streaks);
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 26; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 20),
      new THREE.MeshBasicMaterial({ color: "#d8ecfa", transparent: true, opacity: 0.4, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(area[0] + hash01(i, r.seed + 5) * (area[1] - area[0]), 0.06,
                      area[2] + hash01(i, r.seed + 6) * (area[3] - area[2]));
    root.add(ring);
    rings.push(ring);
  }
  scene.add(root);
  return { object: root, update: (f) => {
    for (let i = 0; i < n; i++) {
      const speed = 0.62 + hash01(i, r.seed + 3) * 0.3;
      const y = H - ((base[i * 3 + 1] + f * speed) % H);
      const x = base[i * 3] + y * 0.045, z = base[i * 3 + 2];
      pos.set([x, y, z, x - 0.09, y - 0.85, z], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
    rings.forEach((ring, i) => {
      const u = (f / 16 + hash01(i, r.seed + 7)) % 1;
      ring.scale.setScalar(0.5 + u * 1.7);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - u);
    });
  } };
};
const sway = (obj: THREE.Object3D, amp: number, speed: number, axis: "x" | "y" | "z" = "z", phase = 0): Vfx => {
  const base = obj.rotation[axis];
  return { object: obj, update: (f) => { obj.rotation[axis] = base + Math.sin(f * speed + phase) * amp; } };
};

// ---------------------------------------------------------------- busStopNight
/** Rain-ready night bus stop. Defaults: time "night", rain on, signText "BUS STOP", timeText "3:07",
 *  routeText "LAST BUS", accent teal. Pair with TOWN_NIGHT or TOWN_RAIN. flicker:true = dying streetlight. */
export const buildBusStopNight = (scene: THREE.Scene, p: BusStopParams = {}, seed = 1): Vfx[] => {
  const r = resolve({ ...p, rain: p.rain ?? true }, seed, "night", "#0f766e"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  const timeText = p.timeText ?? "3:07";
  // background: houses + trees + spire + moon, closing the world behind the shelter
  bgHouses(g, -21, pal, r.lit, r.seed + 40, 72, 8);
  tree(g, -13, -13, 1.25, r.seed + 1); tree(g, 14.5, -12, 1.05, r.seed + 2); tree(g, 20, -16, 1.4, r.seed + 3);
  const spire = group(g, -21, 0, -27);
  box(spire, 0, 6, 0, 5, 12, 5, plaster("#8a7a8c", [1.4, 3], 41));
  cone(spire, 0, 15.5, 0, 3.6, 7.5, roofMaterial({ base: "#33415c", repeat: [3, 2] }), { seg: 4, ry: Math.PI / 4 });
  panel(spire, 0, 9.5, 2.56, 1.4, 3, glowM("#ffd9a0", pal.winGain));
  if (r.time === "night" || r.time === "rain") {
    ball(g, 17, 21, -46, 2.1, glowM("#f4ecd8", 1.5), { shadow: false });
    halo(g, 17, 21, -46, 13, "#dfe9ff", 0.32);
  }
  // ground layers: pavement (mid/back), wet road (foreground), kerb between
  groundPlane(g, 90, 26, paving("#5d6b7a", "#39434f", 13), [16, 5], 0, -8.5, 0, 0.55);
  groundPlane(g, 90, 15, roadCanvas({ base: "#232c38", dark: "#151c26", seed: 14 }), [14, 3], 0, 7.5, -0.02, 0.32); // wet asphalt
  box(g, 0, 0.14, 0.4, 90, 0.3, 0.7, "#8b98a5");
  for (let i = -6; i <= 6; i++) // dashed centre line + stop line
    box(g, i * 4.4, 0.015, 6.4, 2.3, 0.03, 0.34, i % 2 ? "#e8e2c8" : "#f5c542", { shadow: false });
  box(g, -7.5, 0.015, 3.4, 0.4, 0.03, 5.4, "#e8e2c8", { shadow: false });
  const roadText = tex(1024, 256, (ctx) => {
    ctx.clearRect(0, 0, 1024, 256);
    ctx.fillStyle = "rgba(245,220,150,0.92)"; ctx.textAlign = "center";
    fitFont(ctx, "BUS STOP", 950, 190);
    ctx.fillText("BUS STOP", 512, 185);
  });
  panel(g, 3.4, 0.02, 3.1, 11, 2.75, new THREE.MeshBasicMaterial({ map: toTexture(roadText), transparent: true, opacity: 0.85, fog: false }),
        { rx: -Math.PI / 2 });
  puddle(g, -4.6, 2.2, 2.6, 1.05, pal); puddle(g, 6.8, 4.6, 3.2, 1.3, pal);
  puddle(g, -1.2, -1.6, 1.7, 0.8, pal); puddle(g, 9.5, -0.6, 1.5, 0.7, pal, "#8be9d8");
  // mid: the shelter — posts, slanted roof, glass back/side, bench, timetable clue, hanging 3:07 sign
  const sh = group(g, 0, 0, -4.6);
  for (const sx of [-4.4, 4.4]) for (const sz of [-1.5, 1.5])
    cyl(sh, sx, 3.1, sz, 0.17, 0.2, 6.2, "#173f3a", { seg: 10 });
  box(sh, 0, 6.55, 0, 10.4, 0.34, 4.4, roofMaterial({ base: r.accent, repeat: [3, 1.2], roughness: 0.6 }), { rx: 0.07 });
  box(sh, 0, 6.28, 2.05, 10.4, 0.5, 0.24, "#ffb637");
  panel(sh, 0, 3.3, -1.5, 8.8, 5.2, glassM("#a8d8e8", 0.2));
  panel(sh, -4.4, 3.3, 0, 3, 5.2, glassM("#a8d8e8", 0.16), { ry: Math.PI / 2 });
  for (const sx of [-2.2, 0, 2.2]) box(sh, sx, 3.3, -1.48, 0.14, 5.2, 0.1, "#173f3a", { shadow: false });
  sign(sh, 0, 5.35, 1.72, 6.8, 1.55, `${p.signText ?? "BUS STOP"}  ${timeText}`,
       { sub: p.routeText ?? "LAST BUS", bg: "#0b2e35", fg: "#ffffff", accent: "#ffb637", glow: 1.12 });
  bench(sh, -0.6, -0.75, 0, "#8a5a34", "#173f3a");
  // timetable board: the 3:07 circled in red is the story clue
  const tt = tex(384, 640, (ctx) => {
    ctx.fillStyle = "#fff6dd"; ctx.fillRect(0, 0, 384, 640);
    ctx.fillStyle = "#0b2e35"; ctx.fillRect(0, 0, 384, 92);
    ctx.fillStyle = "#ffb637"; ctx.textAlign = "center"; ctx.font = "900 52px Arial";
    ctx.fillText("TIMES", 192, 64);
    ctx.font = "700 46px Arial";
    ["11:40", "12:25", "1:10", "2:05", timeText, "— —"].forEach((t, i) => {
      ctx.fillStyle = t === timeText ? "#c62828" : "#334155";
      ctx.fillText(t, 192, 175 + i * 76);
      if (t === timeText) { ctx.strokeStyle = "#c62828"; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(192, 160 + i * 76, 118, 42, -0.04, 0, 7); ctx.stroke(); }
    });
  });
  box(sh, 3.55, 3.15, -1.38, 1.9, 3.3, 0.14, "#173f3a");
  panel(sh, 3.55, 3.15, -1.29, 1.7, 3.1, new THREE.MeshBasicMaterial({ map: toTexture(tt), fog: false }));
  poster(sh, -3.4, 3.35, -1.4, 2.1, 3, p.posterText ?? "NIGHT BUS", ["ONE WAY", "NO CHANGE"], { motif: "bus", accent: "#c62828" });
  // clues on the bench: a forgotten umbrella + a bag
  const umb = group(sh, 1.9, 1.62, -0.7, 0.5);
  cone(umb, 0, 0.32, 0, 0.62, 2.5, "#c62828", { rz: Math.PI / 2 - 0.12, seg: 10 });
  cyl(umb, 1.55, 0.18, 0, 0.05, 0.05, 1.1, "#26303a", { rz: Math.PI / 2, seg: 6 });
  box(sh, -2.9, 2.05, -0.72, 1.25, 0.95, 0.62, "#5b4bc4");
  box(sh, -2.9, 2.62, -0.72, 0.8, 0.16, 0.2, "#ffb637");
  // sign pole + streetlights (near one can flicker)
  const pole = group(g, 6.4, 0, -2.2);
  cyl(pole, 0, 3.6, 0, 0.13, 0.17, 7.2, "#22303c", { seg: 10 });
  const disc = cyl(pole, 0, 6.9, 0, 1.05, 1.05, 0.16, "#c62828", { rx: Math.PI / 2, seg: 24 });
  disc.material = glowM("#c62828", 0.75);
  sign(pole, 0, 6.9, 0.12, 1.9, 0.95, "BUS", { bg: "#c62828", fg: "#ffffff", accent: "#ffffff", frame: "#c62828" });
  sign(pole, 0, 5.35, 0.1, 2.2, 1.05, timeText, { bg: "#101820", fg: "#ffb637", accent: "#ffb637", glow: 1.25 });
  const lampA = lampPost(g, -7.2, -1.4, pal, { arm: 1.9 });
  lampPost(g, 13.5, -3.4, pal, { arm: -1.7, light: false });
  halo(g, 11.8, 7.85, -3.4, 3.6, "#ffca7a", 0.3 * pal.lampGlow + 0.05);
  // foreground edges: bin, bollards, dropped ticket, wet footprints leading away
  bin(g, 8.6, 1.6, r.accent);
  for (const bx of [-9.5, 10.8]) { cyl(g, bx, 0.85, 0.9, 0.3, 0.34, 1.7, "#22303c", { seg: 12 });
    cyl(g, bx, 1.42, 0.9, 0.32, 0.32, 0.24, "#f5c542", { seg: 12 }); }
  panel(g, 2.6, 0.05, 0.9, 0.95, 0.55, "#fff6dd", { rx: -Math.PI / 2, rz: 0.6 });
  for (let i = 0; i < 6; i++)
    flatDisc(g, -0.8 + (i % 2) * 0.75 - i * 0.32, -2.4 + i * 0.95, 0.3, 0.52,
             new THREE.MeshBasicMaterial({ color: "#0d1622", transparent: true, opacity: 0.5, depthWrite: false }), 0.04);
  hedge(g, -11.5, -6.5, 7, 1.7, 0.25); hedge(g, 12, -7, 8, 1.7, -0.2);
  flowers(g, -11.5, -5.4, 6, r.seed, 18);
  const fx: Vfx[] = [];
  const rain = makeRain(scene, r);
  if (rain) fx.push(rain);
  if (p.flicker && lampA.light) {
    const light = lampA.light, base = light.intensity;
    fx.push({ object: lampA.group, update: (f) => {
      const drop = hash01(Math.floor(f / 3), r.seed + 9);
      light.intensity = base * (drop > 0.86 ? 0.25 : 0.9 + drop * 0.15);
    } });
  }
  return fx;
};

// ---------------------------------------------------------------- schoolGate
/** School entrance. Defaults: time "day", signText "SUNRISE SCHOOL", motto "LEARN • GROW • SHINE",
 *  accent teal. Pair with TOWN_DAY (or TOWN_DUSK for after-school). Flag + bunting sway. */
export const buildSchoolGate = (scene: THREE.Scene, p: SchoolGateParams = {}, seed = 1): Vfx[] => {
  const r = resolve(p, seed, "day", "#0f766e"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  groundPlane(g, 110, 60, speckle("#3f8f4f", ["#57ab5e", "#2c6e3e", "#7cc46a"], 6500, 15, 3), [18, 10], 0, -14);
  groundPlane(g, 110, 13, roadCanvas({ base: "#3a4656", dark: "#2a3442", seed: 16 }), [14, 2.4], 0, 8.5, -0.02, 0.7);
  for (let i = -3; i <= 3; i++) box(g, i * 2.1, 0.02, 5.2, 1.25, 0.04, 4.6, "#f2ead8", { shadow: false }); // crossing
  box(g, 0, 0.14, 1.9, 110, 0.3, 0.7, "#9aa3ab");
  groundPlane(g, 7.5, 26, paving("#d8c9a8", "#a8946e", 17), [2.2, 8], 0, -8, 0.02); // path to the door
  // background: the school building with clock tower
  const sch = group(g, 0, 0, -17);
  box(sch, 0, 5.5, 0, 34, 11, 8, plaster(p.wall ?? "#f2e3c2", [8, 3], 18));
  box(sch, 0, 1.1, 4.06, 34, 2.2, 0.18, r.accent);
  for (const s of [-1, 1]) box(sch, 0, 12.1, s * 1.9, 35.4, 0.36, 5.4, roofMaterial({ base: p.roof ?? "#b03a2e", repeat: [5, 1.4] }), { rx: s * 0.55 });
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) {
    if (i === 3 && j === 0) continue;
    windowUnit(sch, -13.5 + i * 4.5, 4.4 + j * 4.1, 4.08, 2.3, 2.9, pal, { lit: hash01(i * 7 + j, r.seed) < r.lit, frame: "#ffffff" });
  }
  const tower = group(sch, 0, 0, 3.2);
  box(tower, 0, 8, 0, 6.4, 16, 3.4, plaster(shade(p.wall ?? "#f2e3c2", 0.94), [1.6, 4], 19));
  cone(tower, 0, 18.2, 0, 4.6, 4.6, roofMaterial({ base: p.roof ?? "#b03a2e", repeat: [4, 2] }), { seg: 4, ry: Math.PI / 4 });
  clockFace(tower, 0, 13.4, 1.78, 1.55, "8:00", "#0b2e35");
  doorUnit(tower, 0, 1.78, r.accent, { w: 3.2, h: 5.8, glass: pal.win });
  for (let i = 0; i < 3; i++) box(tower, 0, 0.18 + i * 0.02, 2.6 + i * 0.55, 5.4 - i * 0.7, 0.36, 0.8, "#b8b0a0");
  tree(g, -15, -12, 1.35, r.seed + 3); tree(g, 15.5, -11, 1.2, r.seed + 4); tree(g, -20, -18, 1.6, r.seed + 5);
  bgHouses(g, -30, pal, r.lit, r.seed + 60, 86, 8);
  // mid: brick pillars, open iron gates, arch sign, notice board, flag
  for (const s of [-1, 1]) {
    const pil = group(g, s * 5.6, 0, -3.4);
    box(pil, 0, 3.1, 0, 1.9, 6.2, 1.9, brickMaterial({ base: "#b05a44", mortar: "#e2d5c0", seed: 20, repeat: [1, 2.4] }));
    box(pil, 0, 6.45, 0, 2.5, 0.5, 2.5, "#f2ead8");
    ball(pil, 0, 7.15, 0, 0.62, r.accent);
    if (pal.lamp > 0) { box(pil, 0, 5.1, 1.02, 0.7, 0.9, 0.3, glowM("#ffca7a", 1.8), { shadow: false });
      halo(pil, 0, 5.1, 1.3, 3.2, "#ffca7a", 0.45); }
    const gate = group(g, s * 4.6, 0, -3.4, s * -0.85); // swung open into the grounds
    ironFence(gate, s * -2.1, 0, 4.2, 0, 3.6, "#173f3a");
  }
  box(g, 0, 8.15, -3.4, 13.4, 0.42, 0.42, "#173f3a");
  sign(g, 0, 9.35, -3.4, 12.6, 2.1, p.signText ?? "SUNRISE SCHOOL",
       { sub: p.motto ?? p.subText ?? "LEARN • GROW • SHINE", bg: "#0b2e35", accent: "#ffb637", glow: r.time === "day" ? 1 : 1.15 });
  ironFence(g, -11.8, -3.4, 10.4, 0, 3.4, "#173f3a");
  ironFence(g, 11.8, -3.4, 10.4, 0, 3.4, "#173f3a");
  hedge(g, -11.8, -4.6, 10, 1.6); hedge(g, 11.8, -4.6, 10, 1.6);
  flowers(g, -8.5, -2.2, 5.5, r.seed + 6); flowers(g, 8.5, -2.2, 5.5, r.seed + 7);
  noticeBoard(g, 7.6, 3.4, -2.6, 3.6, 3.2, "NOTICE", -0.18);
  poster(g, -7.4, 3.5, -2.9, 2.2, 3.1, "READ!", ["EVERY DAY"], { motif: "book", accent: "#1f7a8c", tilt: 0.03 });
  // flag pole with a waving flag (animated)
  const fp = group(g, -8.8, 0, -8.5);
  cyl(fp, 0, 6.5, 0, 0.11, 0.16, 13, "#c8ccd2", { seg: 10 });
  ball(fp, 0, 13.25, 0, 0.3, "#d9a441");
  const flag = group(fp, 0.1, 12.1, 0);
  const flagCanvas = tex(512, 320, (ctx) => {
    ctx.fillStyle = r.accent; ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = "#ffb637"; ctx.beginPath(); ctx.arc(150, 160, 74, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.font = "900 92px Arial";
    ctx.fillText("S", 150, 196);
    ctx.fillRect(0, 262, 512, 58);
  });
  for (let i = 0; i < 4; i++) {
    const seg = panel(flag, 0.65 + i * 1.28, Math.sin(i * 1.1) * 0.16, Math.cos(i * 1.1) * 0.14, 1.32, 2.5,
      new THREE.MeshStandardMaterial({ map: toTexture(flagCanvas, [0.25, 1]), side: THREE.DoubleSide, roughness: 0.9 }));
    seg.material = (seg.material as THREE.MeshStandardMaterial).clone();
    (seg.material as THREE.MeshStandardMaterial).map = toTexture(flagCanvas);
    (seg.material as THREE.MeshStandardMaterial).map!.repeat.set(0.25, 1);
    (seg.material as THREE.MeshStandardMaterial).map!.offset.set(i * 0.25, 0);
    seg.rotation.y = Math.sin(i * 1.1) * 0.34;
  }
  const bunt = bunting(g, [-5.6, 7.6, -3.2], [5.6, 7.6, -3.2], 1.15);
  // bicycle rack + simple bikes (right), bench + dropped school bag (foreground clue)
  const rack = group(g, 10.6, 0, -6.8, -0.35);
  for (let i = 0; i < 3; i++) {
    const bike = group(rack, i * 1.7 - 1.7, 0, 0);
    for (const s of [-1, 1]) {
      const wheel = place(bike, new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.09, 8, 22), M("#26303a", 0.6)), s * 0.95, 0.8, 0);
      wheel.rotation.y = 0;
    }
    cyl(bike, 0, 1.45, 0, 0.07, 0.07, 1.9, ["#d64533", "#1f7a8c", "#ffb637"][i], { rz: Math.PI / 2 - 0.18, seg: 7 });
    cyl(bike, -0.72, 1.5, 0, 0.06, 0.06, 1.5, "#8a939c", { rz: 0.5, seg: 7 });
    box(bike, -0.95, 2.15, 0, 0.72, 0.16, 0.42, "#3a2a20");
    cyl(bike, 0.92, 1.85, 0, 0.06, 0.06, 1.5, "#8a939c", { rz: -0.35, seg: 7 });
    box(bike, 1.12, 2.5, 0, 0.14, 0.14, 1.05, "#26303a");
  }
  bench(g, -8.2, 0.4, 0.35);
  bin(g, 8.8, 0.6, r.accent);
  const bag = group(g, 3.1, 0, 2.6, 0.7);
  box(bag, 0, 0.72, 0, 1.5, 1.45, 0.85, "#d64533");
  box(bag, 0, 1.05, 0.46, 1.1, 0.8, 0.12, "#ffb637");
  box(bag, 0, 1.62, 0, 0.85, 0.34, 0.3, "#8c2f24");
  lampPost(g, -12.5, 0.8, pal, { arm: 1.7 });
  const fx: Vfx[] = [sway(flag, 0.13, 0.11, "y"), sway(bunt, 0.02, 0.07, "x")];
  const rain = makeRain(scene, r);
  if (rain) fx.push(rain);
  return fx;
};

// ---------------------------------------------------------------- classroom
/** Classroom interior, open toward camera (+Z) and right (+X) like kitchen. Defaults: time "day",
 *  boardText "TODAY: OUR TOWN", classText "CLASS 3B", accent teal. Pair with INTERIOR_WARM / TOWN_DAY. */
export const buildClassroom = (scene: THREE.Scene, p: ClassroomParams = {}, seed = 1): Vfx[] => {
  const r = resolve(p, seed, "day", "#0f766e"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  const wall = p.wall ?? "#f6e8c8";
  groundPlane(g, 46, 40, woodCanvas({ base: "#c99a5e", dark: "#8a6238", seed: 21 }), [7, 6], 0, -2, 0, 0.7);
  flatDisc(g, 0.5, -0.5, 5.6, 3.9, matTex(tiles("#2e7fb8", "#f2b84b", 6, "#1d5a84"), [2, 2]), 0.03);
  box(g, 0, 5.75, -9, 30, 11.5, 0.6, plaster(wall, [7, 3], 22));
  box(g, 0, 1.7, -8.62, 30, 3.4, 0.22, plaster(r.accent, [7, 1], 23));
  box(g, -13, 5.75, -2, 0.6, 11.5, 26, plaster(shade(wall, 0.95), [6, 3], 24));
  box(g, -12.62, 1.7, -2, 0.22, 3.4, 26, plaster(shade(r.accent, 0.92), [6, 1], 25));
  box(g, 0, 11.6, -2, 34, 0.4, 30, plaster("#f8f2e2", [6, 5], 26));
  for (const bx of [-9, -3, 3, 9]) box(g, bx, 11.15, -2, 0.7, 0.55, 26, "#8a6238");
  // back wall: chalkboard with the lesson + a circled 3:07, alphabet strip, clock, posters
  const board = tex(1024, 512, (ctx) => {
    ctx.fillStyle = "#1e4d3f"; ctx.fillRect(0, 0, 1024, 512);
    const rr = rng(27);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    for (let i = 0; i < 40; i++) ctx.fillRect(rr() * 1024, rr() * 512, 90 + rr() * 160, 26);
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "left";
    fitFont(ctx, p.boardText ?? "TODAY: OUR TOWN", 900, 92, 700, "Georgia");
    ctx.fillText(p.boardText ?? "TODAY: OUR TOWN", 56, 118);
    ctx.font = "700 58px Georgia";
    ctx.fillText("1. Who waits at the stop?", 56, 228);
    ctx.fillText("2. What time is the bus?", 56, 322);
    ctx.fillStyle = "#ffe28a"; ctx.font = "900 96px Georgia";
    ctx.fillText("3:07", 700, 452);
    ctx.strokeStyle = "#ff8fa3"; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.ellipse(800, 420, 132, 62, -0.03, 0, 7); ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 6; // chalk house + sun
    ctx.strokeRect(80, 380, 110, 84);
    ctx.beginPath(); ctx.moveTo(66, 382); ctx.lineTo(135, 318); ctx.lineTo(204, 382); ctx.stroke();
    ctx.beginPath(); ctx.arc(292, 372, 34, 0, 7); ctx.stroke();
  });
  box(g, -1.5, 6.6, -8.55, 14.6, 7.1, 0.3, "#8a6238");
  panel(g, -1.5, 6.6, -8.38, 13.9, 6.4, new THREE.MeshBasicMaterial({ map: toTexture(board), fog: false }));
  box(g, -1.5, 2.95, -8.3, 14.6, 0.24, 0.7, "#a87c48");
  for (let i = 0; i < 4; i++) box(g, -6.5 + i * 0.7, 3.14, -8.28, 0.5, 0.13, 0.13, i % 2 ? "#ffe28a" : "#ffffff", { shadow: false });
  const alpha = tex(1024, 96, (ctx) => {
    const cols = ["#d64533", "#1f7a8c", "#e8a020", "#5b4bc4", "#2e9e5b"];
    ctx.textAlign = "center"; ctx.font = "900 62px Arial";
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach((ch, i) => {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(6 + i * 39, 8, 34, 80);
      ctx.fillStyle = "#ffffff"; ctx.fillText(ch, 23 + i * 39, 70);
    });
  });
  panel(g, -1.5, 10.65, -8.66, 15.5, 1.45, new THREE.MeshBasicMaterial({ map: toTexture(alpha), fog: false }));
  clockFace(g, 8.6, 9.3, -8.6, 1.25, "3:07", "#26303a");
  sign(g, 8.6, 7.35, -8.6, 4.6, 1.25, p.classText ?? p.signText ?? "CLASS 3B", { bg: r.accent, accent: "#ffb637" });
  poster(g, 11.6, 4.9, -8.66, 2.7, 3.7, "READ", ["EVERY DAY"], { motif: "book", accent: "#d64533" });
  poster(g, -11.2, 7.4, -8.66, 2.7, 3.7, "123", ["COUNT WITH ME"], { motif: "star", accent: "#5b4bc4", tilt: -0.02 });
  // left wall windows with curtains + radiator; right side bookshelf + cubbies
  for (const wz of [-6.2, -0.6, 5]) {
    const wq = group(g, -12.6, 6.9, wz, Math.PI / 2);
    windowUnit(wq, 0, 0, 0, 3.6, 5.2, pal, { curtain: "#e86aa8" });
  }
  for (let i = 0; i < 9; i++) box(g, -12.35, 1.5, -7.6 + i * 0.62, 0.5, 2.5, 0.42, "#e8e2d4");
  const shelf = group(g, 11.8, 0, -6.4, -0.12);
  box(shelf, 0, 3.4, -0.5, 6.4, 6.8, 0.3, "#8a6238");
  for (let s = 0; s < 3; s++) {
    box(shelf, 0, 0.7 + s * 2.25, 0, 6.2, 0.24, 1.15, "#a87c48");
    booksRow(shelf, -0.4, 0.84 + s * 2.25, 0, 11);
  }
  ball(shelf, 2.45, 5.9, 0, 0.85, "#3a86c8"); // globe
  ball(shelf, 2.2, 6.15, 0.55, 0.42, "#57ab5e", { shadow: false });
  cyl(shelf, 2.45, 4.85, 0, 0.14, 0.3, 0.7, "#8a6238", { seg: 9 });
  const cub = group(g, 12.2, 0, 0.6, -Math.PI / 2);
  box(cub, 0, 2.1, -0.45, 7.6, 4.2, 0.3, "#a87c48");
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    box(cub, -2.85 + i * 1.9, 1.15 + j * 1.95, 0, 1.65, 1.7, 0.95, shade("#c99a5e", 0.9 + hash01(i * 2 + j, 28) * 0.2));
    if (hash01(i * 3 + j, 29) > 0.3) box(cub, -2.85 + i * 1.9, 0.95 + j * 1.95, 0.35, 1.05, 1.25, 0.55, BOOKS[(i + j * 3) % BOOKS.length]);
  }
  // teacher desk with apple/books/mug; pupil desks in two banks, centre aisle clear for actors
  const td = table(g, -1.5, -5.6, 7.4, 2.7, 0, "#a87c48", 2.7);
  booksRow(td, -2.2, 2.82, 0.2, 4);
  ball(td, 1.8, 3.18, 0.5, 0.36, "#d64533");
  cyl(td, 1.8, 3.58, 0.5, 0.05, 0.05, 0.34, "#5a3a22", { seg: 6 });
  cyl(td, 2.8, 3.12, -0.4, 0.34, 0.3, 0.62, "#ffb637", { seg: 12 });
  chair(g, -1.5, -7.1, 0, "#5b4bc4", 1.65);
  const deskCols = ["#2e7fb8", "#e86aa8", "#2e9e5b", "#f2b84b"];
  let di = 0;
  for (const bx of [-6.4, 4.6]) for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) {
    const x = bx + col * 3.5, z = -2.2 + row * 3.6, c = deskCols[di % deskCols.length];
    const d = table(g, x, z, 2.9, 2, (hash01(di, 30) - 0.5) * 0.1, "#e0b87e", 2.35);
    box(d, 0, 1.15, -0.82, 2.7, 2.1, 0.16, c);
    box(d, -0.6, 2.55, 0.1, 1.15, 0.16, 0.85, BOOKS[di % BOOKS.length], { ry: hash01(di, 31) * 0.7 });
    cyl(d, 0.75, 2.52, 0.35, 0.06, 0.06, 0.95, "#ffb637", { rz: Math.PI / 2, ry: 0.5, seg: 6, shadow: false });
    chair(g, x, z + 1.95, Math.PI + (hash01(di, 32) - 0.5) * 0.35, c, 1.45);
    if (di % 3 === 0) box(g, x + 1.85, 0.68, z + 1.4, 1.15, 1.35, 0.7, BOOKS[(di + 2) % BOOKS.length], { ry: hash01(di, 33) });
    di++;
  }
  // one empty desk near the aisle with a note on it — the clue
  panel(g, 2.2, 2.62, -2.1, 1.05, 0.75, "#ffffff", { rx: -Math.PI / 2, rz: 0.35 });
  // ceiling lamps + bunting; foreground desk corners frame the shot
  for (const lx of [-5.5, 3.5]) {
    cyl(g, lx, 10.6, -2.5, 0.06, 0.06, 1.6, "#26303a", { seg: 6 });
    cone(g, lx, 9.65, -2.5, 1.05, 0.95, r.accent, { seg: 16 });
    ball(g, lx, 9.25, -2.5, 0.42, glowM("#ffe2b0", 1.5), { shadow: false });
    const pl = new THREE.PointLight("#ffd9a0", r.time === "day" ? 7 : 16, 24, 1.8);
    pl.position.set(lx, 9.1, -2.5);
    g.add(pl);
  }
  const bunt = bunting(g, [-11.5, 10.3, -8.2], [10.5, 10.3, -8.2], 1.3);
  table(g, -9.6, 5.6, 3.4, 2.3, 0.22, "#e0b87e", 2.35);
  chair(g, 9.8, 5.2, Math.PI - 0.4, "#e86aa8", 1.45);
  plantPot(g, -11.4, 0, -7.8, 1.25);
  // ---- extra lived-in props (original): coat hooks + bags, reading corner, storage, ceiling fan,
  // teacher-desk clutter, sill plants, door. Edges/corners only; centre aisle stays clear for actors.
  const hookRail = group(g, -11.3, 0, -8.55);
  box(hookRail, 0, 4.95, 0, 4.6, 0.32, 0.22, "#8a6238");
  ["#d64533", "#ffb637", "#2ec4b6", "#5b4bc4"].forEach((c, i) => {
    const hx = -1.7 + i * 1.13;
    ball(hookRail, hx, 4.95, 0.24, 0.13, "#d9a441", { shadow: false });
    if (i % 2) { // coat: shoulders + hanging body + sleeves
      box(hookRail, hx, 3.85, 0.32, 0.95, 1.85, 0.34, c);
      box(hookRail, hx - 0.58, 3.95, 0.3, 0.3, 1.35, 0.3, shade(c, 0.85), { rz: 0.18 });
      box(hookRail, hx + 0.58, 3.95, 0.3, 0.3, 1.35, 0.3, shade(c, 0.85), { rz: -0.18 });
    } else { // school bag on its hook
      box(hookRail, hx, 3.7, 0.38, 1.0, 1.3, 0.55, c);
      box(hookRail, hx, 3.95, 0.7, 0.72, 0.62, 0.12, shade(c, 1.3));
      box(hookRail, hx, 4.52, 0.38, 0.55, 0.3, 0.2, shade(c, 0.7));
    }
  });
  // reading corner, front-left: beanbags, book crate, cushion
  for (const [bxx, bzz, bc] of [[-11.2, 2.6, "#e86aa8"], [-9.4, 3.9, "#2ec4b6"]] as const) {
    ball(g, bxx, 0.72, bzz, 1.35, bc, { sy: 0.58 });
    ball(g, bxx, 1.18, bzz - 0.25, 0.95, shade(bc, 1.12), { sy: 0.5 });
  }
  const bookCrate = group(g, -11.5, 0, 5.1, 0.3);
  box(bookCrate, 0, 0.62, 0, 2.5, 1.25, 1.8, "#b0824f");
  box(bookCrate, 0, 1.18, 0, 2.65, 0.2, 1.95, "#8a6238");
  booksRow(bookCrate, -0.15, 1.05, 0, 6);
  box(g, -8.1, 0.32, 2.2, 1.7, 0.6, 1.7, "#ffb637", { ry: 0.4 });
  // storage cabinet with labelled boxes, right wall between shelf and cubbies
  const store = group(g, 12.75, 0, -3.3, -Math.PI / 2);
  box(store, 0, 3.1, -0.55, 5.2, 6.2, 0.3, "#7a5a34");
  for (let sh = 0; sh < 3; sh++) {
    box(store, 0, 0.55 + sh * 2.05, 0, 5.0, 0.22, 1.35, "#a87c48");
    for (let i = 0; i < 3; i++) {
      const c = ["#f2b84b", "#7fc8bc", "#e8a8c0", "#a8c8e8", "#b8e0a8", "#f2d492"][(sh * 3 + i) % 6];
      box(store, -1.65 + i * 1.65, 1.32 + sh * 2.05, 0.05, 1.45, 1.35, 1.15, c);
      box(store, -1.65 + i * 1.65, 1.45 + sh * 2.05, 0.66, 0.85, 0.5, 0.05, "#fff6dd");
    }
  }
  plantPot(g, 12.55, 6.35, -3.3, 0.95);
  // stacked spare chairs, back-right corner
  for (let i = 0; i < 3; i++) chair(g, 13.1, -8.0, Math.PI + i * 0.14, "#2e7fb8", 1.45 + i * 0.62);
  // teacher-desk clutter: paper stack, hand bell, water bottle, pencil pot
  box(td, 0.4, 2.92, 0.75, 1.5, 0.22, 1.05, "#ffffff", { ry: 0.18 });
  box(td, 0.45, 3.06, 0.72, 1.35, 0.08, 0.92, "#ffe9a8", { ry: -0.1 });
  ball(td, -3.15, 2.98, 0.65, 0.34, "#d9a441", { sy: 0.72 });
  ball(td, -3.15, 3.3, 0.65, 0.11, "#26303a", { shadow: false });
  cyl(td, 3.35, 3.35, 0.6, 0.24, 0.28, 1.05, "#3a86c8", { seg: 12 });
  cyl(td, 3.35, 3.98, 0.6, 0.13, 0.13, 0.24, "#26303a", { seg: 10 });
  cyl(td, -1.15, 3.12, 0.8, 0.32, 0.27, 0.6, "#d64533", { seg: 12 });
  for (let i = 0; i < 4; i++)
    cyl(td, -1.28 + i * 0.17, 3.62, 0.8, 0.045, 0.045, 0.85, ["#ffb637", "#2ec4b6", "#e86aa8", "#5b8cff"][i],
        { rz: (i - 1.5) * 0.14, seg: 6, shadow: false });
  // lunch boxes + bottles left on a few pupil desks; dropped papers/ruler at the aisle edge
  for (const [dx, dz, dc] of [[-6.4, -2.2, "#ff5d73"], [8.1, 1.4, "#2ec4b6"], [-2.9, 5.0, "#ffb637"]] as const) {
    box(g, dx + 0.75, 2.78, dz - 0.45, 1.05, 0.5, 0.78, dc, { ry: 0.3 });
    box(g, dx + 0.75, 3.08, dz - 0.45, 0.6, 0.14, 0.3, shade(dc, 0.72), { ry: 0.3 });
    cyl(g, dx - 1.05, 2.98, dz + 0.55, 0.2, 0.23, 0.9, "#8be9d8", { seg: 10 });
  }
  panel(g, 1.7, 0.06, 3.6, 1.05, 0.75, "#ffffff", { rx: -Math.PI / 2, rz: 0.7 });
  panel(g, -1.9, 0.06, 5.3, 1.05, 0.75, "#ffe9a8", { rx: -Math.PI / 2, rz: -0.4 });
  box(g, 2.9, 0.09, 1.8, 1.35, 0.07, 0.24, "#f5c542", { ry: 0.8 });
  // sill plants under two windows + a globe-side atlas stack by the shelf
  plantPot(g, -12.05, 4.32, -0.6, 0.72);
  plantPot(g, -12.05, 4.32, 5.0, 0.62);
  box(g, 9.9, 0.28, -7.9, 1.9, 0.5, 1.45, "#1f7a8c", { ry: 0.22 });
  box(g, 9.95, 0.75, -7.88, 1.7, 0.44, 1.3, "#d64533", { ry: -0.12 });
  box(g, 9.9, 1.18, -7.9, 1.5, 0.4, 1.15, "#ffb637", { ry: 0.35 });
  // classroom door, front-left wall, with a small round window
  const cDoor = group(g, -12.55, 0, 8.7, Math.PI / 2);
  doorUnit(cDoor, 0, 0, r.accent, { w: 3.0, h: 6.6, glass: pal.win, sign: p.classText ?? "CLASS 3B" });
  // ceiling fan (animated): rod fixed, blades spin as a pure function of frame
  const fan = group(g, 0, 10.5, -2);
  cyl(fan, 0, 0.55, 0, 0.09, 0.09, 1.1, "#26303a", { seg: 8 });
  const blades = group(fan, 0, 0, 0);
  ball(blades, 0, -0.12, 0, 0.52, "#8a6238", { sy: 0.7 });
  for (let i = 0; i < 4; i++) {
    const bg = group(blades, 0, 0, 0, (i * Math.PI) / 2);
    box(bg, 2.15, 0, 0, 3.6, 0.1, 0.95, "#c8a468", { rz: 0.1 });
  }
  ball(blades, 0, -0.62, 0, 0.36, glowM("#ffe2b0", r.time === "day" ? 0.7 : 1.5), { shadow: false });
  return [sway(bunt, 0.015, 0.06, "x"),
          { object: blades, update: (f) => { blades.rotation.y = f * 0.32; } }];
};

// ---------------------------------------------------------------- bedroom
/** Bedroom interior. Defaults: time "night", timeText "3:07" (alarm clock), posterText "DREAM BIG",
 *  accent purple, blanket teal stars. Pair with INTERIOR_WARM (evening) or TOWN_NIGHT. */
export const buildBedroom = (scene: THREE.Scene, p: BedroomParams = {}, seed = 1): Vfx[] => {
  const r = resolve(p, seed, "night", "#6d4bc4"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  const wall = p.wall ?? "#cdbcf2";
  groundPlane(g, 44, 38, woodCanvas({ base: "#b0824f", dark: "#7a5a34", seed: 34 }), [6, 5], 0, -2, 0, 0.75);
  flatDisc(g, -0.5, 0.8, 5.8, 4.1, matTex(tiles(r.accent, "#ffd6ec", 5, shade(r.accent, 0.7)), [2, 2]), 0.03);
  box(g, 0, 5.75, -9, 29, 11.5, 0.6, plaster(wall, [7, 3], 35));
  box(g, -12.5, 5.75, -2, 0.6, 11.5, 26, plaster(shade(wall, 0.94), [6, 3], 36));
  box(g, 0, 11.6, -2, 33, 0.4, 29, plaster("#f4ecff", [6, 5], 37));
  // star wallpaper band + photo string on the back wall
  const stars = tex(1024, 128, (ctx) => {
    ctx.fillStyle = shade(wall, 0.82); ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = "#ffe28a";
    for (let i = 0; i < 26; i++) { const x = 20 + i * 39, y = 34 + (i % 3) * 30;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); }
  });
  panel(g, 0, 10.2, -8.66, 28, 1.7, matTex(stars, [3, 1]));
  // window (back right) with time-of-day sky pane + curtains
  const skyPane = tex(384, 512, (ctx) => {
    const grd = ctx.createLinearGradient(0, 0, 0, 512);
    if (r.time === "day") { grd.addColorStop(0, "#6fb7e8"); grd.addColorStop(1, "#d8f0ff"); }
    else if (r.time === "dusk") { grd.addColorStop(0, "#5b4bc4"); grd.addColorStop(0.65, "#f28c5a"); grd.addColorStop(1, "#ffd9a0"); }
    else if (r.time === "rain") { grd.addColorStop(0, "#5f748c"); grd.addColorStop(1, "#93a7ba"); }
    else { grd.addColorStop(0, "#0b1530"); grd.addColorStop(1, "#2a3f6e"); }
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 384, 512);
    if (r.time === "night") {
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.4 + hash01(i, 38) * 0.6;
        ctx.beginPath(); ctx.arc(hash01(i, 39) * 384, hash01(i, 40) * 430, 1.6 + hash01(i, 41) * 2, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.fillStyle = "#f4ecd8";
      ctx.beginPath(); ctx.arc(292, 104, 44, 0, 7); ctx.fill();
      ctx.fillStyle = "#16264d"; ctx.beginPath(); ctx.arc(268, 88, 38, 0, 7); ctx.fill();
    }
    if (r.time === "day" || r.time === "dusk") {
      ctx.fillStyle = r.time === "day" ? "#fff3b4" : "#ffb37a";
      ctx.beginPath(); ctx.arc(292, r.time === "day" ? 104 : 400, 46, 0, 7); ctx.fill();
    }
    ctx.fillStyle = "rgba(20,30,50,0.85)"; // rooftops silhouette
    ctx.fillRect(0, 452, 120, 60); ctx.fillRect(150, 432, 110, 80); ctx.fillRect(290, 458, 94, 54);
    ctx.beginPath(); ctx.moveTo(-6, 452); ctx.lineTo(60, 408); ctx.lineTo(126, 452); ctx.fill();
    if (r.time === "rain") { ctx.strokeStyle = "rgba(220,238,250,0.75)"; ctx.lineWidth = 3;
      for (let i = 0; i < 46; i++) { const x = hash01(i, 42) * 384, y = hash01(i, 43) * 512;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 42); ctx.stroke(); } }
  });
  const win = group(g, 7.4, 6.7, -8.62);
  box(win, 0, 0, -0.05, 6.5, 7.3, 0.26, "#ffffff");
  panel(win, 0, 0, 0.1, 5.9, 6.7, new THREE.MeshBasicMaterial({ map: toTexture(skyPane), fog: false,
    color: new THREE.Color().setScalar(r.time === "night" ? 1.05 : 1.12) }));
  box(win, 0, 0, 0.18, 0.18, 6.7, 0.1, "#ffffff");
  box(win, 0, 0.6, 0.18, 5.9, 0.18, 0.1, "#ffffff");
  box(win, 0, -3.85, 0.3, 7.1, 0.26, 0.8, "#ffffff");
  for (const s of [-1, 1]) box(win, s * 3.35, 0.25, 0.42, 1.25, 7.6, 0.2, fabricMaterial({ base: r.accent, accent: shade(r.accent, 0.75), stripes: 8, repeat: [1, 2] }));
  cyl(win, 0, 4.05, 0.45, 0.09, 0.09, 8.6, "#d9a441", { rz: Math.PI / 2, seg: 8 });
  plantPot(g, 5.4, 3.05, -8.15, 0.8);
  // bed (mid left): frame, headboard, star blanket, pillow, plush
  const bed = group(g, -5.6, 0, -4.4, 0.06);
  box(bed, 0, 1.15, 0, 6.4, 1.5, 10.4, "#7a5a9e");
  box(bed, 0, 3.4, -5.15, 6.6, 5.6, 0.55, woodMaterial({ base: "#8a6ab8", dark: "#5f4484", seed: 44, repeat: [2, 1.6] }));
  for (let i = 0; i < 4; i++) ball(bed, -2.4 + i * 1.6, 6.35, -5.15, 0.34, "#ffb637", { shadow: false });
  const blanketCanvas = tex(512, 512, (ctx) => {
    ctx.fillStyle = p.blanket ?? "#12808c"; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = "#ffe28a";
    for (let i = 0; i < 42; i++) { const x = hash01(i, 45) * 512, y = hash01(i, 46) * 512;
      ctx.beginPath(); ctx.arc(x, y, 7 + hash01(i, 47) * 8, 0, 7); ctx.fill(); }
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(hash01(i, 48) * 512, hash01(i, 49) * 512, 17, 0, 7); ctx.fill();
      ctx.fillStyle = p.blanket ?? "#12808c"; ctx.beginPath(); ctx.arc(hash01(i, 48) * 512 + 12, hash01(i, 49) * 512 - 6, 14, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)"; }
  });
  box(bed, 0, 2.05, 0.9, 6.15, 0.75, 8.3, matTex(blanketCanvas, [1.6, 2.2]), {});
  box(bed, 0, 2.3, -3.1, 6.15, 0.5, 1.7, "#fff6ee");
  box(bed, 0, 2.75, -4.15, 4.7, 0.85, 1.9, "#ffffff", { rx: -0.22 });
  box(bed, 0, 2.95, -4.0, 4.1, 0.5, 1.45, "#ffd6ec", { rx: -0.22 });
  const plush = group(bed, 1.9, 2.85, -2.6, -0.5); // teddy sitting on the bed
  ball(plush, 0, 0.55, 0, 0.62, "#b0824f", { sy: 1.1 });
  ball(plush, 0, 1.5, 0, 0.52, "#c49a68");
  for (const s of [-1, 1]) { ball(plush, s * 0.42, 1.98, 0, 0.22, "#b0824f"); ball(plush, s * 0.66, 0.75, 0.15, 0.3, "#b0824f");
    ball(plush, s * 0.18, 1.58, 0.46, 0.09, "#26303a", { shadow: false }); }
  ball(plush, 0, 1.32, 0.48, 0.17, "#8a6238", { shadow: false });
  // bedside table: lamp (warm pool), alarm clock showing the time, book, glass of water
  const bs = table(g, -10.3, -7.6, 2.7, 2.4, 0, "#8a6ab8", 2.5);
  cyl(bs, -0.55, 3.05, -0.3, 0.5, 0.62, 0.85, "#5f4484", { seg: 12 });
  cone(bs, -0.55, 4.05, -0.3, 0.95, 1.15, glowM("#ffd9a0", r.time === "day" ? 0.55 : 1.35), { seg: 16 });
  const lampLight = new THREE.PointLight("#ffc98a", r.time === "day" ? 3 : 15, 22, 1.8);
  lampLight.position.set(-10.85, 4.1, -7.9);
  g.add(lampLight);
  halo(g, -10.85, 4.05, -7.9, 4.2, "#ffca7a", r.time === "day" ? 0.08 : 0.4);
  clockFace(bs, 0.72, 3.35, 0.45, 0.62, p.timeText ?? "3:07", "#c62828");
  box(bs, 0.15, 2.72, 0.72, 1.15, 0.2, 0.85, "#1f7a8c", { ry: 0.4 });
  cyl(bs, -0.1, 2.95, -0.75, 0.26, 0.22, 0.66, glassM("#bfe3f7", 0.45), { seg: 12 });
  // desk + chair + laptop/books (right), poster, wardrobe, toy box, door with light underneath
  const desk = table(g, 8.6, -3.4, 6.2, 2.7, -0.06, "#e8d8f2", 2.7);
  box(desk, -0.9, 2.9, -0.55, 2.3, 0.16, 1.55, "#26303a");
  box(desk, -0.9, 3.85, -1.28, 2.3, 1.75, 0.14, "#26303a", { rx: -0.16 });
  panel(desk, -0.9, 3.85, -1.19, 2.05, 1.5, glowM(r.time === "day" ? "#bfe3f7" : "#8be9d8", 1.05), { rx: -0.16 });
  booksRow(desk, 1.9, 2.82, -0.5, 5);
  cyl(desk, 0.9, 3.12, 0.55, 0.32, 0.28, 0.6, "#e86aa8", { seg: 12 });
  chair(g, 8.2, -0.7, Math.PI + 0.25, r.accent, 1.6);
  poster(g, 0.6, 7.6, -8.66, 3.4, 4.5, p.posterText ?? "DREAM BIG", ["REACH THE STARS"], { motif: "star", accent: r.accent, tilt: 0.015 });
  poster(g, -3.6, 7.9, -8.66, 2.5, 3.3, "MY TOWN", ["EST. TODAY"], { motif: "sun", accent: "#e86aa8", tilt: -0.03 });
  const ward = group(g, 12.1, 0, -7.6, -0.1);
  box(ward, 0, 4.6, 0, 5.4, 9.2, 2.2, woodMaterial({ base: "#9a7ac8", dark: "#6d4bc4", seed: 50, vertical: true, repeat: [2, 1.6] }));
  box(ward, 0, 4.6, 1.13, 0.14, 8.6, 0.08, "#5f4484");
  for (const s of [-1, 1]) ball(ward, s * 0.42, 4.6, 1.22, 0.17, "#ffb637", { shadow: false });
  const toy = group(g, 11.3, 0, 1.8, -0.4);
  box(toy, 0, 1.05, 0, 4.4, 2.1, 2.6, "#2ec4b6");
  box(toy, 0, 2.2, -0.7, 4.4, 0.28, 1.5, "#12808c", { rx: -0.5 });
  ball(toy, -1.2, 2.45, 0.2, 0.62, "#ff5d73"); ball(toy, 0.4, 2.5, -0.1, 0.55, "#ffb637"); ball(toy, 1.5, 2.4, 0.3, 0.5, "#5b8cff");
  const door = group(g, -12.15, 0, 2.6, Math.PI / 2);
  doorUnit(door, 0, 0, "#8a6ab8", { w: 3, h: 6.4 });
  box(door, 0, 0.09, 0.32, 2.9, 0.16, 0.1, glowM("#ffd9a0", r.time === "day" ? 0.3 : 1.7), { shadow: false }); // light under the door
  // fairy lights over the bed + slippers/books foreground
  const fairy = stringLights(g, [-11.8, 9.6, -8.4], [-0.5, 9.9, -8.4], pal, 1.15);
  stringLights(g, [-0.5, 9.9, -8.4], [4.2, 9.7, -8.4], pal, 0.9);
  for (const s of [-1, 1]) {
    box(g, -3.4 + s * 0.85, 0.28, 1.9, 1.05, 0.5, 2.1, "#e86aa8", { ry: s * 0.16 });
    ball(g, -3.4 + s * 0.85, 0.42, 2.85, 0.42, "#ffd6ec", { sy: 0.65 });
  }
  booksRow(g, -8.6, 0.05, 3.4, 5, 0.5);
  ball(g, 6.8, 0.85, 3.6, 0.85, "#ff8c42");
  panel(g, 6.8, 0.86, 4.46, 1.15, 0.34, "#ffffff", { shadow: false });
  // ---- extra lived-in props (original): dresser + photos, wall shelves, laundry, bag, shoes,
  // floor cushion + open book, star pendant, wardrobe mirror, toy blocks. Edges only; centre stays clear.
  const dresser = group(g, 2.7, 0, -8.05);
  box(dresser, 0, 1.75, 0, 4.9, 3.5, 1.75, woodMaterial({ base: "#a888d8", dark: "#7a5aa8", seed: 53, repeat: [2, 1.4] }));
  for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) {
    box(dresser, -1.22 + col * 2.44, 0.78 + row * 1.08, 0.92, 2.2, 0.92, 0.1, shade("#a888d8", row % 2 ? 1.1 : 0.94));
    ball(dresser, -1.22 + col * 2.44, 0.78 + row * 1.08, 1.06, 0.14, "#ffb637", { shadow: false });
  }
  box(dresser, 0, 3.6, 0, 5.15, 0.22, 1.95, "#8a6ab8");
  // dresser-top life: photo frames, brush, bottles, jewellery box, small plant
  for (const [fx, fc] of [[-1.85, "#8be9d8"], [-0.95, "#ffd6ec"]] as const) {
    box(dresser, fx, 4.35, -0.45, 0.95, 1.25, 0.1, "#5f4484", { rx: -0.1 });
    panel(dresser, fx, 4.35, -0.38, 0.74, 1.04, fc, { rx: -0.1 });
    ball(dresser, fx, 4.62, -0.3, 0.2, "#ffb637", { shadow: false });
  }
  box(dresser, 0.35, 3.82, 0.35, 1.15, 0.16, 0.4, "#e86aa8", { ry: 0.5 });
  for (let i = 0; i < 5; i++) box(dresser, 0.02 + i * 0.17, 3.95, 0.52 - i * 0.08, 0.07, 0.22, 0.07, "#c45a7a", { shadow: false });
  cyl(dresser, 1.35, 4.05, -0.3, 0.2, 0.24, 0.68, "#8be9d8", { seg: 10 });
  cyl(dresser, 1.85, 3.95, 0.15, 0.17, 0.2, 0.5, "#ff8fa3", { seg: 10 });
  box(dresser, 2.05, 3.9, -0.55, 0.95, 0.42, 0.7, "#d64533");
  ball(dresser, 2.05, 4.18, -0.55, 0.13, "#ffd166", { shadow: false });
  plantPot(g, 0.15, 3.72, -8.55, 0.62);
  // framed photos + calendar on the back wall above the dresser
  poster(g, 0.6, 5.35, -8.66, 2.3, 2.9, "MAY", ["3  •  7"], { motif: "star", accent: "#12808c", tilt: 0.02 });
  for (const [fx, fy, fc] of [[2.6, 5.9, "#ffe9a8"], [4.15, 5.55, "#cdeffd"]] as const) {
    box(g, fx, fy, -8.62, 1.35, 1.65, 0.12, "#5f4484");
    panel(g, fx, fy, -8.54, 1.12, 1.42, fc);
    ball(g, fx - 0.22, fy + 0.32, -8.48, 0.22, "#ffb637", { shadow: false });
    box(g, fx, fy - 0.42, -8.48, 0.95, 0.34, 0.05, "#57ab5e");
  }
  // wall shelves on the left wall: books, trophy, plant, toy rocket
  const wallShelf = group(g, -12.05, 0, -3.4, Math.PI / 2);
  for (let sh = 0; sh < 2; sh++) {
    box(wallShelf, 0, 5.1 + sh * 2.1, 0.55, 5.4, 0.22, 1.25, "#8a6ab8");
    for (const s of [-1, 1]) box(wallShelf, s * 2.35, 4.72 + sh * 2.1, 0.35, 0.18, 0.6, 0.75, "#5f4484");
  }
  booksRow(wallShelf, -1.35, 5.22, 0.55, 7);
  cyl(wallShelf, 1.55, 5.85, 0.55, 0.42, 0.24, 0.85, "#d9a441", { seg: 14 }); // trophy cup
  cyl(wallShelf, 1.55, 5.35, 0.55, 0.14, 0.3, 0.3, "#b8862e", { seg: 10 });
  for (const s of [-1, 1]) {
    const ear = place(wallShelf, new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 16, Math.PI), M("#d9a441", 0.45)),
      1.55 + s * 0.42, 5.95, 0.55, { rz: s * Math.PI / 2 });
    ear.castShadow = true;
  }
  plantPot(wallShelf, 2.35, 5.22, 0.55, 0.66);
  const rocket = group(wallShelf, -1.9, 7.32, 0.55, 0.3);
  cyl(rocket, 0, 0.75, 0, 0.34, 0.42, 1.5, "#e8ecec", { seg: 14 });
  cone(rocket, 0, 1.85, 0, 0.36, 0.75, "#d64533", { seg: 14 });
  ball(rocket, 0, 1.05, 0.38, 0.19, "#3a86c8", { shadow: false });
  for (let i = 0; i < 3; i++) box(rocket, Math.cos(i * 2.1) * 0.48, 0.28, Math.sin(i * 2.1) * 0.48, 0.14, 0.62, 0.5, "#d64533", { ry: -i * 2.1 });
  booksRow(wallShelf, 0.9, 7.32, 0.55, 6);
  ball(wallShelf, 2.4, 7.85, 0.55, 0.5, "#5b8cff"); // mini globe
  ball(wallShelf, 2.25, 8.0, 0.92, 0.26, "#57ab5e", { shadow: false });
  // wardrobe mirror + a scarf over the toy box
  box(g, 11.05, 4.9, -6.42, 1.9, 5.4, 0.12, "#5f4484", { ry: -0.1 });
  panel(g, 11.05, 4.9, -6.34, 1.62, 5.1, M("#bfe3f7", 0.08, { metalness: 0.35 }), { ry: -0.1 });
  box(g, 10.15, 2.35, 2.5, 0.55, 1.5, 1.15, "#ffb637", { ry: -0.4, rz: 0.12 });
  // laundry basket with clothes, front-left; shoes by the door
  const laundry = group(g, -9.9, 0, 4.9, 0.4);
  cyl(laundry, 0, 1.0, 0, 1.35, 1.05, 2.0, "#7fc8bc", { seg: 18 });
  cyl(laundry, 0, 2.02, 0, 1.42, 1.42, 0.18, "#12808c", { seg: 18 });
  ball(laundry, -0.45, 2.25, 0.2, 0.62, "#ffd6ec", { sy: 0.7 });
  ball(laundry, 0.5, 2.3, -0.25, 0.58, "#8be9d8", { sy: 0.7 });
  box(laundry, 1.25, 1.55, 0.45, 0.5, 1.6, 0.95, "#ffb637", { rz: 0.22 });
  for (const s of [-1, 1]) {
    box(g, -11.15, 0.32, 5.6 + s * 0.62, 1.15, 0.55, 0.95, "#26303a", { ry: 0.5 + s * 0.14 });
    box(g, -10.75, 0.62, 5.6 + s * 0.62, 0.75, 0.34, 0.8, "#d64533", { ry: 0.5 + s * 0.14 });
  }
  // school bag by the desk, floor cushion + open book + mug on the rug, toy blocks front-right
  const sBag = group(g, 11.15, 0, -1.75, -0.55);
  box(sBag, 0, 0.95, 0, 1.65, 1.9, 0.95, "#12808c");
  box(sBag, 0, 1.25, 0.53, 1.15, 1.0, 0.14, "#ffb637");
  box(sBag, 0, 2.08, 0, 0.9, 0.36, 0.34, "#0b5a63");
  for (const s of [-1, 1]) box(sBag, s * 0.48, 1.15, -0.55, 0.24, 1.5, 0.14, "#0b5a63");
  cyl(sBag, 0.95, 0.75, 0.2, 0.22, 0.25, 1.0, "#ff8fa3", { seg: 10 });
  ball(g, 5.4, 0.55, 4.8, 1.5, r.accent, { sy: 0.42 });
  ball(g, 5.4, 0.92, 4.8, 1.05, shade(r.accent, 1.18), { sy: 0.4 });
  const openBook = group(g, 1.9, 0.14, 3.1, 0.45);
  box(openBook, -0.62, 0.1, 0, 1.25, 0.12, 1.7, "#fff6dd", { rz: 0.13 });
  box(openBook, 0.62, 0.1, 0, 1.25, 0.12, 1.7, "#fffdf4", { rz: -0.13 });
  box(openBook, 0, 0.02, 0, 2.6, 0.08, 1.85, "#5b4bc4");
  for (let i = 0; i < 3; i++) {
    box(openBook, -0.62, 0.22, -0.45 + i * 0.45, 0.85, 0.04, 0.13, "#9aa3ab", { rz: 0.13, shadow: false });
    box(openBook, 0.62, 0.22, -0.45 + i * 0.45, 0.85, 0.04, 0.13, "#9aa3ab", { rz: -0.13, shadow: false });
  }
  cyl(g, 3.35, 0.36, 2.35, 0.34, 0.29, 0.62, "#e86aa8", { seg: 12 });
  const blockCols = ["#d64533", "#ffb637", "#2ec4b6", "#5b8cff", "#e86aa8"];
  blockCols.forEach((c, i) => {
    box(g, 8.3 + (i % 3) * 0.95, 0.45 + Math.floor(i / 3) * 0.92, 4.5 - Math.floor(i / 3) * 0.3,
        0.88, 0.88, 0.88, c, { ry: i * 0.4 });
  });
  // star pendant over the rug (warm practical; pairs with the bedside lamp)
  cyl(g, -1.5, 10.85, -1.2, 0.05, 0.05, 1.5, "#26303a", { seg: 6 });
  ball(g, -1.5, 9.95, -1.2, 0.62, glowM("#ffd166", r.time === "day" ? 0.55 : 1.45), { shadow: false });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    cone(g, -1.5 + Math.cos(a) * 0.78, 9.95 + Math.sin(a) * 0.78, -1.2, 0.3, 0.72,
         glowM("#ffd166", r.time === "day" ? 0.5 : 1.3), { rz: a - Math.PI / 2, seg: 8, shadow: false });
  }
  halo(g, -1.5, 9.95, -1.2, 3.6, "#ffd166", r.time === "day" ? 0.06 : 0.32);
  return [sway(fairy, 0.012, 0.05, "x")];
};

// ---------------------------------------------------------------- shopStreet
/** Market / shop street. Defaults: time "dusk", signText "MAMA'S STORE" (centre shop),
 *  shopNames ["BAKERY","PHONES",signText,"BARBER","TAILOR"], stallText "FRESH TODAY", accent red.
 *  Pair with TOWN_DUSK / TOWN_DAY; string lights + lamps take over at night/rain. */
export const buildShopStreet = (scene: THREE.Scene, p: ShopStreetParams = {}, seed = 1): Vfx[] => {
  const r = resolve(p, seed, "dusk", "#c0392b"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  groundPlane(g, 110, 30, paving("#c9b18c", "#8a7452", 51), [18, 5], 0, -7, 0, 0.8);
  groundPlane(g, 110, 14, roadCanvas({ base: "#39434f", dark: "#2a3442", seed: 52 }), [14, 3], 0, 8, -0.02, 0.45);
  box(g, 0, 0.14, 1.4, 110, 0.3, 0.7, "#9aa3ab");
  for (let i = -7; i <= 7; i++) box(g, i * 4.6, 0.015, 7.6, 2.4, 0.03, 0.34, "#f5c542", { shadow: false });
  if (r.time === "rain" || r.rain) { puddle(g, -5, 3.4, 2.8, 1.1, pal); puddle(g, 7.5, 5.2, 3.4, 1.3, pal, "#ffb37a"); }
  // background: row of shops with upper floors, varied colours and signs
  const names = p.shopNames ?? ["BAKERY", "PHONES", p.signText ?? "MAMA'S STORE", "BARBER", "TAILOR"];
  const shopCols = ["#e8a87c", "#7fc8bc", "#f2d492", "#a8b8e8", "#e8a8c0"];
  const awnCols = ["#c0392b", "#12808c", "#e8a020", "#5b4bc4", "#2e9e5b"];
  const goods = tex(512, 384, (ctx) => {
    ctx.fillStyle = "#3a2c20"; ctx.fillRect(0, 0, 512, 384);
    const rr = rng(53), cols = ["#ff8c42", "#ffd166", "#8be9d8", "#ff8fa3", "#a8e063", "#ffffff"];
    for (let shelf = 0; shelf < 3; shelf++) {
      ctx.fillStyle = "#6a4a32"; ctx.fillRect(18, 108 + shelf * 112, 476, 14);
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = cols[Math.floor(rr() * cols.length)];
        const x = 34 + i * 52, h = 52 + rr() * 42;
        ctx.beginPath(); ctx.roundRect(x, 108 + shelf * 112 - h, 38, h, 7); ctx.fill();
      }
    }
  });
  names.forEach((name, i) => {
    const x = (i - (names.length - 1) / 2) * 12.6, centre = i === Math.floor(names.length / 2);
    const shop = group(g, x, 0, -13.5);
    const h = centre ? 13.5 : 11 + hash01(i, r.seed) * 2.4;
    box(shop, 0, h / 2, 0, 12.2, h, 7, plaster(p.wall && centre ? p.wall : shopCols[i % shopCols.length], [3, h / 4], 54 + i));
    for (const s of [-1, 1]) box(shop, 0, h + 1.15, s * 1.75, 13, 0.32, 4.6,
      roofMaterial({ base: p.roof ?? "#8a4a3a", repeat: [3.5, 1.2] }), { rx: s * 0.52 });
    sign(shop, 0, 8.6, 3.62, centre ? 10.6 : 9.2, 1.9, name,
         { sub: centre ? p.subText ?? "OPEN LATE" : undefined, bg: centre ? "#26303a" : shade(awnCols[i % awnCols.length], 0.72),
           accent: "#ffb637", glow: pal.lampGlow > 0.5 ? 1.14 : 1 });
    // shopfront: glowing goods window, door, striped awning
    box(shop, -2.3, 3.1, 3.56, 7.2, 5.6, 0.24, "#26303a");
    panel(shop, -2.3, 3.1, 3.7, 6.7, 5.1, new THREE.MeshBasicMaterial({ map: toTexture(goods), fog: false,
      color: new THREE.Color().setScalar(0.72 + pal.lampGlow * 0.55) }));
    box(shop, -2.3, 3.1, 3.76, 0.16, 5.1, 0.08, "#26303a", { shadow: false });
    doorUnit(shop, 3.9, 3.56, awnCols[i % awnCols.length], { w: 2.7, h: 5.9, glass: pal.win });
    const awn = box(shop, -0.4, 6.55, 5.15, 11.4, 0.2, 3.6,
      fabricMaterial({ base: awnCols[i % awnCols.length], accent: "#fff6ee", stripes: 12, repeat: [2.4, 1] }), { rx: 0.42 });
    awn.castShadow = true;
    for (let j = 0; j < 3; j++)
      windowUnit(shop, -4 + j * 4, h - 2.1, 3.56, 2.1, 2.7, pal,
                 { lit: hash01(i * 3 + j, r.seed + 4) < r.lit, frame: "#fff6ee", curtain: j % 2 ? "#e86aa8" : undefined });
    crateFruit(shop, -5.1, 0, 5.6, ["#ff8c42", "#e63946", "#ffd166"][i % 3], 0.2);
    crateFruit(shop, 5.3, 0, 5.4, ["#a8e063", "#ff8c42", "#c77dff"][i % 3], -0.25);
  });
  // water tank + antenna silhouettes, trees between shops
  const tank = group(g, -19, 0, -17);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(tank, sx * 1.7, 4.5, sz * 1.7, 0.14, 0.14, 9, "#5d6b7a", { seg: 7 });
  cyl(tank, 0, 10.8, 0, 2.7, 2.7, 3.8, "#26303a", { seg: 18 });
  cone(tank, 0, 13.6, 0, 3, 1.9, roofMaterial({ base: "#8a4a3a", repeat: [5, 1.5] }), { seg: 18 });
  cyl(g, 20, 15.5, -16, 0.07, 0.07, 7, "#26303a", { seg: 6 });
  for (let i = 0; i < 3; i++) box(g, 20, 17.4 + i * 0.85, -16, 3.4 - i * 0.8, 0.1, 0.1, "#26303a", { shadow: false });
  tree(g, -13.2, -8.6, 1.05, r.seed + 8); tree(g, 13.4, -8.4, 0.95, r.seed + 9);
  // mid: two market stalls angled toward the street, goods + price cards + hanging scale
  const stall = (x: number, z: number, ry: number, canopy: string, label: string) => {
    const q = group(g, x, 0, z, ry);
    for (const sx of [-3.1, 3.1]) for (const sz of [-1.7, 1.7])
      cyl(q, sx, 2.9, sz, 0.13, 0.16, 5.8, "#6a4a32", { seg: 9 });
    box(q, 0, 6.15, 0, 7.8, 0.24, 4.9, fabricMaterial({ base: canopy, accent: "#fff6ee", stripes: 10, repeat: [2, 1] }), { rx: 0.16 });
    box(q, 0, 5.55, 2.32, 7.8, 0.75, 0.14, fabricMaterial({ base: canopy, accent: "#fff6ee", stripes: 10, repeat: [2, 0.4] }));
    sign(q, 0, 6.68, 1.55, 5.6, 1.15, label, { bg: "#26303a", accent: "#ffb637", glow: pal.lampGlow > 0.5 ? 1.12 : 1 });
    table(q, 0, 0.4, 6.8, 3.4, 0, "#a87c48", 2.35);
    crateFruit(q, -2.2, 2.48, 0.2, "#ff8c42", 0.1, 0.92);
    crateFruit(q, 0.15, 2.48, 0.75, "#e63946", -0.08, 0.92);
    crateFruit(q, 2.45, 2.48, 0.1, "#a8e063", 0.14, 0.92);
    for (let i = 0; i < 3; i++) { // sacks of grain/rice
      ball(q, -2.6 + i * 2.5, 0.85, 2.5, 1.02, fabricMaterial({ base: ["#e8d8b8", "#d9c39a", "#c9a86a"][i], repeat: [2, 2] }), { sy: 0.82 }); // grain sacks
      cyl(q, -2.6 + i * 2.5, 1.72, 2.5, 0.62, 0.78, 0.4, shade("#e8d8b8", 0.85), { seg: 12 });
    }
    for (let i = 0; i < 3; i++)
      sign(q, -2.2 + i * 2.3, 3.15, 2.18, 1.25, 0.72, ["₦500", "₦300", "₦800"][i],
           { bg: "#fff6dd", fg: "#26303a", accent: "#c0392b", frame: "#8a6238" });
    cyl(q, 3.35, 4.6, 1.9, 0.05, 0.05, 1.7, "#26303a", { seg: 6 }); // hanging scale
    cyl(q, 3.35, 3.68, 1.9, 0.62, 0.4, 0.34, "#d9a441", { seg: 14 });
    ball(q, 3.35, 3.95, 1.9, 0.34, "#ff8c42", { shadow: false });
    if (pal.lamp > 0) {
      ball(q, 0, 5.35, 0.6, 0.34, glowM("#ffd9a0", 1.8), { shadow: false });
      const pl = new THREE.PointLight("#ffc98a", 11, 17, 1.8);
      pl.position.set(0, 5.2, 0.8);
      q.add(pl);
    }
    return q;
  };
  stall(-8.6, -3.2, 0.32, r.accent, p.stallText ?? "FRESH TODAY");
  stall(8.8, -3.6, -0.3, "#12808c", "BEST PRICE");
  // string lights across the street + lamps + poster pole + foreground crates/basket
  const wires: Vfx[] = [];
  wires.push(sway(stringLights(g, [-13, 10.6, -7.5], [0, 11.4, -6], pal, 1.25), 0.014, 0.06, "x"));
  wires.push(sway(stringLights(g, [0, 11.4, -6], [13, 10.6, -7.5], pal, 1.25), 0.014, 0.06, "x", 1.7));
  lampPost(g, -12.8, 0.2, pal, { arm: 1.8 });
  lampPost(g, 13, 0.2, pal, { arm: -1.8, light: false });
  const pole = group(g, -6.2, 0, 1.8);
  cyl(pole, 0, 3.4, 0, 0.14, 0.18, 6.8, "#6a4a32", { seg: 9 });
  poster(pole, 0, 4.9, 0.24, 1.9, 2.6, "LOST!", ["SMALL DOG", "REWARD"], { motif: "star", accent: "#c0392b", tilt: 0.05 });
  poster(pole, 0.15, 2.5, 0.24, 1.7, 2.3, "SALE", ["TODAY ONLY"], { motif: "sun", accent: "#12808c", tilt: -0.06 });
  crateFruit(g, -10.8, 0, 3.4, "#ffd166", 0.4, 1.15);
  crateFruit(g, 11.2, 0, 3.1, "#e63946", -0.35, 1.15);
  cyl(g, 6.4, 0.75, 3.8, 0.95, 0.7, 1.5, fabricMaterial({ base: "#c9a86a", accent: "#a87c48", stripes: 10, repeat: [3, 1] }), { seg: 14 });
  ball(g, 6.4, 1.62, 3.8, 0.72, "#ff8c42", { sy: 0.6 });
  bin(g, -13.6, 2.6, "#12808c");
  bench(g, 0, -6.9, 0, "#8a5a34", "#26303a");
  const rain = makeRain(scene, r);
  if (rain) wires.push(rain);
  return wires;
};

// ---------------------------------------------------------------- hospitalCorridor
/** Hospital corridor looking down its length (-Z): doors and signs recede to lit double doors.
 *  Defaults: time "day", signText "EMERGENCY", wardText "WARD 3", accent teal.
 *  Pair with INTERIOR_WARM; time "night" dims fluorescents and lets the red cross pop. */
export const buildHospitalCorridor = (scene: THREE.Scene, p: HospitalParams = {}, seed = 1): Vfx[] => {
  const r = resolve(p, seed, "day", "#0e7c86"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  const wall = p.wall ?? "#eef4ee", night = r.time === "night";
  groundPlane(g, 19, 46, tiles("#e8f0ea", "#b9d4cc", 6, "#7fa39a"), [3, 8], 0, -9, 0, 0.28);
  box(g, 0, 0.025, -9, 0.55, 0.05, 42, "#d64533", { shadow: false }); // red guide line to emergency
  box(g, 1.05, 0.025, -9, 0.3, 0.05, 42, "#f5c542", { shadow: false });
  for (const s of [-1, 1]) {
    box(g, s * 9.2, 5.6, -9, 0.6, 11.2, 46, plaster(wall, [9, 3], 55));
    box(g, s * 8.85, 1.75, -9, 0.18, 3.5, 46, plaster(r.accent, [9, 1], 56));
    cyl(g, s * 8.55, 3.85, -9, 0.14, 0.14, 44, "#d9a441", { rx: Math.PI / 2, seg: 10 }); // handrail
    box(g, s * 8.88, 10.55, -9, 0.16, 0.9, 46, shade(r.accent, 0.8));
  }
  box(g, 0, 5.6, -24.5, 19, 11.2, 0.6, plaster(shade(wall, 0.96), [4, 3], 57));
  box(g, 0, 11.35, -9, 19, 0.4, 46, plaster(night ? "#cfd8d2" : "#f6faf6", [4, 9], 58));
  for (let i = 0; i < 5; i++) { // ceiling light strips receding
    const z = 2.5 - i * 6.2;
    box(g, 0, 11.08, z, 5.6, 0.22, 1.5, "#c8d2cc");
    box(g, 0, 10.94, z, 5.1, 0.14, 1.1, glowM("#eaf6ff", night ? 0.85 : 1.45), { shadow: false });
    if (i < 3) { const pl = new THREE.PointLight(night ? "#bcd8e8" : "#fff2dc", night ? 8 : 14, 26, 1.7);
      pl.position.set(0, 10.4, z); g.add(pl); }
  }
  // end wall: double doors with round windows, big sign, glowing red cross, clock
  sign(g, 0, 9.35, -24.1, 10.5, 2.15, p.signText ?? "EMERGENCY",
       { sub: p.subText ?? "KEEP CLEAR", bg: "#8c1f28", fg: "#ffffff", accent: "#ffffff", glow: night ? 1.3 : 1.1 });
  for (const s of [-1, 1]) {
    const d = group(g, s * 2.05, 0, -24.15);
    box(d, 0, 3.4, 0, 3.9, 6.8, 0.3, woodMaterial({ base: r.accent, seed: 59, vertical: true, repeat: [1.2, 1] }));
    const port = cyl(d, 0, 4.9, 0.2, 0.85, 0.85, 0.14, glowM(pal.win, night ? 1.5 : 1.05), { rx: Math.PI / 2, seg: 22 });
    port.castShadow = false;
    cyl(d, 0, 4.9, 0.16, 0.98, 0.98, 0.1, "#e8e2d4", { rx: Math.PI / 2, seg: 22 });
    box(d, -s * 1.55, 3.1, 0.3, 0.18, 2.1, 0.18, "#c8ccd2");
    box(d, 0, 0.75, 0.2, 3.5, 1.3, 0.1, "#9aa3ab");
  }
  const cross = group(g, -6.9, 8.6, -24.1);
  box(cross, 0, 0, -0.08, 2.5, 2.5, 0.22, "#ffffff");
  box(cross, 0, 0, 0.08, 0.72, 2, 0.14, glowM("#e63946", night ? 1.9 : 1.25), { shadow: false });
  box(cross, 0, 0, 0.08, 2, 0.72, 0.14, glowM("#e63946", night ? 1.9 : 1.25), { shadow: false });
  halo(g, -6.9, 8.6, -23.7, 5.2, "#ff6b7a", night ? 0.4 : 0.14);
  clockFace(g, 6.9, 8.7, -24.12, 1.15, "3:07", "#26303a");
  poster(g, 6.9, 5.4, -24.14, 2.6, 3.5, "WASH", ["YOUR HANDS"], { motif: "cross", accent: r.accent });
  poster(g, -6.9, 5.2, -24.14, 2.6, 3.5, "QUIET", ["PLEASE"], { motif: "none", accent: "#5b4bc4", tilt: 0.02 });
  // side doors, windows, hanging ward sign, notice board — depth cues down both walls
  const doorLabels = ["WARD 1", "WARD 2", p.wardText ?? "WARD 3", "X-RAY", "PHARMACY", "NURSES"];
  doorLabels.forEach((label, i) => {
    const s = i % 2 ? 1 : -1, z = -1.5 - Math.floor(i / 2) * 7.4 - (s > 0 ? 3.4 : 0);
    const d = group(g, s * 8.82, 0, z, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    doorUnit(d, 0, 0, i === 2 ? "#c0392b" : shade(r.accent, 0.92), { w: 2.9, h: 6.1, glass: pal.win, sign: label });
    if (i === 2) box(d, 1.62, 0.1, 0.34, 0.14, 0.18, 0.1, glowM("#ffd9a0", night ? 1.8 : 0.7), { shadow: false }); // light under Ward 3
  });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const wq = group(g, s * 8.84, 7.6, -5.4 - i * 7.6, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    windowUnit(wq, 0, 0, 0, 3.1, 3.9, pal, { lit: night, frame: "#ffffff", curtain: "#b9d4cc" });
  }
  const hang = group(g, 0, 0, -9.5);
  for (const s of [-1, 1]) cyl(hang, s * 2.2, 10.2, 0, 0.05, 0.05, 1.9, "#26303a", { seg: 6 });
  sign(hang, 0, 8.55, 0, 6.4, 1.5, `${p.wardText ?? "WARD 3"}  →`, { bg: "#0b2e35", accent: "#8be9d8", glow: night ? 1.2 : 1.02 });
  noticeBoard(g, -8.8, 5.6, 2.8, 4.4, 3.6, "STAFF", Math.PI / 2);
  // mid props: waiting chairs, wheelchair, IV stand, trolley bed, extinguisher, plant
  for (let i = 0; i < 4; i++) chair(g, -7.3, -3.4 - i * 2.15, Math.PI / 2, i % 2 ? "#2e7fb8" : r.accent, 1.5);
  const wc = group(g, 6.9, 0, -6.2, -0.7);
  box(wc, 0, 1.85, 0, 2.1, 0.24, 2, "#26303a");
  box(wc, 0, 3.15, -1.02, 2.1, 2.5, 0.22, "#26303a", { rx: -0.1 });
  for (const s of [-1, 1]) {
    const wheel = place(wc, new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.11, 8, 26), M("#39434f", 0.5)), s * 1.22, 1.18, -0.55);
    wheel.rotation.y = Math.PI / 2;
    cyl(wc, s * 1.22, 1.18, -0.55, 0.16, 0.16, 0.2, "#c8ccd2", { rz: Math.PI / 2, seg: 10 });
    ball(wc, s * 0.85, 0.34, 1.15, 0.34, "#26303a");
    box(wc, s * 1.08, 2.75, 0.1, 0.18, 0.16, 1.9, "#39434f");
    box(wc, s * 0.7, 0.55, 1.55, 0.95, 0.14, 0.7, "#9aa3ab");
  }
  const iv = group(g, 5.6, 0, -11.5);
  cyl(iv, 0, 3.4, 0, 0.07, 0.07, 6.8, "#c8ccd2", { seg: 8 });
  for (let i = 0; i < 4; i++) cyl(iv, Math.cos(i * 1.57) * 0.62, 0.22, Math.sin(i * 1.57) * 0.62, 0.2, 0.2, 0.24, "#26303a", { seg: 10 });
  box(iv, 0, 6.85, 0, 1.7, 0.12, 0.12, "#c8ccd2");
  box(iv, 0.72, 5.85, 0, 0.62, 1.35, 0.3, glassM("#cdeffd", 0.55));
  box(iv, 0.72, 5.55, 0.02, 0.52, 0.75, 0.32, "#8be9d8");
  const trolley = group(g, -6.4, 0, -14.5, 0.12);
  box(trolley, 0, 2.35, 0, 3.1, 0.5, 7.6, "#eef4ee");
  box(trolley, 0, 2.72, 0.7, 2.9, 0.34, 5.6, fabricMaterial({ base: "#7fc8bc", accent: "#eef4ee", stripes: 8, repeat: [1.6, 2.4] }));
  box(trolley, 0, 2.85, -2.9, 2.2, 0.55, 1.5, "#ffffff");
  box(trolley, 0, 1.5, 0, 2.5, 0.3, 6.4, "#9aa3ab");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ball(trolley, sx * 1.25, 0.42, sz * 3.1, 0.42, "#26303a");
  const ext = group(g, 8.15, 0, 1.6);
  cyl(ext, 0, 1.05, 0, 0.42, 0.46, 2.1, "#d64533", { seg: 14 });
  cyl(ext, 0, 2.32, 0, 0.13, 0.13, 0.5, "#26303a", { seg: 8 });
  box(ext, 0, 1.25, 0.44, 0.58, 0.8, 0.06, "#ffffff", { shadow: false });
  plantPot(g, -7.9, 0, 3.6, 1.3);
  plantPot(g, 7.9, 0, -20.5, 1.15);
  // foreground: chair backs at frame edges, dropped chart, floor light streaks
  chair(g, -7.6, 4.6, Math.PI / 2 + 0.25, "#2e7fb8", 1.5);
  chair(g, 7.7, 4.9, -Math.PI / 2 - 0.2, r.accent, 1.5);
  panel(g, 2.4, 0.06, 2.2, 1.25, 1.7, "#ffffff", { rx: -Math.PI / 2, rz: 0.5 });
  box(g, 2.4, 0.09, 2.2, 0.9, 0.05, 0.28, "#d64533", { ry: -0.5, shadow: false });
  for (const sx of [-2.6, 2.6])
    flatDisc(g, sx, -6, 1.15, 7.5, new THREE.MeshBasicMaterial({ color: night ? "#bcd8e8" : "#fff2dc",
      transparent: true, opacity: night ? 0.07 : 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0.045);
  return [];
};

// ---------------------------------------------------------------- playground
/** Playground. Defaults: time "day", signText "TOWN PLAYGROUND", rulesText "NO RUNNING AFTER DARK",
 *  accent red. Pair with TOWN_DAY; at night the lamp comes on and one swing moves by itself. */
export const buildPlayground = (scene: THREE.Scene, p: PlaygroundParams = {}, seed = 1): Vfx[] => {
  const r = resolve(p, seed, "day", "#e63946"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  groundPlane(g, 110, 62, speckle("#43a355", ["#57ab5e", "#2c7a3e", "#86cc72"], 7200, 60, 3.2), [18, 10], 0, -13);
  groundPlane(g, 30, 17, speckle("#e8cf9a", ["#d9b87a", "#f5e3b8"], 4200, 61, 2.6), [7, 4], -1, -6.5, 0.02, 0.98); // sand/soft-fall
  groundPlane(g, 6.5, 30, paving("#d8c9a8", "#a8946e", 62), [1.8, 9], 7.8, -5, 0.025);
  // background: picket fence, houses, trees, sign arch over the path
  pickets(g, -13.5, -15.5, 21, "#f2ead8");
  pickets(g, 14.5, -15.5, 19, "#f2ead8");
  bgHouses(g, -27, pal, r.lit, r.seed + 70, 84, 8);
  tree(g, -16, -11, 1.45, r.seed + 11); tree(g, 17, -10, 1.25, r.seed + 12); tree(g, -21, -19, 1.7, r.seed + 13);
  hedge(g, -13, -14.2, 12, 1.5); hedge(g, 14, -14.2, 11, 1.5);
  for (const s of [-1, 1]) {
    cyl(g, 7.8 + s * 3.4, 3.6, -14.8, 0.2, 0.26, 7.2, r.accent, { seg: 10 });
    ball(g, 7.8 + s * 3.4, 7.45, -14.8, 0.42, "#ffb637");
  }
  sign(g, 7.8, 8.35, -14.8, 9.6, 1.85, p.signText ?? "TOWN PLAYGROUND",
       { sub: p.subText ?? "ALL ARE WELCOME", bg: "#14532d", accent: "#ffb637", glow: pal.lampGlow > 0.5 ? 1.12 : 1 });
  // mid left: swing frame, two swings (second one animated)
  const swings: THREE.Group[] = [];
  const sf = group(g, -7.6, 0, -7.2, 0.14);
  for (const s of [-1, 1]) for (const sz of [-1, 1])
    cyl(sf, s * 5.1, 3.1, sz * 1.05, 0.15, 0.18, 6.6, "#12808c", { rx: sz * 0.32, seg: 10 });
  cyl(sf, 0, 6.35, 0, 0.17, 0.17, 11.4, "#0e6b76", { rz: Math.PI / 2, seg: 12 });
  [-2.7, 2.7].forEach((sx, i) => {
    const pivot = group(sf, sx, 6.3, 0);
    for (const s of [-1, 1]) cyl(pivot, s * 0.95, -2.15, 0, 0.045, 0.045, 4.3, "#5d6b7a", { seg: 6, shadow: false });
    box(pivot, 0, -4.42, 0, 2.35, 0.2, 1.05, i ? "#ffb637" : r.accent);
    swings.push(pivot);
  });
  // mid right: slide tower with roof, ladder, chute
  const slide = group(g, 6.2, 0, -8.6, -0.3);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cyl(slide, sx * 1.65, 2.6, sz * 1.65, 0.17, 0.2, 5.2, "#5b4bc4", { seg: 10 });
  box(slide, 0, 5.35, 0, 4.1, 0.34, 4.1, "#ffb637");
  for (const s of [-1, 1]) box(slide, s * 1.95, 6.35, 0, 0.18, 1.7, 4.1, "#12808c");
  box(slide, 0, 6.35, -1.95, 4.1, 1.7, 0.18, "#12808c");
  for (const s of [-1, 1]) cyl(slide, s * 1.7, 8.2, -1.7, 0.13, 0.13, 2.6, "#5b4bc4", { seg: 8 });
  cone(slide, 0, 10.1, -0.4, 3.9, 2.7, r.accent, { seg: 4, ry: Math.PI / 4 });
  const chute = group(slide, 0, 0, 1.9);
  box(chute, 0, 2.55, 3.4, 2.15, 0.22, 8.6, "#ffd166", { rx: 0.62 });
  for (const s of [-1, 1]) box(chute, s * 1.08, 2.85, 3.4, 0.2, 0.75, 8.6, "#e8a020", { rx: 0.62 });
  box(chute, 0, 0.42, 7.6, 2.15, 0.2, 1.7, "#ffd166");
  for (let i = 0; i < 5; i++) box(slide, -2.85, 0.95 + i * 1.05, 0, 0.24, 0.2, 2.5, "#c8ccd2", { rz: 0.28 });
  cyl(slide, -3.35, 2.8, -1.25, 0.11, 0.11, 5.9, "#5b4bc4", { rz: 0.28, seg: 8 });
  cyl(slide, -3.35, 2.8, 1.25, 0.11, 0.11, 5.9, "#5b4bc4", { rz: 0.28, seg: 8 });
  // roundabout + seesaw + spring rider (centre/right, low so actors stay readable)
  const round = group(g, -0.6, 0, -3.4);
  cyl(round, 0, 0.55, 0, 0.32, 0.42, 1.1, "#39434f", { seg: 12 });
  const discG = group(round, 0, 1.12, 0);
  cyl(discG, 0, 0, 0, 3.15, 3.15, 0.3, "#12808c", { seg: 26 });
  cyl(discG, 0, 0.2, 0, 2.5, 2.5, 0.14, "#ffb637", { seg: 26 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, hx = Math.cos(a) * 2.25, hz = Math.sin(a) * 2.25;
    cyl(discG, hx, 0.85, hz, 0.08, 0.08, 1.45, "#c8ccd2", { seg: 8 });
    cyl(discG, hx, 1.6, hz, 0.07, 0.07, 1.25, "#c8ccd2", { rz: Math.PI / 2, ry: -a, seg: 8 });
  }
  const seesaw = group(g, 8.9, 0, -2.6, 0.5);
  cone(seesaw, 0, 0.95, 0, 1.05, 1.9, "#12808c", { seg: 4, ry: Math.PI / 4 });
  const plank = group(seesaw, 0, 1.95, 0);
  box(plank, 0, 0, 0, 8.6, 0.26, 1.15, "#ff8c42");
  for (const s of [-1, 1]) {
    box(plank, s * 3.55, 0.3, 0, 1.35, 0.22, 1.2, r.accent);
    cyl(plank, s * 2.75, 0.55, 0, 0.07, 0.07, 1.15, "#39434f", { rx: Math.PI / 2, seg: 8 });
  }
  plank.rotation.z = 0.14;
  const rider = group(g, -11.6, 0, -2.2, 0.7);
  cyl(rider, 0, 0.75, 0, 0.42, 0.55, 1.5, "#39434f", { seg: 10 });
  ball(rider, 0, 2.15, 0, 0.95, "#e86aa8", { sy: 0.82 });
  ball(rider, 0.95, 2.85, 0, 0.55, "#f2a8c8");
  for (const s of [-1, 1]) cone(rider, 0.8, 3.5, s * 0.3, 0.2, 0.55, "#e86aa8", { seg: 8 });
  box(rider, -0.15, 2.95, 0, 1.15, 0.3, 0.95, "#5b4bc4");
  // rules board (the clue), bench, lamp, kite stuck in the tree
  const rules = group(g, -12.6, 0, 1.4, 0.42);
  for (const s of [-1, 1]) cyl(rules, s * 1.55, 2.1, -0.15, 0.13, 0.16, 4.2, "#6a4a32", { seg: 9 });
  sign(rules, 0, 4.35, 0, 4.9, 2.5, "RULES", { sub: p.rulesText ?? "NO RUNNING AFTER DARK", bg: "#26303a", accent: "#ffb637" });
  bench(g, 12.4, 0.8, -0.45, "#8a5a34", "#14532d");
  bin(g, 10.6, 2.4, "#14532d");
  lampPost(g, -4.2, 1.2, pal, { arm: 1.7 });
  const kite = group(g, -15.2, 8.6, -10.6, 0.5);
  const kd = panel(kite, 0, 0, 0, 1.9, 2.5, "#ff5d73");
  kd.geometry = new THREE.BufferGeometry();
  kd.geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.25, 0, 0.95, 0, 0, 0, -1.25, 0, -0.95, 0, 0], 3));
  kd.geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0.5, 1, 1, 0.5, 0.5, 0, 0, 0.5], 2));
  kd.geometry.setIndex([0, 1, 2, 0, 2, 3]);
  kd.geometry.computeVertexNormals();
  for (let i = 0; i < 4; i++) box(kite, Math.sin(i * 1.4) * 0.35, -1.6 - i * 0.62, 0, 0.5, 0.3, 0.06,
    ["#ffb637", "#2ec4b6", "#5b8cff", "#ffffff"][i], { rz: Math.sin(i * 1.4) * 0.7, shadow: false });
  // foreground: ball, sand toys, flowers, low picket corners
  ball(g, 4.9, 0.82, 4.3, 0.82, "#ffffff");
  for (let i = 0; i < 5; i++) ball(g, 4.9 + Math.cos(i * 1.26) * 0.62, 0.82 + Math.sin(i * 2.1) * 0.42, 4.3 + Math.sin(i * 1.26) * 0.62, 0.3, "#26303a", { shadow: false });
  cyl(g, -6.8, 0.55, 3.9, 0.72, 0.52, 1.1, "#ff5d73", { seg: 14 });
  box(g, -5.6, 0.32, 4.5, 0.34, 0.16, 1.5, "#2ec4b6", { ry: 0.6, rz: 0.2 });
  flowers(g, -10.5, 3.2, 6, r.seed + 14, 30); flowers(g, 12.8, 3.6, 5, r.seed + 15, 24);
  pickets(g, -14.5, 5.2, 9, "#f2ead8", 0.35, 1.7);
  pickets(g, 15, 5.4, 8, "#f2ead8", -0.3, 1.7);
  const nightSwing = r.time === "night" || r.time === "rain";
  const fx: Vfx[] = [
    { object: swings[1], update: (f) => { swings[1].rotation.x = Math.sin(f * 0.055) * (nightSwing ? 0.34 : 0.07); } },
    { object: discG, update: (f) => { discG.rotation.y = Math.sin(f * 0.012) * 0.5; } },
    sway(plank, 0.035, 0.03, "z"),
  ];
  const rain = makeRain(scene, r);
  if (rain) fx.push(rain);
  return fx;
};

// ---------------------------------------------------------------- churchHall
/** Church hall interior: pews + red aisle to a stage with stained glass. Defaults: time "dusk",
 *  signText "HARVEST THANKSGIVING", subText "ALL ARE WELCOME", accent purple/gold.
 *  Pair with INTERIOR_WARM. Ceiling fans turn. */
export const buildChurchHall = (scene: THREE.Scene, p: ChurchHallParams = {}, seed = 1): Vfx[] => {
  const r = resolve(p, seed, "dusk", "#6d28a8"), pal = r.pal, g = new THREE.Group();
  scene.add(g);
  const wall = p.wall ?? "#f4e8d4";
  groundPlane(g, 46, 44, woodCanvas({ base: "#a87c48", dark: "#6e4f2a", seed: 63 }), [7, 7], 0, -4, 0, 0.65);
  box(g, 0, 0.06, -3.5, 3.6, 0.12, 27, fabricMaterial({ base: "#a51f2d", accent: "#8c1a26", stripes: 6, repeat: [1, 9] })); // aisle carpet
  box(g, 0, 0.13, -3.5, 0.28, 0.05, 27, "#d9a441", { shadow: false });
  box(g, 0, 7, -16, 34, 14, 0.6, plaster(wall, [8, 3.4], 64));
  for (const s of [-1, 1]) {
    box(g, s * 15.5, 7, -4, 0.6, 14, 32, plaster(shade(wall, 0.95), [8, 3.4], 65));
    box(g, s * 15.14, 2.1, -4, 0.2, 4.2, 32, plaster(shade(r.accent, 0.85), [8, 1], 66));
  }
  box(g, 0, 14.15, -4, 34, 0.4, 34, plaster("#fbf3e2", [7, 7], 67));
  for (const bz of [-13, -7, -1, 5]) box(g, 0, 13.55, bz, 31, 0.75, 0.85, "#6e4f2a");
  // stained-glass windows: back wall trio + side walls
  const stained = (seedOff: number) => tex(256, 512, (ctx) => {
    const cols = ["#e63946", "#ffb637", "#2ec4b6", "#5b8cff", "#c77dff", "#ff8fa3", "#a8e063"];
    ctx.fillStyle = "#26303a"; ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
      ctx.fillStyle = cols[Math.floor(hash01(i * 8 + j, seedOff) * cols.length)];
      ctx.fillRect(10 + i * 60, 10 + j * 62, 52, 54);
    }
    ctx.fillStyle = "#fff3b4";
    ctx.beginPath(); ctx.arc(128, 150, 52, 0, 7); ctx.fill();
    ctx.fillStyle = "#a51f2d";
    ctx.fillRect(116, 92, 24, 118); ctx.fillRect(86, 128, 84, 24);
  });
  const glassWin = (x: number, y: number, z: number, w: number, h: number, ry: number, seedOff: number) => {
    const q = group(g, x, y, z, ry);
    box(q, 0, 0, -0.08, w + 0.5, h + 0.5, 0.26, "#fbf3e2");
    const pane = panel(q, 0, 0, 0.08, w, h, new THREE.MeshBasicMaterial({ map: toTexture(stained(seedOff)), fog: false,
      color: new THREE.Color().setScalar(r.time === "night" ? 0.75 : 1.28) }));
    const arch = panel(q, 0, h / 2, 0.08, w, w, pane.material as THREE.Material);
    arch.geometry = new THREE.CircleGeometry(w / 2, 26, 0, Math.PI);
    box(q, 0, 0, 0.16, 0.16, h, 0.1, "#fbf3e2", { shadow: false });
    return q;
  };
  glassWin(0, 8.6, -15.62, 5.6, 8.6, 0, 68);
  glassWin(-9.6, 8.2, -15.62, 4, 7.4, 0, 69);
  glassWin(9.6, 8.2, -15.62, 4, 7.4, 0, 70);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
    glassWin(s * 15.14, 8.4, -11 + i * 7.5, 3.6, 6.8, s > 0 ? -Math.PI / 2 : Math.PI / 2, 71 + i + (s > 0 ? 5 : 0));
  // glowing cross + banner over the stage
  const cross = group(g, 0, 12.35, -15.4);
  box(cross, 0, 0, 0, 0.62, 3.1, 0.3, glowM("#ffd166", 1.65), { shadow: false });
  box(cross, 0, 0.55, 0, 2.1, 0.62, 0.3, glowM("#ffd166", 1.65), { shadow: false });
  halo(g, 0, 12.4, -15, 7.5, "#ffd166", 0.34);
  sign(g, 0, 4.55, -15.55, 15.5, 2.2, p.signText ?? "HARVEST THANKSGIVING",
       { sub: p.subText ?? "ALL ARE WELCOME", bg: shade(r.accent, 0.72), fg: "#fff6dd", accent: "#ffd166", glow: 1.08 });
  // stage, pulpit, lectern, piano, drums, mic stands, choir chairs, flowers
  box(g, 0, 0.55, -13.2, 24, 1.1, 5.6, woodMaterial({ base: "#8a6238", dark: "#5f4224", seed: 72, repeat: [6, 1.6] }));
  box(g, 0, 1.14, -10.55, 24, 0.14, 0.5, "#d9a441", { shadow: false });
  for (let i = 0; i < 2; i++) box(g, -8.5 + i * 17, 0.28, -9.9, 3.6, 0.56, 1.1, "#a87c48");
  const pulpit = group(g, -3.4, 1.1, -12.6);
  box(pulpit, 0, 2.5, 0, 2.9, 5, 2.2, woodMaterial({ base: "#7a4a2a", dark: "#52301a", seed: 73, vertical: true, repeat: [1.2, 1.2] }));
  box(pulpit, 0, 5.15, 0.25, 3.4, 0.34, 2.7, "#8a6238", { rx: -0.18 });
  box(pulpit, -0.55, 5.55, 0.42, 1.05, 0.18, 1.45, "#ffffff", { rx: -0.18, ry: 0.12 });
  box(pulpit, 0.55, 5.55, 0.42, 1.05, 0.18, 1.45, "#fff6dd", { rx: -0.18, ry: -0.12 });
  box(pulpit, 0, 3.5, 1.14, 0.4, 1.7, 0.1, glowM("#ffd166", 1.2), { shadow: false });
  box(pulpit, 0, 3.82, 1.14, 1.15, 0.4, 0.1, glowM("#ffd166", 1.2), { shadow: false });
  const piano = group(g, 7.6, 1.1, -13.1, -0.28);
  box(piano, 0, 1.85, 0, 5.6, 2.5, 2.5, "#1c1c22");
  box(piano, 0, 3.3, -0.9, 5.6, 0.22, 2.6, "#26262e", { rx: -0.52 });
  const keys = tex(512, 64, (ctx) => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = "#14141a";
    for (let i = 0; i < 36; i++) if (i % 7 !== 2 && i % 7 !== 6) ctx.fillRect(8 + i * 14, 0, 8, 38);
  });
  panel(piano, 0, 2.62, 1.32, 5.1, 0.62, new THREE.MeshBasicMaterial({ map: toTexture(keys), fog: false }), { rx: -0.35 });
  for (const sx of [-1, 1]) box(piano, sx * 2.45, 0.5, 0.8, 0.42, 1, 0.42, "#1c1c22");
  box(piano, 0, 1.15, 2.6, 2.9, 0.34, 1.15, "#3a2a20");
  const drums = group(g, -9.4, 1.1, -13.4, 0.4);
  cyl(drums, 0, 1.55, 0, 1.55, 1.55, 1.7, "#c0392b", { rx: Math.PI / 2, seg: 22 });
  cyl(drums, 0, 1.55, 0.88, 1.42, 1.42, 0.1, "#fff6ee", { rx: Math.PI / 2, seg: 22 });
  cyl(drums, -2.1, 2.5, 0.4, 0.95, 0.95, 1.15, "#e86aa8", { rz: 0.35, seg: 18 });
  cyl(drums, 2.2, 3.35, 0.3, 1.35, 1.5, 0.16, "#d9a441", { rz: 0.22, seg: 22 });
  cyl(drums, 2.2, 1.7, 0.3, 0.09, 0.09, 3.3, "#8a939c", { seg: 8 });
  for (const mx of [-0.8, 2.6]) {
    cyl(g, mx, 4.6, -11.6, 0.07, 0.09, 7, "#26303a", { seg: 8 });
    ball(g, mx, 8.35, -11.6, 0.34, "#39434f");
    cyl(g, mx, 1.25, -11.6, 0.62, 0.72, 0.3, "#26303a", { seg: 14 });
  }
  for (let i = 0; i < 5; i++) chair(g, -10.5 + i * 2.6, -14.9, 0, r.accent, 2.55);
  for (const fx of [-6.2, 5.4]) {
    cyl(g, fx, 1.85, -11.3, 0.55, 0.42, 1.5, "#f2ead8", { seg: 12 });
    for (let i = 0; i < 7; i++)
      ball(g, fx + (hash01(i, 74) - 0.5) * 1.5, 2.85 + hash01(i, 75) * 0.55, -11.3 + (hash01(i, 76) - 0.5) * 0.9,
           0.34, ["#ff5d73", "#ffb637", "#ffffff", "#c77dff"][i % 4], { shadow: false });
    ball(g, fx, 2.65, -11.3, 0.62, "#2e7d46", { sy: 0.75 });
  }
  // pews in two banks with hymn books; aisle stays clear for actors
  const pew = (x: number, z: number) => {
    const q = group(g, x, 0, z);
    box(q, 0, 1.55, 0, 9.6, 0.34, 1.9, woodMaterial({ base: "#9a6a42", dark: "#6e4a2a", seed: 76, repeat: [4, 1] }));
    box(q, 0, 3.05, -1.05, 9.6, 2.5, 0.3, woodMaterial({ base: "#8a5a34", dark: "#5f3c20", seed: 77, repeat: [4, 1.2] }), { rx: -0.09 });
    for (const s of [-1, 1]) {
      box(q, s * 4.65, 1.85, 0, 0.42, 3.7, 2.6, "#7a4a2a");
      ball(q, s * 4.65, 3.95, -0.95, 0.34, "#d9a441", { shadow: false });
    }
    for (let i = 0; i < 4; i++)
      box(q, -3.4 + i * 2.25, 1.92, 0.25, 0.95, 0.42, 1.25, BOOKS[(i + Math.round(z)) % BOOKS.length], { ry: hash01(i, Math.round(z * 3)) * 0.5 });
    return q;
  };
  for (let row = 0; row < 4; row++) { pew(-7.6, -6.4 + row * 3.9); pew(7.6, -6.4 + row * 3.9); }
  // side posters, notice board, clock, hanging lights, ceiling fans (animated)
  poster(g, -15.14, 6.4, 3.4, 3, 4.1, "CHOIR", ["FRIDAY 6PM"], { motif: "star", accent: r.accent, ry: Math.PI / 2 });
  poster(g, 15.14, 6.4, 3.4, 3, 4.1, "YOUTH", ["SATURDAY"], { motif: "sun", accent: "#e8a020", ry: -Math.PI / 2 });
  noticeBoard(g, 15.14, 5.9, -3.6, 4.6, 3.8, "NOTICES", -Math.PI / 2);
  clockFace(g, -15.14, 10.6, -3.6, 1.2, "3:07", "#26303a", { ry: Math.PI / 2 });
  const fans: Vfx[] = [];
  for (const fz of [-9, 0.5]) {
    cyl(g, 0, 13.1, fz, 0.11, 0.11, 1.7, "#39434f", { seg: 8 });
    const fan = group(g, 0, 12.2, fz);
    ball(fan, 0, 0, 0, 0.55, "#8a939c", { sy: 0.7 });
    for (let i = 0; i < 4; i++) {
      const blade = box(fan, Math.cos(i * 1.57) * 2.5, 0, Math.sin(i * 1.57) * 2.5, 4.1, 0.12, 1.05, "#c9b18c");
      blade.rotation.y = -i * 1.57;
    }
    fans.push({ object: fan, update: (f) => { fan.rotation.y = f * 0.16; } });
    ball(g, 0, 11.55, fz, 0.5, glowM("#ffe2b0", 1.45), { shadow: false });
    const pl = new THREE.PointLight("#ffd9a0", 15, 34, 1.7);
    pl.position.set(0, 11.2, fz);
    g.add(pl);
  }
  const bunt = bunting(g, [-14.8, 11.8, -15.2], [14.8, 11.8, -15.2], 1.7);
  stringLights(g, [-14.8, 12.4, -6], [14.8, 12.4, -6], pal, 1.5);
  // foreground: pew backs frame the aisle, offering basket + dropped hymn book
  pew(-8.4, 7.6); pew(8.4, 7.6);
  cyl(g, 3.1, 0.62, 4.6, 1.05, 0.78, 1.25, fabricMaterial({ base: "#c9a86a", accent: "#a87c48", stripes: 10, repeat: [3, 1] }), { seg: 14 });
  ball(g, 3.1, 1.32, 4.6, 0.78, "#7fc46a", { sy: 0.45 });
  box(g, -2.7, 0.22, 3.4, 1.1, 0.4, 1.5, "#a51f2d", { ry: 0.55 });
  plantPot(g, -13.8, 0, 5.8, 1.35);
  plantPot(g, 13.8, 0, 5.8, 1.35);
  return [...fans, sway(bunt, 0.012, 0.05, "x")];
};
