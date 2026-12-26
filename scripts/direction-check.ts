// Direction check: catches flat, faceless, undressed shots BEFORE the storyboard render.
//   npx tsx scripts/direction-check.ts projects/<name> [--strict]
// Reads projects/<name>/final.json (built shots). Errors fail the check; warnings advise.
// --strict also fails on warnings (use it for new stories; legacy projects may warn).
//
// What it enforces (the adopted directing discipline):
//  - every actor in every shot declares an expression, and it is a real face name
//  - no actor keeps one frozen face through a long shot (swap on the beat word)
//  - every shot declares camera.move, and consecutive shots vary move/distance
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
let prevMove = "", prevSize = "";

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

for (const e of errors) console.error(`ERROR  ${e}`);
for (const w of warnings) console.warn(`warn   ${w}`);
console.log(`direction-check: ${shots.length} shots, ${errors.length} errors, ${warnings.length} warnings${strict ? " (strict)" : ""}`);
process.exit(errors.length || (strict && warnings.length) ? 1 : 0);
