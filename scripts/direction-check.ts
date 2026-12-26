// Direction check: catches flat, faceless, undressed shots BEFORE the storyboard render.
//   npx tsx scripts/direction-check.ts projects/<name> [--strict]
// Reads projects/<name>/final.json (built shots). Errors fail the check; warnings advise.
// --strict also fails on warnings (use it for new stories; legacy projects may warn).
//
// What it enforces (the adopted directing discipline):
//  - every actor in every shot declares an expression, and it is a real face name
//  - no actor keeps one frozen face through a long shot (swap on the beat word)
//  - every shot declares camera.move, and consecutive shots vary move/distance
//  - close/low camera discipline: dialogue and emotional-face shots are never wide (the face must
//    read at phone size), never two wide shots in a row, and never a high angle on an emotional beat.
//    Distances are FOV-normalised to the studio default 55deg, measured at the CLOSEST camera key,
//    so a pushIn that ends close passes and a pullBack that starts close but ends wide still flags
//    if it never gets close enough while the line/face plays. Thresholds (studs, FOV-normalised):
//    wide = closest key >= 16, dialogue must reach <= 14, emotional face must reach <= 12,
//    high angle = camera stays > 12deg above the target for the whole shot.
//  - every shot declares set dressing layers + the premise prop that must read
//  - look is a known preset; night/rain shots keep a practical-light plan (dressing sign/prop)
// Fix vocabulary is printed with each problem so the fix is a one-line direction change.
import fs from "node:fs";
import path from "node:path";
import { CANONICAL_EXPRESSIONS, EXPRESSIONS, resolveExpression } from "../src/engine/avatar/faces";

const dir = process.argv[2];
const strict = process.argv.includes("--strict");
if (!dir) { console.error("usage: npx tsx scripts/direction-check.ts projects/<name> [--strict]"); process.exit(2); }
const fin = JSON.parse(fs.readFileSync(path.join(dir, "final.json"), "utf8"));
const shots: any[] = fin.shots.shots;
const KNOWN_LOOKS = ["TOWN_DAY", "TOWN_GOLDEN", "TOWN_DUSK", "TOWN_NIGHT", "TOWN_RAIN", "INTERIOR_WARM"];
const errors: string[] = [], warnings: string[] = [];
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let prevMove = "", prevSize = "", prevWide = false, wideCount = 0;
// faces whose feeling IS the beat: they must read, and the camera must not look down on them
const EMOTIONAL = new Set(["scared", "shocked", "hollowShock", "scream", "sad", "tear",
  "angry", "grittedAngry", "worried", "pleading", "embarrassed", "suspicious"]);

shots.forEach((s, i) => {
  const tag = `shot ${i + 1} (${s.id})`;
  if (!KNOWN_LOOKS.includes(s.look) && !/^[A-Z_]+$/.test(s.look ?? ""))
    warnings.push(`${tag}: look "${s.look}" is not a town preset (${KNOWN_LOOKS.join(", ")}). Fix: pick the look that matches the story time; flat day -> TOWN_GOLDEN.`);
  if ((s.look === "TOWN_NIGHT" || s.look === "TOWN_RAIN") && !s.dressing?.sign && !s.dressing?.premiseProp)
    warnings.push(`${tag}: ${s.look} with no declared sign/premise prop. Fix: name the practical light source (lamp, lit window, sign) so faces do not go dark.`);

  for (const a of s.actors ?? []) {
    const faces = a.faces ?? [];
    if (!faces.length)
      errors.push(`${tag}: ${a.character} has NO expression declared. Fix: add faces:[{f:0,v:"<one of the canonical 17: ${CANONICAL_EXPRESSIONS.join(", ")}>"}] and swap on the beat word.`);
    for (const f of faces)
      if (!EXPRESSIONS[resolveExpression(f.v)])
        errors.push(`${tag}: ${a.character} face "${f.v}" is not a known expression. Fix: use a canonical name or a listed alias.`);
    if (faces.length === 1 && s.frames > 75)
      warnings.push(`${tag}: ${a.character} holds "${faces[0].v}" for ${(s.frames / 30).toFixed(1)}s. Fix: swap expression on the word the feeling changes (wrong-face check).`);
    if ((a.talkWords?.length || a.talk?.length) && faces.length && ["sleeping", "deadpan"].includes(resolveExpression(faces[0].v)))
      warnings.push(`${tag}: ${a.character} speaks with a "${faces[0].v}" face. Fix: talking needs a live expression; lip sync moves the mouth, not the feeling.`);
  }

  const move = s.camera?.move;
  const k = s.camera?.keys ?? [];
  const d0 = k.length ? dist(k[0].pos, k[0].target) : 0;
  const size = d0 < 8 ? "close" : d0 < 16 ? "medium" : "wide";
  // close/low discipline, judged at the closest key and normalised for FOV (55deg = studio default):
  // a wider lens at the same distance makes the face smaller, so it counts as farther away.
  const fovK = Math.tan(((s.camera?.fov ?? 55) * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360);
  const dClose = k.length ? Math.min(...k.map((key: any) => dist(key.pos, key.target))) * fovK : 0;
  const isWide = k.length > 0 && dClose >= 16;
  if (isWide) wideCount++;
  const speakers = (s.actors ?? []).filter((a: any) => a.talkWords?.length || a.talk?.length);
  const emotional = (s.actors ?? []).flatMap((a: any) =>
    (a.faces ?? []).filter((f: any) => EMOTIONAL.has(resolveExpression(f.v)))
      .map((f: any) => `${a.character} "${resolveExpression(f.v)}"`));
  if (k.length && speakers.length && dClose > 14)
    warnings.push(`${tag}: wide dialogue shot — ${speakers.map((a: any) => a.character).join(", ")} speak(s) but the camera never gets closer than ${dClose.toFixed(0)} studs (FOV-normalised), so mouths/faces will not read. Fix: cut to closeUp or lowAngle reaching <=10-12 studs for the line; keep wide for a silent establishing/drone reveal only.`);
  else if (k.length && emotional.length && dClose > 12)
    warnings.push(`${tag}: wide face shot — emotional beat (${[...new Set(emotional)].join(", ")}) plays from ${dClose.toFixed(0)} studs away, too far to read the expression. Fix: pushIn/closeUp to <=12 studs on the beat word, or split the wide into a silent establish + a close reaction.`);
  if (isWide && prevWide)
    warnings.push(`${tag}: consecutive wide shots (closest key ${dClose.toFixed(0)} studs, previous shot also wide). Fix: insert a closeUp/lowAngle reaction between wides; two wides in a row reads flat and loses the faces.`);
  prevWide = isWide;
  if (k.length && emotional.length) {
    // elevation of the camera above its target, per key; flagged only if it stays high all shot,
    // so a deliberate high-to-low move into the beat still passes.
    const elev = k.map((key: any) => Math.atan2(key.pos[1] - key.target[1],
      Math.hypot(key.pos[0] - key.target[0], key.pos[2] - key.target[2])) * 180 / Math.PI);
    const minElev = Math.min(...elev);
    if (minElev > 12)
      warnings.push(`${tag}: high angle on an emotional beat (${[...new Set(emotional)].join(", ")}) — camera stays ${minElev.toFixed(0)}deg+ above the target all shot, looking down on the feeling. Fix: drop to eye line or below (lowAngle, camera at/under target height) so the face carries the beat.`);
  }
  if (!move)
    warnings.push(`${tag}: no camera.move declared. Fix: declare intent (closeUp, lowAngle, drone, tracking, pushIn, pullBack, whip, locked) so the proof sheet can judge it.`);
  if (move === "closeUp" && d0 >= 10)
    warnings.push(`${tag}: declared closeUp but camera is ${d0.toFixed(0)} studs away. Fix: move closer, the face must fill the frame (anti-flat rule).`);
  if (move === "lowAngle" && k.length && k[0].pos[1] > k[0].target[1] + 0.5)
    warnings.push(`${tag}: declared lowAngle but camera sits above the target. Fix: drop camera below eye line, look up.`);
  if (move === "drone" && k.length && k[0].pos[1] < k[0].target[1] + 8)
    warnings.push(`${tag}: declared drone but camera is not high. Fix: raise it for the reveal, or rename the move.`);
  if (move && move === prevMove && size === prevSize)
    warnings.push(`${tag}: same camera move + distance as previous shot (${move}/${size}). Fix: vary one of them; repeated composition reads flat.`);
  prevMove = move ?? ""; prevSize = size;

  const d = s.dressing;
  if (!d)
    warnings.push(`${tag}: no set dressing declared. Fix: name foreground / midground / background layers + premiseProp (the clue object that must read).`);
  else {
    const layers = [d.foreground, d.midground, d.background].filter(Boolean).length;
    if (layers < 2) warnings.push(`${tag}: only ${layers} dressing layer(s) declared. Fix: add depth, a foreground edge and a dressed background, never a blank backdrop.`);
    if (!d.premiseProp) warnings.push(`${tag}: no premiseProp declared. Fix: name the object the line is about; it must be visible that second.`);
  }
});

if (shots.length >= 4 && wideCount > shots.length / 2)
  warnings.push(`sequence: ${wideCount}/${shots.length} shots are wide (closest key >=16 studs). Fix: re-direct at least half the cuts as closeUp/lowAngle/medium reactions; wide is for establishing and reveals, faces carry the story.`);

for (const e of errors) console.error(`ERROR  ${e}`);
for (const w of warnings) console.warn(`warn   ${w}`);
console.log(`direction-check: ${shots.length} shots, ${errors.length} errors, ${warnings.length} warnings${strict ? " (strict)" : ""}`);
process.exit(errors.length || (strict && warnings.length) ? 1 : 0);
