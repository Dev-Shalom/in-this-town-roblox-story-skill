# Proof-Sheet QA, Look Rules and Fix Vocabulary
Original directing discipline for this studio. Run it on every storyboard contact sheet, approve-or-fix
each frame, before any draft render. Automated first pass: `npx tsx scripts/direction-check.ts projects/<name> --strict`.

## The 17 canonical expressions
Every actor, every shot, declares an expression from this list first (aliases and special faces exist,
but these 17 are the directing vocabulary): happy, laugh, smug, proud, determined, worried, scared,
shocked, hollowShock, scream, sad, tear, angry, grittedAngry, confused, sleeping, evilSmile.
Swap the expression on the exact word the feeling changes. A face held frozen through a long shot is
a defect, not a style. Lip sync moves the mouth; the expression carries the feeling.

## Look rules (anti-flat)
- Day exteriors default to **TOWN_GOLDEN** (low warm sun, long shadows, saturated colour). TOWN_DAY is
  for bright morning scenes only. A washed-out day frame is fixed by golden light first, not by adding props.
- **TOWN_DUSK** for golden-hour turning points; lamps and lit windows start to bloom.
- **TOWN_NIGHT / TOWN_RAIN**: every face needs a practical near it (street lamp, lit window, glowing sign).
  A dark face is a lighting bug, never "mood".
- **INTERIOR_WARM** for rooms; keep the end wall readable, practicals blooming softly.
- Closer camera beats more decoration: if a frame reads cheap, move the camera in before dressing more.
- Three depth layers minimum: a foreground edge, the dressed midground where the action lives, and a
  living background. Blank backdrop is a failed frame.

## Town set-dressing checklist (per place, per shot)
Declare `dressing: {foreground, midground, background, premiseProp, sign}` in the shot.
- **Premise prop**: the object the spoken line is about, visible that second, in the right hands.
  It is a clue, not decoration; plant it before the twist needs it.
- **Sign**: names the place or the rule (route board, school motto, ward number, shop name).
  Must read at phone size, never cropped, reversed or hidden behind an actor.
- **Layers**: foreground edge for depth, midground action, background daily life (extras walking,
  sweeping, chatting, arriving) that reacts when the impossible thing happens.
- **Continuity**: cast design, clothing, height, screen direction and prop ownership locked across cuts.

## Camera vocabulary (declare `camera.move` per shot)
- `closeUp` face fills frame, for the hook reaction and the twist line.
- `lowAngle` camera below eye line looking up, for power, threat, the driver, the mayor.
- `drone` high wide reveal, for "the whole town changed" beats. Use rarely, it spends scale.
- `tracking` camera travels with the actor; the town moves behind them.
- `pushIn` slow creep toward the face as dread builds. `pullBack` reveal what was outside frame.
- `whip` fast pan into the shot on a gasp or the triple sound.
- `locked` still frame, action moves; best for knock-knock and sleeping beats.
No two consecutive shots share move + distance. direction-check verifies declared intent roughly
matches the actual keys (a declared closeUp from 22 studs away gets flagged).

## Proof-sheet QA checklist (every frame)
- [ ] **Wrong face** — expression matches the line that second
- [ ] **Flat/cheap** — golden/dusk look, closer camera, more background layers
- [ ] **Dark faces** — practical light near every face at night/in rain
- [ ] **Camera behind head** — no cropped heads, no actor turned away from the action
- [ ] **Missing props** — the named object is visible, correct owner
- [ ] **Background depth** — three layers, living extras, no blank space
- [ ] **Sign readability** — premise signs legible at phone size
- [ ] **Caption sync** — caption word = spoken word on the cut frame, keyword yellow
- [ ] **Continuity** — design, clothing, height, direction, props locked

## Fix vocabulary (say it this way, fix is one direction change)
- "Shot N wrong face" → swap expression on the beat word
- "Shot N flat" → TOWN_GOLDEN/TOWN_DUSK + camera closer + background layer
- "Shot N dark face" → add/declare a practical near the face
- "Shot N camera behind head" → reposition keys to the action side
- "Shot N missing prop" → premiseProp into frame, right hands
- "Shot N blank background" → dress midground/background, add living extras
- "Shot N sign unreadable" → bigger sign, face camera, clear the actor from it
- "Shot N caption late" → re-align voice, caption switches on word onset

## Persistent style loop
Every accepted fix is written into `MY-STYLE.md` (studio root) as a dated rule with the shot that
taught it. Read MY-STYLE.md before directing a new story. A correction made twice is a system bug.

## Voice-first workflow + stakes test
1. **Stakes test before script**: one sentence, "If [name] fails, [named person/place] loses [concrete
   thing] by [deadline]." If the sentence is vague, the story is not ready.
2. Script + curiosity loop map (partial answer opens bigger question every 5-8s).
3. **Voice first**: record/generate the approved voice, align word timings, then direct shots to the
   words. Cuts and caption switches land on word onsets; faces swap on beat words; lip sync is
   word-timed. Re-recording the voice means re-aligning before any re-render.
4. Shot plan with declared expression, camera.move and dressing per shot.
5. `direction-check --strict`, then proof sheet, QA checklist above, approve-or-fix.
6. Draft, then final on GPU. Fixes return to the stage that caused them.
