// SET P — home kitchen interior: small-brick sandstone walls with a band of blue-grey tiles and a low stone band,
// a concrete floor and ceiling, a window in the left wall with curtains, a plank table and white plastic chairs,
// plus lived-in props (cabinets, stove, sink, bowls, rug, wall clock, open shelves, fridge, pendants) so a
// close/low camera still reads "kitchen" behind the faces. props:false strips it back to the bare room.
// The room is open toward +Z and +X (where the camera stands). Furniture positions are parameters.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas, toTexture } from "../tex/textures";
import { woodMaterial } from "../tex/materials";
import { fieldFromCanvas, reliefMaterial, rubbleMaterial } from "../tex/relief";

export type KitchenParams = {
  width: number; depth: number; height: number;
  wall: string; wallDark: string; mortar: string; brickRows: number; brickRepeat: number;
  tile: string; tileDark: string; tileBand: [number, number];
  /** low band of rough stone on the back wall: [y0, y1], or null */
  stoneBand: [number, number] | null; stone: string; stoneDark: string;
  floor: string; floorDark: string; ceiling: string;
  window: { z: number; width: number; y0: number; y1: number; glow: number; sky: string };
  table: { x: number; z: number; yaw: number; length: number; width: number; height: number; color: string } | null;
  chairs: { x: number; z: number; yaw: number }[];
  chair: string;
  /** detailed interior props (default true): cabinets/stove/sink/bowls/curtains/rug/clock/shelves/fridge */
  props?: boolean;
  cabinet?: string; accent?: string; curtain?: string; rug?: string;
  /** wall-clock time, "H:MM" — a story clue can live here */
  clockTime?: string;
};
export const KITCHEN_DEFAULTS: KitchenParams = {
  width: 30, depth: 22, height: 11.5,
  wall: "#c4ae9a", wallDark: "#a8927e", mortar: "#9a8672", brickRows: 20, brickRepeat: 4.5,
  tile: "#7d8fae", tileDark: "#62728e", tileBand: [6.6, 8.8],
  stoneBand: [2.2, 4.2], stone: "#8a94a6", stoneDark: "#5c6474",
  floor: "#e6e4e0", floorDark: "#c4c2be", ceiling: "#b4b0aa",
  window: { z: -5.5, width: 5, y0: 6.0, y1: 9.8, glow: 0.98, sky: "#dfeaf8" },
  table: { x: -6.4, z: -3.0, yaw: 90, length: 15, width: 2.6, height: 3.0, color: "#c8a468" },
  chairs: [{ x: 2.0, z: 2.9, yaw: 215 }, { x: 1.0, z: -5.3, yaw: 290 }],
  chair: "#f0ede6",
  props: true, cabinet: "#2e7f86", accent: "#e86a4a", curtain: "#e8a13c", rug: "#b84a5e", clockTime: "3:07",
};

const brickCanvas = (p: KitchenParams, seed: number) => {
  const S = 1024, { canvas, ctx } = makeCanvas(S), r = rng(seed);
  ctx.fillStyle = p.mortar; ctx.fillRect(0, 0, S, S);
  const a = new THREE.Color(p.wallDark), b = new THREE.Color(p.wall), c = new THREE.Color();
  const rows = p.brickRows, h = S / rows, w = S / 7;
  for (let row = 0; row < rows; row++)
    for (let col = -1; col < 8; col++) {
      c.copy(a).lerp(b, r());
      ctx.fillStyle = "#" + c.getHexString();
      ctx.fillRect(col * w + (row % 2) * w * 0.5 + 3, row * h + 3, w - 6, h - 6);
    }
  const n = noiseCanvas({ size: S, seed: seed + 1, dark: "#000000", light: "#ffffff", baseCells: 40, octaves: 4, contrast: 1.2, grain: 0.5 });
  ctx.globalAlpha = 0.14; ctx.globalCompositeOperation = "overlay"; ctx.drawImage(n, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  return canvas;
};
const tileCanvas = (p: KitchenParams, seed: number) => {
  const { canvas, ctx } = makeCanvas(512, 128), r = rng(seed);
  ctx.fillStyle = "#3a4250"; ctx.fillRect(0, 0, 512, 128);
  const a = new THREE.Color(p.tileDark), b = new THREE.Color(p.tile), c = new THREE.Color();
  for (let i = 0; i < 4; i++) { c.copy(a).lerp(b, r()); ctx.fillStyle = "#" + c.getHexString(); ctx.fillRect(i * 128 + 3, 3, 122, 122); }
  return canvas;
};

export const buildKitchen = (scene: THREE.Scene, p: KitchenParams) => {
  const W = p.width, D = p.depth, H = p.height, R = p.brickRepeat;
  const brick = brickCanvas(p, 3);
  // bricks: relief from the drawing itself (mortar is the dark, low part)
  const brickHeight = fieldFromCanvas(brick);
  const wallMat = (len: number, hh: number) => {
    const c = document.createElement("canvas"); c.width = c.height = brick.width; c.getContext("2d")!.drawImage(brick, 0, 0);
    return reliefMaterial(c, brickHeight, { repeat: [len / R, hh / R], strength: 2.5, cavity: 0.2, roughness: 0.9 });
  };
  const concrete = (dark: string, light: string, rep: number, seed: number) => {
    const c = noiseCanvas({ size: 512, seed, dark, light, baseCells: 18, octaves: 5, contrast: 1.4, grain: 0.4 });
    return new THREE.MeshStandardMaterial({ map: toTexture(c, [rep, rep]), bumpMap: toTexture(c, [rep, rep]), bumpScale: 1, roughness: 0.85 });
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 3, D * 3), concrete(p.floorDark, p.floor, 8, 8));
  floor.rotation.x = -Math.PI / 2; floor.position.z = D * 0.5; floor.receiveShadow = true;
  scene.add(floor);
  const ceilMat = concrete("#8a8680", p.ceiling, 6, 9);
  ceilMat.emissive = new THREE.Color(p.ceiling); ceilMat.emissiveIntensity = 0.3; // a ceiling gets no direct light; this stands in for bounce
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W * 3, D * 3), ceilMat);
  ceiling.rotation.x = Math.PI / 2; ceiling.position.set(0, H, D * 0.5);
  scene.add(ceiling);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.6), wallMat(W, H));
  back.position.set(0, H / 2, -D / 2); back.receiveShadow = true;
  scene.add(back);
  const [b0, b1] = p.tileBand;
  const backBand = new THREE.Mesh(new THREE.BoxGeometry(W, b1 - b0, 0.25), new THREE.MeshStandardMaterial({ map: toTexture(tileCanvas(p, 5), [W / (4 * (b1 - b0)), 1]), roughness: 0.4 }));
  backBand.position.set(0, (b0 + b1) / 2, -D / 2 + 0.4);
  scene.add(backBand);
  if (p.stoneBand) {
    const [s0, s1] = p.stoneBand;
    const stone = rubbleMaterial({ seed: 12, size: 512, courses: { rows: 8, width: [1.2, 3], rowVar: 0.35, joint: 0.2, round: 0.35, wobble: 0.2 }, light: p.stone, dark: p.stoneDark, mortar: "#2c3038", repeat: [W * 0.62 / 6, (s1 - s0) / 6], strength: 4, variation: 1.2 }).material;
    const m = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, s1 - s0, 0.5), stone);
    m.position.set(W * 0.19, (s0 + s1) / 2, -D / 2 + 0.5);
    scene.add(m);
  }
  // left wall with a window opening (four pieces around the hole) and the sky seen through it
  const { z: wz, width: ww, y0: wy0, y1: wy1 } = p.window, mat = wallMat(D, H);
  const piece = (z0: number, z1: number, y0: number, y1: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, y1 - y0, z1 - z0), mat);
    m.position.set(-W / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  };
  piece(-D / 2, wz - ww / 2, 0, H); piece(wz + ww / 2, D * 1.2, 0, H); piece(wz - ww / 2, wz + ww / 2, 0, wy0); piece(wz - ww / 2, wz + ww / 2, wy1, H);
  const sky = makeCanvas(64, 128);
  const grd = sky.ctx.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, "#8fb4e6"); grd.addColorStop(0.6, p.window.sky); grd.addColorStop(0.62, "#d8c8b0"); grd.addColorStop(1, "#c8b89e"); // sky over a pale horizon
  sky.ctx.fillStyle = grd; sky.ctx.fillRect(0, 0, 64, 128);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wy1 - wy0), new THREE.MeshBasicMaterial({ map: toTexture(sky.canvas), color: new THREE.Color().setScalar(p.window.glow), fog: false }));
  pane.rotation.y = Math.PI / 2; pane.position.set(-W / 2 - 0.5, (wy0 + wy1) / 2, wz);
  scene.add(pane);
  const frame = new THREE.MeshStandardMaterial({ color: "#d8d2c8", roughness: 0.7 });
  for (const [sy, sz] of [[wy1 - wy0, 0.28], [0.28, ww]] as const) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.35, sy, sz), frame);
    bar.position.set(-W / 2 + 0.1, (wy0 + wy1) / 2, wz);
    scene.add(bar);
  }
  const furniture: THREE.Group[] = [];
  if (p.table) {
    const t = p.table, wood = woodMaterial({ base: t.color, dark: "#8a6a3c", seed: 4, repeat: [3, 1], roughness: 0.55 });
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(t.length, 0.28, t.width), wood); top.position.y = t.height; g.add(top);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, t.height, 0.4), wood);
      leg.position.set(x * (t.length / 2 - 0.5), t.height / 2, z * (t.width / 2 - 0.4)); g.add(leg);
    }
    g.position.set(t.x, 0, t.z); g.rotation.y = THREE.MathUtils.degToRad(t.yaw);
    furniture.push(g);
  }
  // plastic garden chair, simplified: seat, slatted back, arms, four legs
  const pl = new THREE.MeshStandardMaterial({ color: p.chair, roughness: 0.4 });
  for (const c of p.chairs) {
    const chair = new THREE.Group();
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0) => { const m = new THREE.Mesh(g, pl); m.position.set(x, y, z); m.rotation.x = rx; chair.add(m); };
    add(new THREE.BoxGeometry(2.6, 0.2, 2.5), 0, 2.1, 0);
    for (const sx of [-0.9, -0.3, 0.3, 0.9]) add(new THREE.BoxGeometry(0.4, 2.4, 0.16), sx, 3.5, -1.3, -0.14);
    add(new THREE.BoxGeometry(2.6, 0.5, 0.2), 0, 4.75, -1.47, -0.14);
    for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.28, 0.2, 2.4), sx * 1.35, 3.1, 0); add(new THREE.BoxGeometry(0.25, 1.0, 0.25), sx * 1.35, 2.6, 1.05); }
    for (const [x, z] of [[-1.2, -1.1], [1.2, -1.1], [-1.2, 1.1], [1.2, 1.1]]) add(new THREE.BoxGeometry(0.24, 2.1, 0.24), x, 1.05, z);
    chair.position.set(c.x, 0, c.z); chair.rotation.y = THREE.MathUtils.degToRad(c.yaw);
    furniture.push(chair);
  }
  for (const g of furniture) { g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); scene.add(g); }
  // ---- detailed interior props (original, code-built): the layer a close camera reads behind the faces.
  // Layout keeps the actor area (origin, facing +Z) clear: cooking run + fridge + shelves on the back wall,
  // curtains on the left window, rug flat underfoot, stools/crate/bin at the frame edges only.
  if (p.props !== false) {
    const cab = p.cabinet ?? "#2e7f86", acc = p.accent ?? "#e86a4a", curt = p.curtain ?? "#e8a13c";
    const shadeOf = (hex: string, k: number) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();
    const mat = (c: string, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
    const root = new THREE.Group();
    const bx = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number,
                c: string | THREE.Material, o: { rx?: number; ry?: number; rz?: number } = {}) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === "string" ? mat(c) : c);
      m.position.set(x, y, z); m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const cy = (g: THREE.Object3D, x: number, y: number, z: number, rt: number, rb: number, h: number,
                c: string | THREE.Material, o: { rx?: number; ry?: number; rz?: number; seg?: number } = {}) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 16), typeof c === "string" ? mat(c) : c);
      m.position.set(x, y, z); m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const sp = (g: THREE.Object3D, x: number, y: number, z: number, r: number, c: string, sy = 1) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(c, 0.65));
      m.position.set(x, y, z); m.scale.y = sy; m.castShadow = true; g.add(m); return m;
    };
    const grp = (g: THREE.Object3D, x: number, y: number, z: number, ry = 0) => {
      const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = ry; g.add(q); return q;
    };
    /** open bowl from a lathe profile + rim ring; fill = fruit/soup spheres or a flat surface */
    const bowl = (g: THREE.Object3D, x: number, y: number, z: number, r: number, c: string, fill?: string[]) => {
      const q = grp(g, x, y, z);
      const pts = [new THREE.Vector2(0.02, 0), new THREE.Vector2(r * 0.45, 0.02), new THREE.Vector2(r * 0.72, r * 0.22),
                   new THREE.Vector2(r * 0.94, r * 0.55), new THREE.Vector2(r, r * 0.78)];
      const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 24),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, side: THREE.DoubleSide }));
      body.castShadow = true; q.add(body);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.07, 8, 28), mat(shadeOf(c, 1.25), 0.35));
      rim.rotation.x = Math.PI / 2; rim.position.y = r * 0.78; q.add(rim);
      if (fill?.length === 1) cy(q, 0, r * 0.62, 0, r * 0.86, r * 0.86, 0.07, fill[0], { seg: 24 });
      else fill?.forEach((fc, i) => sp(q, Math.cos(i * 2.4) * r * 0.42, r * 0.78, Math.sin(i * 2.4) * r * 0.42, r * 0.34, fc));
      return q;
    };
    const mug = (g: THREE.Object3D, x: number, y: number, z: number, c: string, ry = 0) => {
      const q = grp(g, x, y, z, ry);
      cy(q, 0, 0.3, 0, 0.34, 0.29, 0.6, c, { seg: 14 });
      cy(q, 0, 0.58, 0, 0.29, 0.29, 0.05, "#4a2c18", { seg: 14 });
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 16, Math.PI), mat(c, 0.5));
      h.position.set(0.36, 0.3, 0); h.rotation.z = -Math.PI / 2; q.add(h);
      return q;
    };
    const jar = (g: THREE.Object3D, x: number, y: number, z: number, c: string, h = 1.05) => {
      cy(g, x, y + h / 2, z, 0.34, 0.38, h, c, { seg: 14 });
      cy(g, x, y + h + 0.09, z, 0.4, 0.4, 0.18, "#8a6238", { seg: 14 });
      bx(g, x, y + h * 0.52, z + 0.37, 0.44, 0.4, 0.04, "#fff6dd");
    };
    const plateStack = (g: THREE.Object3D, x: number, y: number, z: number, n: number, c = "#f4efe4") => {
      for (let i = 0; i < n; i++) cy(g, x, y + 0.09 + i * 0.17, z, 0.78, 0.55, 0.16, i % 2 ? shadeOf(c, 0.92) : c, { seg: 22 });
    };

    const backZ = -D / 2; // -11 with defaults; cooking run stands proud of the back wall
    // rug: bordered diamond pattern, flat under the chairs so feet never clip it
    const rugC = makeCanvas(512, 340);
    {
      const { ctx } = rugC, base = p.rug ?? "#b84a5e";
      ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 340);
      ctx.strokeStyle = "#f2d492"; ctx.lineWidth = 14; ctx.strokeRect(22, 22, 468, 296);
      ctx.strokeStyle = shadeOf(base, 0.62); ctx.lineWidth = 8; ctx.strokeRect(52, 52, 408, 236);
      ctx.fillStyle = "#f2d492";
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
        const cx = 96 + i * 80, cyy = 88 + j * 82;
        ctx.beginPath(); ctx.moveTo(cx, cyy - 30); ctx.lineTo(cx + 26, cyy); ctx.lineTo(cx, cyy + 30);
        ctx.lineTo(cx - 26, cyy); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shadeOf(base, 0.7); ctx.beginPath(); ctx.arc(cx, cyy, 9, 0, 7); ctx.fill(); ctx.fillStyle = "#f2d492";
      }
    }
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 8.2),
      new THREE.MeshStandardMaterial({ map: toTexture(rugC.canvas), roughness: 0.96 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(2.1, 0.045, 0.7); rug.receiveShadow = true; root.add(rug);
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) // fringe
      bx(root, 2.1 - 5.6 + i * 0.75, 0.04, 0.7 + s * 4.35, 0.16, 0.05, 0.55, "#f2e3c2");

    // base cabinets + countertop along the back wall (right of the long table), door/drawer fronts + handles
    const runX0 = -3.4, runX1 = 13.6, runW = runX1 - runX0, counterY = 3.25, cabZ = backZ + 1.25;
    bx(root, (runX0 + runX1) / 2, counterY / 2 - 0.12, cabZ, runW, counterY - 0.24, 2.3, shadeOf(cab, 0.82));
    bx(root, (runX0 + runX1) / 2, counterY + 0.13, cabZ + 0.08, runW + 0.35, 0.27, 2.62,
       new THREE.MeshStandardMaterial({ map: toTexture(noiseCanvas({ size: 256, seed: 21, dark: "#9a8a76", light: "#e8dcc4", baseCells: 14, octaves: 4, contrast: 1.3, grain: 0.45 }), [6, 1]), roughness: 0.4 }));
    bx(root, (runX0 + runX1) / 2, 0.22, cabZ + 0.95, runW, 0.44, 0.35, shadeOf(cab, 0.55)); // plinth
    for (let i = 0; i < 6; i++) {
      const cx = runX0 + (i + 0.5) * (runW / 6), w = runW / 6 - 0.22;
      bx(root, cx, 2.72, cabZ + 1.18, w, 0.72, 0.1, shadeOf(cab, 1.12));            // drawer front
      bx(root, cx, 1.42, cabZ + 1.18, w, 1.78, 0.1, i % 2 ? cab : shadeOf(cab, 1.06)); // door front
      bx(root, cx, 1.42, cabZ + 1.25, w - 0.55, 1.25, 0.05, shadeOf(cab, 0.9));        // recessed panel line
      cy(root, cx, 2.72, cabZ + 1.36, 0.07, 0.07, 0.95, "#d9c9a8", { rz: Math.PI / 2, seg: 8 });
      sp(root, cx + w / 2 - 0.32, 2.05, cabZ + 1.36, 0.13, "#d9a441");
    }
    // stove set into the run: hob, four burners, oven door + window, knobs, a lidded pot and a kettle
    const stoveX = 3.6;
    bx(root, stoveX, counterY + 0.3, cabZ + 0.05, 3.7, 0.14, 2.35, "#23272e");
    for (const [ox, oz, br] of [[-0.95, -0.55, 0.52], [0.95, -0.55, 0.42], [-0.95, 0.62, 0.42], [0.95, 0.62, 0.58]] as const)
      cy(root, stoveX + ox, counterY + 0.4, cabZ + oz, br, br * 1.08, 0.1, "#11141a", { seg: 20 });
    bx(root, stoveX, 1.55, cabZ + 1.24, 3.45, 2.15, 0.14, "#2c313a");
    bx(root, stoveX, 1.62, cabZ + 1.33, 2.5, 1.35, 0.06, new THREE.MeshStandardMaterial({ color: "#141a24", roughness: 0.15, metalness: 0.25 }));
    cy(root, stoveX, 2.82, cabZ + 1.48, 0.09, 0.09, 3.1, "#c8ccd2", { rz: Math.PI / 2, seg: 10 });
    for (let i = 0; i < 5; i++) {
      cy(root, stoveX - 1.35 + i * 0.68, 3.02, cabZ + 1.34, 0.17, 0.17, 0.16, i === 2 ? acc : "#e8e2d4", { rx: Math.PI / 2, seg: 12 });
    }
    const pot = grp(root, stoveX + 0.95, counterY + 0.45, cabZ + 0.62);
    cy(pot, 0, 0.52, 0, 0.78, 0.68, 1.05, "#b8433a", { seg: 20 });
    cy(pot, 0, 1.12, 0, 0.82, 0.82, 0.14, "#8c2f24", { seg: 20 });
    sp(pot, 0, 1.32, 0, 0.2, "#26303a");
    for (const s of [-1, 1]) cy(pot, s * 0.92, 0.78, 0, 0.08, 0.08, 0.55, "#26303a", { rz: s * 0.5, seg: 8 });
    const kettle = grp(root, stoveX - 0.95, counterY + 0.45, cabZ - 0.55);
    cy(kettle, 0, 0.48, 0, 0.52, 0.66, 0.95, "#c8ccd2", { seg: 18 });
    cy(kettle, 0.62, 0.72, 0, 0.13, 0.2, 0.75, "#aab0b8", { rz: -0.8, seg: 10 });
    const kh = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 8, 18, Math.PI), mat("#26303a", 0.6));
    kh.position.y = 0.95; kettle.add(kh);
    // tea towel over the oven handle: striped cloth, the lived-in detail
    const towelC = makeCanvas(128, 192);
    towelC.ctx.fillStyle = "#fff6dd"; towelC.ctx.fillRect(0, 0, 128, 192);
    towelC.ctx.fillStyle = acc; towelC.ctx.fillRect(0, 150, 128, 16); towelC.ctx.fillRect(0, 176, 128, 10);
    towelC.ctx.fillStyle = cab; towelC.ctx.fillRect(14, 0, 12, 192); towelC.ctx.fillRect(102, 0, 12, 192);
    bx(root, stoveX - 1.05, 2.15, cabZ + 1.56, 1.05, 1.45, 0.07,
       new THREE.MeshStandardMaterial({ map: toTexture(towelC.canvas), roughness: 0.95 }), { rx: 0.05 });
    // sink + faucet + dish rack with plates, right end of the run
    const sinkX = 10.1;
    bx(root, sinkX, counterY + 0.22, cabZ + 0.05, 3.3, 0.16, 2.1, "#8a939c");
    bx(root, sinkX, counterY + 0.16, cabZ + 0.05, 2.85, 0.3, 1.7, "#4a545e");
    cy(root, sinkX, counterY + 0.28, cabZ + 0.05, 0.3, 0.3, 0.08, "#2c313a", { seg: 16 });
    cy(root, sinkX, counterY + 1.05, cabZ - 0.95, 0.13, 0.16, 1.55, "#c8ccd2", { seg: 12 });
    cy(root, sinkX, counterY + 1.78, cabZ - 0.5, 0.11, 0.11, 1.0, "#c8ccd2", { rx: Math.PI / 2, seg: 12 });
    cy(root, sinkX, counterY + 1.55, cabZ - 0.02, 0.14, 0.17, 0.42, "#aab0b8", { seg: 12 });
    for (const s of [-1, 1]) sp(root, sinkX + s * 0.85, counterY + 0.55, cabZ - 0.95, 0.2, s < 0 ? "#3a86c8" : acc);
    bowl(root, sinkX - 0.7, counterY + 0.3, cabZ + 0.35, 0.62, "#3a86c8", ["#f7e8c8"]);
    const rack = grp(root, 12.75, counterY + 0.27, cabZ + 0.15);
    bx(rack, 0, 0.1, 0, 1.7, 0.16, 1.5, cab);
    for (let i = 0; i < 4; i++)
      cy(rack, -0.6 + i * 0.4, 0.72, 0, 0.62, 0.62, 0.09, i % 2 ? "#f4efe4" : "#ffd9a0", { rz: Math.PI / 2 - 0.16, seg: 20 });
    // counter dressing: fruit bowl, jars, knife block, toaster, chopping board, mug tree
    bowl(root, 6.9, counterY + 0.27, cabZ + 0.45, 1.0, acc, ["#f28c28", "#d64533", "#f5c542", "#7cc46a", "#f28c28"]);
    jar(root, -2.4, counterY + 0.27, cabZ - 0.55, "#e8dcc4", 1.25); jar(root, -1.35, counterY + 0.27, cabZ - 0.6, "#c8a468", 0.95);
    jar(root, 8.15, counterY + 0.27, cabZ - 0.7, "#a8c8b8", 0.85);
    bx(root, 0.6, counterY + 0.85, cabZ - 0.72, 0.95, 1.2, 0.8, "#8a6238", { rz: 0.1 });
    for (let i = 0; i < 3; i++) bx(root, 0.35 + i * 0.26, counterY + 1.62, cabZ - 0.72, 0.11, 0.62, 0.3, "#26303a", { rz: 0.24 });
    const toast = grp(root, 12.7, counterY + 0.27, cabZ - 0.72, -0.2);
    bx(toast, 0, 0.48, 0, 1.55, 0.95, 1.0, "#d64533");
    bx(toast, -0.36, 1.02, 0, 0.5, 0.16, 0.72, "#2c313a"); bx(toast, 0.36, 1.02, 0, 0.5, 0.16, 0.72, "#2c313a");
    bx(toast, -0.36, 1.28, 0, 0.62, 0.5, 0.14, "#f2c98a", { rz: 0.08 });
    bx(root, -0.55, counterY + 1.05, backZ + 0.62, 1.9, 1.55, 0.14, "#c8a468", { rx: -0.14 });
    // upper cabinets (right) with under-cabinet glow strip; open shelves (left) with jars/plates/books/plant
    const up = grp(root, 10.9, 8.75, backZ + 0.85);
    bx(up, 0, 0, 0, 5.9, 3.5, 1.55, shadeOf(cab, 0.9));
    for (let i = 0; i < 3; i++) {
      bx(up, -1.95 + i * 1.95, 0, 0.82, 1.78, 3.28, 0.1, i === 1 ? shadeOf(cab, 1.14) : cab);
      sp(up, -1.95 + i * 1.95 + (i === 2 ? -0.68 : 0.68), -1.25, 0.98, 0.13, "#d9a441");
    }
    bx(up, 0, -1.82, 0.45, 5.5, 0.12, 0.5, new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd9a0").multiplyScalar(1.5), fog: false }));
    const shelfX = -8.6;
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const sy = 6.55 + sIdx * 1.55;
      bx(root, shelfX, sy, backZ + 0.95, 5.6, 0.2, 1.5, "#a87c48");
      for (const s of [-1, 1]) bx(root, shelfX + s * 2.45, sy - 0.42, backZ + 0.62, 0.18, 0.68, 0.7, "#5a4632");
    }
    jar(root, shelfX - 2.1, 6.65, backZ + 0.95, "#e8dcc4", 1.0); jar(root, shelfX - 1.1, 6.65, backZ + 0.9, "#d98a68", 0.8);
    plateStack(root, shelfX + 0.7, 6.65, backZ + 0.95, 5);
    bowl(root, shelfX + 2.15, 6.65, backZ + 0.95, 0.72, "#5b4bc4", ["#f5c542", "#ff8fa3", "#8be9d8"]);
    for (let i = 0; i < 6; i++) // cookbooks leaning on the middle shelf
      bx(root, shelfX - 2.25 + i * 0.44, 8.68, backZ + 0.95, 0.36, 1.15, 0.9,
         ["#d64533", "#1f7a8c", "#ffb637", "#5b4bc4", "#2e9e5b", "#e86aa8"][i], { rz: i === 5 ? -0.2 : 0 });
    mug(root, shelfX + 0.85, 8.2, backZ + 1.0, acc); mug(root, shelfX + 1.85, 8.2, backZ + 0.9, "#3a86c8", 2.4);
    plateStack(root, shelfX - 1.9, 9.75, backZ + 0.95, 4, "#cdeffd");
    jar(root, shelfX - 0.2, 9.75, backZ + 0.9, "#a8c8b8", 0.9); jar(root, shelfX + 0.85, 9.75, backZ + 0.95, "#e8dcc4", 1.1);
    cy(root, shelfX + 2.25, 10.05, backZ + 0.95, 0.5, 0.38, 0.62, "#c45a36", { seg: 12 });
    sp(root, shelfX + 2.25, 10.75, backZ + 0.95, 0.55, "#3d9955", 0.85); sp(root, shelfX + 1.85, 10.5, backZ + 1.15, 0.38, "#57ab5e", 0.85);
    // hanging rail with pans + utensils under the tile band, centre back wall
    cy(root, 0.9, 6.05, backZ + 0.75, 0.07, 0.07, 6.4, "#8a939c", { rz: Math.PI / 2, seg: 8 });
    for (const [px, pr, pc] of [[-1.6, 0.78, "#3a3f47"], [0.1, 0.62, "#b8433a"], [1.6, 0.7, "#3a3f47"]] as const) {
      cy(root, px, 5.0, backZ + 0.78, pr, pr, 0.14, pc, { rx: Math.PI / 2, seg: 22 });
      cy(root, px, 5.0, backZ + 0.88, pr * 0.72, pr * 0.72, 0.06, shadeOf(pc, 1.5), { rx: Math.PI / 2, seg: 22 });
      bx(root, px, 5.95, backZ + 0.78, 0.16, 0.85, 0.1, "#26303a");
    }
    for (let i = 0; i < 3; i++) {
      bx(root, 2.75 + i * 0.55, 5.45, backZ + 0.78, 0.13, 1.15, 0.09, "#a87c48");
      sp(root, 2.75 + i * 0.55, 4.78, backZ + 0.78, 0.24, "#c8a468", 0.55);
    }
    // wall clock above the rail — hands set from clockTime so a story clue can sit in frame
    const [ch, cm] = (p.clockTime ?? "3:07").split(":").map((v) => parseInt(v) || 0);
    const clockC = makeCanvas(256);
    {
      const { ctx } = clockC;
      ctx.fillStyle = acc; ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#fff8e6"; ctx.beginPath(); ctx.arc(128, 128, 114, 0, 7); ctx.fill();
      ctx.fillStyle = "#26303a"; ctx.textAlign = "center"; ctx.font = "900 32px Arial";
      for (let i = 1; i <= 12; i++) ctx.fillText(String(i), 128 + 86 * Math.sin((i * Math.PI) / 6), 139 - 86 * Math.cos((i * Math.PI) / 6));
      const hand = (a: number, len: number, w: number, c: string) => {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); ctx.stroke();
      };
      hand(((ch % 12) + cm / 60) * Math.PI / 6, 56, 13, "#26303a");
      hand((cm / 60) * Math.PI * 2, 86, 9, "#26303a");
      ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(128, 128, 10, 0, 7); ctx.fill();
    }
    cy(root, 0.9, 9.65, backZ + 0.55, 1.32, 1.32, 0.24, acc, { rx: Math.PI / 2, seg: 28 });
    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(1.24, 28),
      new THREE.MeshBasicMaterial({ map: toTexture(clockC.canvas), transparent: true, fog: false }));
    clockFace.position.set(0.9, 9.65, backZ + 0.69); root.add(clockFace);
    // fridge, back-left corner: split doors, handles, magnets + a note held at phone-readable size
    const fridge = grp(root, -13.15, 0, backZ + 1.55);
    bx(fridge, 0, 4.35, 0, 3.35, 8.7, 2.7, "#e8ecec");
    bx(fridge, 0, 6.55, 1.38, 3.15, 4.15, 0.1, "#f2f5f5");
    bx(fridge, 0, 2.2, 1.38, 3.15, 4.3, 0.1, "#eef1f1");
    bx(fridge, 0, 4.42, 1.44, 3.15, 0.1, 0.06, "#b8c0c4");
    for (const hy of [5.6, 3.7]) cy(fridge, 1.32, hy, 1.62, 0.08, 0.08, 1.5, "#8a939c", { seg: 10 });
    const noteC = makeCanvas(192, 240);
    noteC.ctx.fillStyle = "#fff6dd"; noteC.ctx.fillRect(0, 0, 192, 240);
    noteC.ctx.fillStyle = "#c62828"; noteC.ctx.textAlign = "center"; noteC.ctx.font = "900 44px Arial";
    noteC.ctx.fillText("EAT!", 96, 70);
    noteC.ctx.fillStyle = "#334155"; noteC.ctx.font = "700 34px Arial";
    noteC.ctx.fillText("3:07", 96, 140); noteC.ctx.fillText("— MUM", 96, 196);
    const note = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.56),
      new THREE.MeshBasicMaterial({ map: toTexture(noteC.canvas), fog: false }));
    note.position.set(-0.55, 6.9, 1.46); note.rotation.z = -0.05; fridge.add(note);
    for (const [mx, my, mc] of [[0.75, 7.6, "#ff5d73"], [1.05, 6.7, "#2ec4b6"], [-1.15, 5.6, "#ffb637"], [0.4, 5.35, "#5b8cff"]] as const)
      cy(fridge, mx, my, 1.47, 0.16, 0.16, 0.1, mc, { rx: Math.PI / 2, seg: 14 });
    bx(fridge, -0.7, 8.95, 0, 1.7, 0.5, 1.3, "#c8a468"); // cereal box on top
    bx(fridge, 0.85, 8.88, 0.2, 0.85, 0.36, 0.85, acc);
    // window curtains: rod + gathered striped panels + tiebacks + sill herb pots (left wall)
    const { z: wz2, width: ww2, y0: wy02, y1: wy12 } = p.window;
    cy(root, -W / 2 + 0.62, wy12 + 0.5, wz2, 0.09, 0.09, ww2 + 2.6, "#8a6238", { rx: Math.PI / 2, seg: 10 });
    for (const s of [-1, 1]) sp(root, -W / 2 + 0.62, wy12 + 0.5, wz2 + s * (ww2 / 2 + 1.35), 0.22, "#d9a441");
    const curtC = makeCanvas(128, 256);
    for (let i = 0; i < 8; i++) { curtC.ctx.fillStyle = i % 2 ? curt : shadeOf(curt, 0.74); curtC.ctx.fillRect(i * 16, 0, 16, 256); }
    curtC.ctx.fillStyle = "rgba(255,255,255,0.85)"; curtC.ctx.fillRect(0, 226, 128, 14);
    const curtMat = new THREE.MeshStandardMaterial({ map: toTexture(curtC.canvas, [1, 1.6]), roughness: 0.95, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const panelG = grp(root, -W / 2 + 0.66, 0, wz2 + s * (ww2 / 2 - 0.42));
      for (let i = 0; i < 6; i++) // gathered folds: strips stepping in/out, pinched at the tieback height
        bx(panelG, Math.sin(i * 1.7) * 0.16, (wy02 + wy12) / 2 + 0.18, (i - 2.5) * 0.3, 0.34, wy12 - wy02 + 0.85, 0.34, curtMat);
      bx(panelG, 0.1, wy02 + 1.15, 0, 0.55, 0.34, 1.95, acc);
      sp(panelG, 0.42, wy02 + 1.15, 0, 0.2, "#d9a441");
    }
    bx(root, -W / 2 + 0.55, wy02 - 0.12, wz2, 1.15, 0.22, ww2 + 0.7, "#d8d2c8"); // sill
    for (const oz of [-1.55, 1.45]) {
      cy(root, -W / 2 + 0.62, wy02 + 0.28, wz2 + oz, 0.42, 0.32, 0.56, "#c45a36", { seg: 12 });
      sp(root, -W / 2 + 0.62, wy02 + 0.85, wz2 + oz, 0.46, "#3d9955", 0.85);
      sp(root, -W / 2 + 0.85, wy02 + 0.68, wz2 + oz + 0.3, 0.3, "#57ab5e", 0.85);
    }
    // table dressing: runner, soup bowls, plates, mugs, bread board — the meal the line can name
    if (p.table) {
      const t = p.table, tg = grp(root, t.x, 0, t.z, THREE.MathUtils.degToRad(t.yaw));
      bx(tg, 0, t.height + 0.17, 0, t.length * 0.82, 0.06, 1.15, acc);
      bowl(tg, -3.4, t.height + 0.2, 0, 0.92, "#3a86c8", ["#e8862e"]);
      bowl(tg, 2.6, t.height + 0.2, 0.1, 0.92, "#d64533", ["#e8862e"]);
      bowl(tg, -0.4, t.height + 0.2, -0.15, 1.15, "#2e9e5b", ["#f28c28", "#d64533", "#f5c542", "#7cc46a"]);
      for (const px of [-5.2, 4.4]) cy(tg, px, t.height + 0.26, 0, 0.85, 0.6, 0.14, "#f4efe4", { seg: 22 });
      mug(tg, -4.5, t.height + 0.2, 0.72, "#ffb637"); mug(tg, 3.6, t.height + 0.2, -0.72, "#5b4bc4", 2.8);
      bx(tg, 5.9, t.height + 0.26, 0, 2.0, 0.14, 1.25, "#c8a468");
      sp(tg, 5.9, t.height + 0.55, 0, 0.72, "#e0a458", 0.62);
      for (let i = 0; i < 3; i++) bx(tg, 5.55 + i * 0.36, t.height + 0.88, 0, 0.09, 0.3, 0.5, "#b87c3c", { rz: 0.5 });
      cy(tg, -6.3, t.height + 0.75, -0.5, 0.34, 0.42, 1.1, "#7cc46a", { seg: 14 }); // bottle
      cy(tg, -6.3, t.height + 1.45, -0.5, 0.13, 0.2, 0.42, "#57ab5e", { seg: 12 });
    }
    // pendant lamps over table + counter (warm practicals for interior looks) and one soft point light
    for (const [lx, lz] of [[p.table?.x ?? -6.4, -0.6], [6.2, cabZ + 2.6]] as const) {
      cy(root, lx, (H + 8.6) / 2, lz, 0.06, 0.06, H - 8.6, "#26303a", { seg: 8 });
      const shade = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.15, 20, 1, true),
        new THREE.MeshStandardMaterial({ color: acc, roughness: 0.55, side: THREE.DoubleSide }));
      shade.position.set(lx, 8.55, lz); shade.castShadow = true; root.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe2b0").multiplyScalar(1.7), fog: false }));
      bulb.position.set(lx, 8.12, lz); root.add(bulb);
    }
    const warm = new THREE.PointLight("#ffd9a0", 14, 30, 1.8);
    warm.position.set(1.5, 7.8, -3.5); root.add(warm);
    // frame-edge life: stool, bin, broom, bottle crate, pet bowl — foreground without blocking faces
    const stool = grp(root, 11.6, 0, -4.6, 0.4);
    cy(stool, 0, 2.55, 0, 1.15, 1.15, 0.28, "#c8a468", { seg: 20 });
    cy(stool, 0, 2.78, 0, 0.98, 0.98, 0.2, acc, { seg: 20 });
    for (const [ox, oz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]] as const)
      cy(stool, ox, 1.2, oz, 0.11, 0.13, 2.45, "#8a6238", { seg: 8 });
    cy(root, 13.9, 1.05, -5.9, 0.78, 0.64, 2.1, "#2e7f86", { seg: 16 });
    cy(root, 13.9, 2.2, -5.9, 0.86, 0.86, 0.2, shadeOf(cab, 0.65), { seg: 16 });
    const broom = grp(root, -W / 2 + 0.75, 0, 2.9);
    cy(broom, 0, 3.1, 0, 0.09, 0.09, 5.6, "#a87c48", { rz: 0.16, seg: 8 });
    bx(broom, 0.48, 0.62, 0, 0.55, 1.25, 1.15, "#e0c068", { rz: 0.16 });
    bx(broom, 0.4, 1.32, 0, 0.5, 0.3, 1.2, acc, { rz: 0.16 });
    const crate = grp(root, 12.9, 0, 3.9, -0.35);
    bx(crate, 0, 0.75, 0, 2.7, 1.5, 2.0, "#b0824f");
    bx(crate, 0, 1.35, 0, 2.85, 0.22, 2.15, "#8a6238");
    for (let i = 0; i < 6; i++) {
      const bxPos = -0.85 + (i % 3) * 0.85, bzPos = i < 3 ? -0.45 : 0.45;
      cy(crate, bxPos, 1.95, bzPos, 0.27, 0.32, 1.15, ["#7cc46a", "#e8862e", "#3a86c8"][i % 3], { seg: 12 });
      cy(crate, bxPos, 2.68, bzPos, 0.11, 0.17, 0.38, "#26303a", { seg: 10 });
    }
    bowl(root, -3.9, 0.05, 5.4, 0.85, acc, ["#8a6238"]);
    scene.add(root);
  }
};
