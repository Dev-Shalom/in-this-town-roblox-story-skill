// Flat hand-drawn face decals. Coordinates are (u, v) in the head's front bounding square (0..1, origin top-left),
// measured on the reference: eye centres (0.33, 0.44) / (0.67, 0.44), eye radius 0.115, mouth centre (0.5, 0.85),
// line width 0.022. A face is a combination of eyes + brows + mouth; expressions are named combinations.
export type Eyes = "open" | "closedWavy" | "arcs" | "hollow" | "halfLid" | "chevron" | "dots" | "lines" | "wide";
export type Brows = "none" | "angry" | "worried" | "oneArch" | "raised" | "sad" | "confused" | "flat" | "evil";
export type Mouth = "smallD" | "bigD" | "frown" | "dash" | "smirk" | "grit" | "teethGrid" | "zigzag" | "smileU" | "wideU" | "o" | "scream" | "wavy"
  | "closed" | "smallO" | "ee" | "evilGrin"; // closed/smallO/ee are lip-sync visemes (m-b-p / w-oo / ee-s), evilGrin is expression-only
export type FaceSpec = { eyes: Eyes; brows?: Brows; mouth: Mouth; look?: [number, number]; cheeks?: boolean; tears?: boolean; sweat?: boolean; freckles?: boolean; zzz?: boolean };
/** per-frame changes laid over an expression: a talking mouth, a blink, where the eyes look,
 *  and face details (sweat/tears/freckles) forced on or off whatever the expression says */
export type FaceOpts = { mouth?: Mouth; blink?: boolean; look?: [number, number]; sweat?: boolean; tears?: boolean; freckles?: boolean };
const LOCKED_MOUTHS: Mouth[] = ["scream", "grit", "teethGrid", "zigzag"]; // too specific to be replaced by a talking mouth
const BLINKABLE: Eyes[] = ["open", "halfLid", "hollow", "dots", "wide"];
export const faceKey = (name: string, o?: FaceOpts) => name + (o?.mouth ?? "") + (o?.blink ? "b" : "") + (o?.look ? o.look.join(",") : "")
  + (o?.sweat === undefined ? "" : o.sweat ? "S" : "s") + (o?.tears === undefined ? "" : o.tears ? "T" : "t")
  + (o?.freckles === undefined ? "" : o.freckles ? "F" : "f");

export const EXPRESSIONS: Record<string, FaceSpec> = {
  // plain-language emotions (the names a shot author reaches for first)
  happy: { eyes: "open", brows: "raised", mouth: "wideU" },
  scared: { eyes: "wide", brows: "worried", mouth: "o", sweat: true },
  shocked: { eyes: "wide", brows: "raised", mouth: "o" },
  sad: { eyes: "open", brows: "sad", mouth: "frown", look: [0, 0.03] },
  angry: { eyes: "open", brows: "angry", mouth: "frown" },
  confused: { eyes: "open", brows: "confused", mouth: "wavy", look: [0.04, -0.01] },
  sleeping: { eyes: "lines", brows: "flat", mouth: "smallO", zzz: true },
  evilSmile: { eyes: "halfLid", brows: "evil", mouth: "evilGrin" },
  tired: { eyes: "halfLid", brows: "flat", mouth: "dash", look: [0, 0.02] },
  tear: {eyes:"open",brows:"worried",mouth:"frown",tears:true},
  stunned: {eyes:"open",brows:"oneArch",mouth:"o"},
  neutralTalk: { eyes: "open", mouth: "smallD" }, // E01
  laugh: { eyes: "closedWavy", mouth: "bigD" }, // E02
  bigHappy: { eyes: "open", mouth: "bigD" }, // E03
  angryTalk: { eyes: "open", brows: "angry", mouth: "smallD" }, // E04
  angryFrown: { eyes: "open", brows: "angry", mouth: "frown" }, // E05
  smug: { eyes: "halfLid", brows: "oneArch", mouth: "smirk" }, // E06
  hollowShock: { eyes: "hollow", mouth: "grit" }, // E07
  deadpan: { eyes: "lines", mouth: "wavy" }, // E08
  blank: { eyes: "open", mouth: "dash" }, // E09
  worried: { eyes: "open", brows: "worried", mouth: "frown", look: [0.03, 0] }, // E10
  disgust: { eyes: "chevron", mouth: "o", cheeks: true }, // E11
  scream: { eyes: "open", mouth: "scream" }, // E12
  nervous: { eyes: "open", brows: "worried", mouth: "zigzag", sweat: true }, // E13
  grittedAngry: { eyes: "open", brows: "angry", mouth: "teethGrid" }, // E14
  happyArcs: { eyes: "arcs", mouth: "smileU", freckles: true }, // E15
  dotSmile: { eyes: "dots", mouth: "wideU", freckles: true }, // E16
  eyesClosedTalk: { eyes: "lines", mouth: "smallD" },
  mouthSmall: { eyes: "open", mouth: "o" },
  // story-beat additions: the feelings town stories actually turn on
  proud: { eyes: "open", brows: "raised", mouth: "smirk", look: [0, -0.02] },
  determined: { eyes: "open", brows: "angry", mouth: "dash" },
  relieved: { eyes: "arcs", brows: "raised", mouth: "smileU", freckles: true },
  embarrassed: { eyes: "dots", brows: "worried", mouth: "wavy", look: [0.05, 0.04], cheeks: true, sweat: true, freckles: true },
  suspicious: { eyes: "halfLid", brows: "oneArch", mouth: "dash", look: [0.05, 0] },
  lovestruck: { eyes: "arcs", brows: "raised", mouth: "bigD", cheeks: true, freckles: true },
  dizzy: { eyes: "chevron", brows: "confused", mouth: "zigzag", sweat: true },
  pleading: { eyes: "wide", brows: "sad", mouth: "smallO", look: [0, -0.03], tears: true },
};

/** The canonical 17 expressions every shot author picks from first (one per actor per shot, minimum).
 *  The full EXPRESSIONS table has more for special beats; aliases never count as separate faces. */
export const CANONICAL_EXPRESSIONS = [
  "happy", "laugh", "smug", "proud", "determined",
  "worried", "scared", "shocked", "hollowShock", "scream",
  "sad", "tear", "angry", "grittedAngry", "confused",
  "sleeping", "evilSmile",
] as const;

/** synonyms an author may write in shots.json; each maps to a canonical expression above (never a separate drawing) */
export const EXPRESSION_ALIASES: Record<string, string> = {
  joy: "happy", cheerful: "happy", smile: "happy",
  afraid: "scared", fear: "scared", terrified: "scared", panic: "scared",
  surprise: "shocked", surprised: "shocked",
  unhappy: "sad", crying: "tear", cry: "tear",
  mad: "angry", furious: "grittedAngry",
  puzzled: "confused",
  asleep: "sleeping", sleep: "sleeping",
  evil: "evilSmile", sinister: "evilSmile",
  neutral: "blank", calm: "dotSmile", laughing: "laugh",
  brave: "determined", resolved: "determined", shy: "embarrassed", blushing: "embarrassed",
  relieved: "relieved", phew: "relieved", wary: "suspicious", sideEye: "suspicious",
  inLove: "lovestruck", begging: "pleading", please: "pleading",
};
export const resolveExpression = (name: string): string => EXPRESSION_ALIASES[name] ?? name;
export const getExpression = (name: string): FaceSpec | undefined => EXPRESSIONS[resolveExpression(name)];

const INK = "#0b0b0b";

/** draw a face on a square canvas of side S (transparent background) */
export const drawFace = (g: CanvasRenderingContext2D, S: number, base: FaceSpec, opts: FaceOpts = {}) => {
  const spec: FaceSpec = { ...base };
  if (opts.mouth && !LOCKED_MOUTHS.includes(spec.mouth)) spec.mouth = opts.mouth;
  if (opts.blink && BLINKABLE.includes(spec.eyes)) spec.eyes = "lines";
  if (opts.look) spec.look = opts.look;
  if (opts.sweat !== undefined) spec.sweat = opts.sweat;
  if (opts.tears !== undefined) spec.tears = opts.tears;
  if (opts.freckles !== undefined) spec.freckles = opts.freckles;
  const P = (u: number) => u * S;
  // soft depth under the drawing: blush on the cheeks and a small nose shadow (round 3: faces read flat without them)
  for (const cx of [0.2, 0.8]) { const bl = g.createRadialGradient(P(cx), P(0.68), 0, P(cx), P(0.68), P(0.12)); bl.addColorStop(0, "rgba(232,96,96,0.30)"); bl.addColorStop(1, "rgba(232,96,96,0)"); g.fillStyle = bl; g.fillRect(P(cx - 0.13), P(0.55), P(0.26), P(0.26)); }
  if (spec.freckles) { // a dusting across the nose bridge and cheeks, under everything else; fixed pattern, same face every render
    g.fillStyle = "rgba(122,72,40,0.52)";
    const dots: [number, number, number][] = [
      [0.44, 0.615, 0.007], [0.475, 0.6, 0.008], [0.51, 0.605, 0.007], [0.545, 0.618, 0.008], [0.49, 0.63, 0.006],
      [0.3, 0.63, 0.008], [0.345, 0.655, 0.007], [0.275, 0.675, 0.006], [0.385, 0.64, 0.006], [0.325, 0.7, 0.006],
      [0.7, 0.63, 0.008], [0.655, 0.655, 0.007], [0.725, 0.675, 0.006], [0.615, 0.64, 0.006], [0.675, 0.7, 0.006],
    ];
    for (const [x, y, r] of dots) { g.beginPath(); g.arc(P(x), P(y), P(r), 0, Math.PI * 2); g.fill(); }
  }
  g.strokeStyle = "rgba(90,45,30,0.45)"; g.lineWidth = 0.02 * S; g.lineCap = "round"; g.beginPath(); g.moveTo(P(0.47), P(0.645)); g.quadraticCurveTo(P(0.5), P(0.67), P(0.53), P(0.645)); g.stroke();
  const lw = 0.03 * S; // bolder than the 0.022 first measured: thin lines vanished in medium and wide shots
  g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = lw; g.strokeStyle = INK; g.fillStyle = INK;
  const ex = [0.33, 0.67], ey = 0.44, er = 0.128;
  const [lx, ly] = spec.look ?? [0, 0];
  const line = (pts: [number, number][]) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(P(x), P(y)) : g.moveTo(P(x), P(y)))); g.stroke(); };

  ex.forEach((cx, i) => {
    const side = i === 0 ? -1 : 1; // -1 = viewer's left eye
    switch (spec.eyes) {
      case "open":
        g.fillStyle=INK;g.beginPath();g.ellipse(P(cx+lx),P(ey+ly+.032),P(.056),P(.096),.06*side,0,Math.PI*2);g.fill();
        g.fillStyle="#fff";g.beginPath();g.arc(P(cx+lx-.012),P(ey+ly-.009),P(.014),0,Math.PI*2);g.fill();
        g.fillStyle=INK;
        break;
      case "hollow":
        g.fillStyle = INK; g.beginPath(); g.arc(P(cx), P(ey), P(0.16), 0, Math.PI * 2); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(P(cx + 0.02), P(ey - 0.02), P(0.025), 0, Math.PI * 2); g.fill(); g.fillStyle = INK;
        break;
      case "halfLid":
        g.fillStyle = "#fff"; g.beginPath(); g.arc(P(cx), P(ey), P(er), -0.05 * Math.PI, 1.05 * Math.PI); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = INK; g.beginPath(); g.arc(P(cx + lx), P(ey + 0.04), P(0.042), 0, Math.PI * 2); g.fill();
        break;
      case "closedWavy":
        g.beginPath(); g.moveTo(P(cx - 0.1), P(ey)); g.quadraticCurveTo(P(cx - 0.04), P(ey - 0.05), P(cx), P(ey - 0.015));
        g.quadraticCurveTo(P(cx + 0.05), P(ey + 0.02), P(cx + 0.1), P(ey + 0.02 * -side)); g.stroke();
        break;
      case "lines":
        g.beginPath(); g.moveTo(P(cx - 0.08), P(ey)); g.quadraticCurveTo(P(cx), P(ey + 0.012), P(cx + 0.08), P(ey - 0.004)); g.stroke();
        break;
      case "arcs":
        g.beginPath(); g.moveTo(P(cx - 0.1), P(ey + 0.03)); g.quadraticCurveTo(P(cx), P(ey - 0.1), P(cx + 0.1), P(ey + 0.03)); g.stroke();
        break;
      case "chevron": // viewer's left eye is "<", right eye is ">"  (points outward)
        g.strokeStyle = "#3a1f14";
        line([[cx - side * 0.08, ey - 0.07], [cx + side * 0.09, ey], [cx - side * 0.08, ey + 0.07]]);
        g.strokeStyle = INK;
        break;
      case "dots":
        g.beginPath(); g.ellipse(P(cx), P(ey), P(0.034), P(0.052), 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(P(cx - 0.01), P(ey - 0.02), P(0.011), 0, Math.PI * 2); g.fill(); g.fillStyle = INK;
        break;
      case "wide": // white showing all round a small pupil: scared / shocked
        g.fillStyle = "#fff"; g.beginPath(); g.ellipse(P(cx), P(ey), P(0.105), P(0.125), 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = INK; g.beginPath(); g.ellipse(P(cx + lx), P(ey + ly), P(0.034), P(0.045), 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(P(cx + lx - 0.01), P(ey + ly - 0.018), P(0.011), 0, Math.PI * 2); g.fill(); g.fillStyle = INK;
        break;
    }
    g.lineWidth = lw * 1.35;
    switch (spec.brows) {
      case "angry": line([[cx + side * 0.12, ey - er - 0.07], [cx - side * 0.09, ey - er + 0.035]]); break;
      case "worried": line([[cx + side * 0.11, ey - er - 0.005], [cx - side * 0.07, ey - er - 0.07]]); break;
      case "oneArch":
        if (i === 1) { g.beginPath(); g.moveTo(P(cx - 0.09), P(ey - er - 0.05)); g.quadraticCurveTo(P(cx), P(ey - er - 0.13), P(cx + 0.09), P(ey - er - 0.06)); g.stroke(); }
        break;
      case "raised": // both brows high arcs
        g.beginPath(); g.moveTo(P(cx - 0.1), P(ey - er - 0.045)); g.quadraticCurveTo(P(cx), P(ey - er - 0.135), P(cx + 0.1), P(ey - er - 0.045)); g.stroke();
        break;
      case "sad": // inner ends up high, outer ends drooping (steeper than worried)
        line([[cx + side * 0.11, ey - er + 0.02], [cx - side * 0.08, ey - er - 0.1]]);
        break;
      case "confused": // viewer's left brow raised, right brow flat and low
        if (i === 0) { g.beginPath(); g.moveTo(P(cx - 0.1), P(ey - er - 0.05)); g.quadraticCurveTo(P(cx), P(ey - er - 0.14), P(cx + 0.1), P(ey - er - 0.05)); g.stroke(); }
        else line([[cx - 0.1, ey - er - 0.01], [cx + 0.1, ey - er - 0.025]]);
        break;
      case "flat": // low straight brows: sleeping / tired
        line([[cx - 0.09, ey - er - 0.015], [cx + 0.09, ey - er - 0.015]]);
        break;
      case "evil": // angry slant, but arched up at the outer end like a villain
        g.beginPath(); g.moveTo(P(cx + side * 0.13), P(ey - er - 0.11));
        g.quadraticCurveTo(P(cx + side * 0.02), P(ey - er - 0.045), P(cx - side * 0.09), P(ey - er + 0.045)); g.stroke();
        break;
    }
    g.lineWidth = lw;
  });

  if (spec.tears) { // glossy streak from under each eye down the cheek, droplet gathering at the end; any eye type
    for (const cx of ex) {
      g.fillStyle = "rgba(117,206,254,0.88)"; g.beginPath();
      g.moveTo(P(cx - 0.024), P(0.545));
      g.quadraticCurveTo(P(cx - 0.03), P(0.68), P(cx - 0.016), P(0.79));
      g.quadraticCurveTo(P(cx), P(0.83), P(cx + 0.016), P(0.79));
      g.quadraticCurveTo(P(cx + 0.03), P(0.68), P(cx + 0.024), P(0.545));
      g.quadraticCurveTo(P(cx), P(0.525), P(cx - 0.024), P(0.545));
      g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,0.75)"; g.beginPath();
      g.ellipse(P(cx - 0.009), P(0.66), P(0.006), P(0.055), 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = INK;
  }

  const mx = 0.5, my = 0.85;
  const openD = (w: number, h: number) => {
    g.fillStyle = INK; g.beginPath(); g.moveTo(P(mx - w / 2), P(my - h / 2));
    g.lineTo(P(mx + w / 2), P(my - h / 2));
    g.quadraticCurveTo(P(mx + w / 2), P(my + h * 0.75), P(mx), P(my + h * 0.62));
    g.quadraticCurveTo(P(mx - w / 2), P(my + h * 0.75), P(mx - w / 2), P(my - h / 2)); g.closePath(); g.fill(); g.stroke();
    g.save(); g.clip();
    g.fillStyle = "#fff"; g.fillRect(P(mx - w / 2), P(my - h / 2), P(w), P(h * 0.33));
    g.fillStyle = "#e88aa0"; g.beginPath(); g.ellipse(P(mx), P(my + h * 0.62), P(w * 0.3), P(h * 0.3), 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.fillStyle = INK;
  };
  switch (spec.mouth) {
    case "smallD": openD(0.24, 0.14); break;
    case "bigD": openD(0.38, 0.22); break;
    case "frown": g.beginPath(); g.moveTo(P(mx - 0.08), P(my + 0.03)); g.quadraticCurveTo(P(mx), P(my - 0.05), P(mx + 0.08), P(my + 0.03)); g.stroke(); break;
    case "dash": line([[mx - 0.05, my], [mx + 0.05, my]]); break;
    case "wavy": g.beginPath(); g.moveTo(P(mx), P(my)); g.quadraticCurveTo(P(mx + 0.03), P(my - 0.02), P(mx + 0.05), P(my)); g.quadraticCurveTo(P(mx + 0.08), P(my + 0.02), P(mx + 0.1), P(my)); g.stroke(); break;
    case "smirk": g.beginPath(); g.moveTo(P(mx - 0.07), P(my + 0.01)); g.quadraticCurveTo(P(mx + 0.02), P(my + 0.04), P(mx + 0.09), P(my - 0.035)); g.stroke(); break;
    case "grit":
      g.fillStyle = "#fff"; g.beginPath(); g.roundRect(P(mx - 0.07), P(my - 0.035), P(0.14), P(0.07), P(0.02)); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(P(mx - 0.06), P(my)); g.quadraticCurveTo(P(mx - 0.02), P(my - 0.015), P(mx + 0.02), P(my + 0.005)); g.quadraticCurveTo(P(mx + 0.045), P(my + 0.012), P(mx + 0.06), P(my)); g.stroke();
      g.fillStyle = INK; break;
    case "teethGrid":
      g.fillStyle = "#fff"; g.beginPath(); g.roundRect(P(mx - 0.1), P(my - 0.05), P(0.2), P(0.1), P(0.025)); g.fill(); g.stroke();
      line([[mx - 0.1, my], [mx + 0.1, my]]);
      for (let k = -1.5; k <= 1.5; k++) line([[mx + k * 0.04, my - 0.05], [mx + k * 0.04, my + 0.05]]);
      g.fillStyle = INK; break;
    case "zigzag": line([[mx - 0.06, my], [mx - 0.03, my - 0.025], [mx, my + 0.015], [mx + 0.03, my - 0.025], [mx + 0.06, my]]); break;
    case "smileU": g.beginPath(); g.moveTo(P(mx - 0.07), P(my - 0.02)); g.quadraticCurveTo(P(mx), P(my + 0.06), P(mx + 0.07), P(my - 0.02)); g.stroke(); break;
    case "wideU": g.beginPath(); g.moveTo(P(mx - 0.12), P(my - 0.03)); g.quadraticCurveTo(P(mx), P(my + 0.09), P(mx + 0.12), P(my - 0.03)); g.stroke(); break;
    case "o": g.beginPath(); g.ellipse(P(mx), P(my), P(0.045), P(0.055), 0, 0, Math.PI * 2); g.fill(); g.fillStyle = "#e88aa0"; g.beginPath(); g.ellipse(P(mx), P(my + 0.02), P(0.025), P(0.022), 0, 0, Math.PI * 2); g.fill(); g.fillStyle = INK; break;
    case "closed": // lips pressed together (m/b/p): a short line with a slight downward bow
      g.beginPath(); g.moveTo(P(mx - 0.055), P(my - 0.005)); g.quadraticCurveTo(P(mx), P(my + 0.018), P(mx + 0.055), P(my - 0.005)); g.stroke(); break;
    case "smallO": // tight round lips (w, oo, ou): smaller and rounder than "o"
      g.beginPath(); g.ellipse(P(mx), P(my), P(0.032), P(0.038), 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e88aa0"; g.beginPath(); g.ellipse(P(mx), P(my + 0.014), P(0.017), P(0.015), 0, 0, Math.PI * 2); g.fill(); g.fillStyle = INK; break;
    case "ee": // wide flat teeth slit (ee, s, z, f): teeth showing, mouth barely open
      g.fillStyle = "#fff"; g.beginPath(); g.roundRect(P(mx - 0.11), P(my - 0.028), P(0.22), P(0.056), P(0.026)); g.fill(); g.stroke();
      line([[mx - 0.105, my], [mx + 0.105, my]]);
      for (let k = -2; k <= 2; k++) line([[mx + k * 0.04, my - 0.026], [mx + k * 0.04, my + 0.026]]);
      g.fillStyle = INK; break;
    case "evilGrin": { // wide asymmetric grin, one corner pulled higher, teeth showing
      g.fillStyle = "#fff"; g.beginPath();
      g.moveTo(P(mx - 0.13), P(my - 0.01));
      g.quadraticCurveTo(P(mx + 0.02), P(my + 0.075), P(mx + 0.145), P(my - 0.055));
      g.quadraticCurveTo(P(mx + 0.02), P(my + 0.005), P(mx - 0.13), P(my - 0.01));
      g.closePath(); g.fill(); g.stroke();
      for (let k = -2; k <= 2; k++) line([[mx + k * 0.045, my - 0.012 + Math.abs(k) * -0.004], [mx + k * 0.045, my + 0.032 - Math.abs(k) * 0.008]]);
      g.fillStyle = INK; break;
    }
    case "scream": {
      const w = 0.5, h = 0.42, y0 = my - 0.22;
      g.fillStyle = INK; g.beginPath(); g.moveTo(P(mx - w * 0.36), P(y0)); g.lineTo(P(mx + w * 0.36), P(y0));
      g.quadraticCurveTo(P(mx + w * 0.56), P(y0 + h * 0.5), P(mx + w / 2), P(y0 + h)); g.lineTo(P(mx - w / 2), P(y0 + h));
      g.quadraticCurveTo(P(mx - w * 0.56), P(y0 + h * 0.5), P(mx - w * 0.36), P(y0)); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#e88aa0"; g.beginPath(); g.ellipse(P(mx), P(y0 + h * 0.86), P(w * 0.24), P(h * 0.16), 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff";
      for (let k = -2; k <= 2; k++) {
        g.fillRect(P(mx + k * 0.062 - 0.026), P(y0 + 0.012), P(0.052), P(0.06));
        g.fillRect(P(mx + k * 0.078 - 0.03), P(y0 + h - 0.062), P(0.06), P(0.05));
      }
      g.fillStyle = INK; break;
    }
  }
  if (spec.cheeks) {
    g.beginPath(); g.arc(P(0.3), P(0.8), P(0.035), Math.PI * 0.6, Math.PI * 1.4); g.stroke();
    g.beginPath(); g.arc(P(0.7), P(0.8), P(0.035), -Math.PI * 0.4, Math.PI * 0.4); g.stroke();
  }
  if (spec.sweat) { // drops flying off both temples plus a bead on the forehead, each with a highlight
    const drop = (x: number, y: number, s: number, tilt: number) => {
      g.save(); g.translate(P(x), P(y)); g.rotate(tilt);
      g.fillStyle = "#75cefe"; g.beginPath();
      g.moveTo(0, P(-0.085 * s)); g.quadraticCurveTo(P(0.04 * s), P(0.005 * s), P(0.025 * s), P(0.05 * s));
      g.quadraticCurveTo(0, P(0.085 * s), P(-0.025 * s), P(0.05 * s));
      g.quadraticCurveTo(P(-0.04 * s), P(0.005 * s), 0, P(-0.085 * s));
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.8)"; g.beginPath();
      g.ellipse(P(-0.011 * s), P(0.032 * s), P(0.007 * s), P(0.013 * s), -0.4, 0, Math.PI * 2); g.fill();
      g.restore();
    };
    drop(0.875, 0.285, 1, 0.35);   // big drop off the viewer's right temple
    drop(0.125, 0.315, 0.72, -0.4); // smaller one off the left
    drop(0.585, 0.155, 0.55, 0.15); // bead forming on the forehead
    g.fillStyle = INK;
  }
  if (spec.zzz) { // three rising Z strokes at the viewer's right of the head
    g.strokeStyle = INK; g.lineWidth = lw * 0.9;
    const zed = (x: number, y: number, s: number) => line([[x, y], [x + s, y], [x, y + s], [x + s, y + s]]);
    zed(0.79, 0.3, 0.055); zed(0.845, 0.205, 0.075); zed(0.9, 0.09, 0.095);
    g.lineWidth = lw;
  }
};

// ---- lip sync ---------------------------------------------------------------------------------------------
// A word's mouth is picked from its spelling, phoneme-ish: the word is split into sound chunks (digraphs
// first: sh/ch/th/oo/ee...), each chunk maps to a mouth shape, and the frame's position inside the word
// selects the chunk. Amplitude scales how wide open vowels get. Everything is a pure function of the inputs.
/** one spoken word on the shot timeline (local frames, f1 exclusive); amp 0..1 = how loud/emphatic, default estimated */
export type TalkWord = { f0: number; f1: number; word?: string; amp?: number };
/** mouth shape for a frame plus how open it is (0..1), so the head can nod with the voice */
export type TalkState = { mouth: Mouth; open: number };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** deterministic 0..1 hash of an integer (same seed, same mouths, every render) */
const hash = (n: number) => { let h = (n | 0) * 0x9e3779b1; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

type Viseme = "closed" | "teeth" | "round" | "o" | "wide" | "mid";
const DIGRAPHS: Record<string, Viseme> = {
  sh: "teeth", ch: "teeth", th: "teeth", ph: "teeth", wh: "round",
  oo: "round", ou: "round", ow: "o", oa: "o", oi: "o", oy: "o",
  ee: "teeth", ea: "teeth", ie: "teeth", ai: "wide", ay: "wide", ey: "wide", au: "o", aw: "o", ue: "round", ui: "round",
};
const LETTER: Record<string, Viseme> = {
  m: "closed", b: "closed", p: "closed",
  f: "teeth", v: "teeth", s: "teeth", z: "teeth", c: "teeth", x: "teeth", j: "teeth", i: "teeth", y: "teeth",
  w: "round", u: "round", q: "round",
  o: "o",
  a: "wide",
  e: "mid", t: "mid", d: "mid", n: "mid", l: "mid", r: "mid", k: "mid", g: "mid", h: "mid",
};
/** split a word into viseme chunks; silent trailing "e" and doubled letters collapse so chunks track sounds, not letters */
export const wordVisemes = (word: string): Viseme[] => {
  const w = word.toLowerCase().replace(/[^a-z]/g, "").replace(/([^aeiou])e$/, "$1");
  const out: Viseme[] = [];
  for (let i = 0; i < w.length;) {
    const two = w.slice(i, i + 2);
    if (DIGRAPHS[two]) { if (out[out.length - 1] !== DIGRAPHS[two]) out.push(DIGRAPHS[two]); i += 2; continue; }
    const v = LETTER[w[i]];
    if (v && out[out.length - 1] !== v) out.push(v); // "hello" -> mid,mid,round-ish without stuttering on ll
    i += 1;
  }
  return out.length ? out : ["mid"];
};
const OPENNESS: Record<Viseme, number> = { closed: 0, teeth: 0.25, round: 0.45, o: 0.7, mid: 0.55, wide: 1 };
const visemeMouth = (v: Viseme, amp: number): Mouth => {
  switch (v) {
    case "closed": return "closed";
    case "teeth": return "ee";
    case "round": return amp > 0.85 ? "o" : "smallO";
    case "o": return amp < 0.25 ? "smallO" : "o";
    case "wide": return amp < 0.3 ? "smallD" : "bigD";
    case "mid": return amp > 0.8 ? "bigD" : amp < 0.2 ? "dash" : "smallD";
  }
};
/** default loudness when amp is not authored: shouted words (!) and open vowels read louder */
const estimateAmp = (word?: string) => {
  if (!word) return 0.55;
  const w = word.toLowerCase();
  let a = 0.45 + 0.12 * (w.match(/[ao]/g)?.length ?? 0) + (word.includes("!") ? 0.3 : 0) + (word === word.toUpperCase() && /[A-Z]/.test(word) ? 0.25 : 0);
  return clamp01(a);
};

/**
 * Mouth for local frame `k` inside one spoken word. `u` runs 0..1 across the word: the viseme chunk under
 * `u` shows, scaled by an open-close envelope so the mouth eases in and shuts at the end of the word
 * (a word ending in m/b/p stays shut; other words close to "closed" on their last frame if long enough).
 */
export const talkWordState = (tw: TalkWord, k: number): TalkState => {
  const span = Math.max(1, tw.f1 - tw.f0), u = clamp01((k - tw.f0) / span);
  const amp = clamp01(tw.amp ?? estimateAmp(tw.word));
  if (!tw.word) return talkRangeState(tw.f0, tw.f1, k, amp);
  const chunks = wordVisemes(tw.word);
  // consonant chunks pass quicker than vowels, so "stop" doesn't sit on the s for a third of the word
  const weight = (c: Viseme) => (c === "wide" || c === "o" ? 1 : c === "round" ? 0.8 : 0.55);
  let acc = u * chunks.reduce((sum, c) => sum + weight(c), 0), v = chunks[chunks.length - 1];
  for (const c of chunks) { if (acc < weight(c)) { v = c; break; } acc -= weight(c); }
  const env = Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * u)); // quick open, shut by the word's end
  const open = clamp01(OPENNESS[v] * (0.35 + 0.65 * amp) * (0.45 + 0.55 * env));
  if (v !== "closed" && span >= 5 && k >= tw.f1 - 1) return { mouth: "closed", open: 0 };
  return { mouth: visemeMouth(v, amp * (0.5 + 0.5 * env)), open };
};

/**
 * Fallback for a bare talk range [f0, f1) with no word timings: the range is chopped into pseudo-words
 * (4-8 frames, seeded by f0 so renders agree) separated by 1-2 shut frames, each pseudo-word opening
 * small -> wide -> shut with its own vowel shape. Never a constant cycle, never open through a pause.
 */
export const talkRangeState = (f0: number, f1: number, k: number, amp = 0.55): TalkState => {
  let t = f0, seed = Math.round(f0) * 131 + Math.round(f1 - f0);
  while (t < f1) {
    const len = 4 + Math.floor(hash(seed) * 5), gap = 1 + Math.floor(hash(seed + 7) * 2);
    const end = Math.min(f1, t + len);
    if (k >= t && k < end) {
      const u = (k - t) / Math.max(1, end - t), vowel = (["wide", "wide", "o", "mid", "round"] as Viseme[])[Math.floor(hash(seed + 13) * 5)];
      amp = clamp01(amp * (0.65 + hash(seed + 21) * 0.9)); // each pseudo-word has its own loudness
      if (k === t) return { mouth: visemeMouth("mid", amp * 0.6), open: 0.3 * amp };
      if (k >= end - 1 && end - t >= 4) return { mouth: "closed", open: 0 };
      const env = Math.sin(Math.PI * u);
      return { mouth: visemeMouth(vowel, amp * (0.45 + 0.55 * env)), open: clamp01(OPENNESS[vowel] * amp * (0.4 + 0.6 * env)) };
    }
    if (k >= end && k < Math.min(f1, end + gap)) return { mouth: "closed", open: 0 };
    t = end + gap; seed += 31;
  }
  return { mouth: "closed", open: 0 };
};
