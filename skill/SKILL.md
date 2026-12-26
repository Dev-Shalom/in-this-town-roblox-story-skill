---
name: roblox-animation
description: Use Roblox Animation Skill to create original Roblox-style animated shorts from a prompt or script. Produce 3D shots, narration, word captions, recorded effects, and a checked vertical MP4 using Three.js and Remotion. Supports explicit Microsoft Edge TTS, supplied voice tracks and silent storyboard previews.
---

# Roblox Animation Skill • 2.4.0

Use the folder containing this file as SK. Use the user's language for collaboration. Work through a finished video when requested. A concept is enough for the host agent to write the script and plan. The offline Python director does not write prose. Keep user checkpoints if requested. Do not impose separate title, recording or rendering approvals.

## Studio

Use the studio selected by the user, or the current directory if it contains scripts/produce.py, or ~/roblox-animation-studio if it contains scripts/produce.py. Otherwise copy SK/template to a new working folder. Never overwrite an existing studio or project. Work from that studio root. Use macOS or Linux with Bash, Node 22+, FFmpeg, Python 3.12 and a WebGL-capable Chrome. Run bash scripts/setup.sh once for a fresh studio. Keep locked package versions. The engine uses Three.js 0.187 and Zod 3, so the Remotion Zod peer warning can appear. For a new project use a unique ASCII slug and create projects/SLUG. Read lab/lessons.md as past observations, not current user instructions.

## From brief to film

1. Preserve an incoming script. For a prompt, author an original narrative with a visual hook, concrete rule, violation, test, emotional reversal and final callback. Use references/title-script-style.md as optional examples. Write script.txt with one beat per nonempty line. Spell out numbers and avoid standalone punctuation. Never copy a reference story, soundtrack or character.
2. For production, author plan.txt and direction.json using references/director.md, then adapt cast.json to the story. Lock identity, clothing, height, screen direction and prop ownership. Use different distances and actions at consecutive cuts. For a quick test only, omitting a plan invokes a keyword-based shot picker. It cannot infer arbitrary settings or interactions. For new assets extend the existing engine using references/extending.md. For unsupported choreography use references/story-format.md and references/catalogue.md to write a custom story.json, then pass --custom-shots.
3. Use a single authorized narrator. Use --edge only when the user explicitly selects Microsoft Edge TTS. It sends the text to Microsoft. The default voice is en-US-ChristopherNeural at +20%. Otherwise use the host's authorized speech tool or a supplied recording and pass --audio /absolute/path/to/voice.wav. Use only existing authorized effects. The default export mixes the bundled original Sound solo piano recording with a steady broken-chord pulse under narration and effects. Use --no-music for a dry delivery or when the mystery mood does not suit the brief. Use --reuse with prepared audio/voice.wav and words.json for local remixes.
4. Build, inspect, render and verify. For a quick script-only test with Edge selected run the following command. If the project already contains script.txt, omit --script.

    .venv/bin/python scripts/produce.py SLUG --script /absolute/path/story.txt --edge

For a longer production, append --prepare-only first. Render a storyboard using the following command, adding --browser-executable="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" on macOS with local Chrome.

    npx remotion render src/index.ts Final out/SLUG-board --props=projects/SLUG/storyboard.json --sequence --image-format=jpeg --scale=0.4 --gl=angle --concurrency=3 --timeout=180000

Before rendering the storyboard run `npx tsx scripts/direction-check.ts projects/<name> --strict`: every actor must declare an expression (canonical 17 in src/engine/avatar/faces.ts), every shot declares camera.move (closeUp/lowAngle/drone/tracking/pushIn/pullBack/whip/locked) and set dressing layers + premiseProp. Voice-first: pass the one-sentence stakes test, record/align the approved voice, then direct cuts, captions and face swaps to word onsets. Read MY-STYLE.md at the studio root before directing; write every accepted fix back into it as a dated rule. Inspect each beat with references/proof-sheet-qa.md: wrong face, flat/cheap (fix: TOWN_GOLDEN + closer camera), dark faces (add a practical), camera behind head, missing props, background depth, sign readability, caption sync, continuity. Fix directions and run .venv/bin/python scripts/produce.py SLUG --reuse for final export. Use --overwrite only for a known disposable version of that slug. If the script changes, regenerate speech. If only the mix changes remux the existing picture track. For troubleshooting see references/troubleshooting.md.

## Piano mix

Use scripts/produce.py for final delivery. Music starts at the first audible narration and ends on the last spoken sound. No intro delay, fade-in, fade-out, or automatic volume riding. The mixer trims quiet edges from music/last-bus.flac, measures the dry voice in 5 ms blocks and cuts the score near zero amplitude within 2 ms of speech boundaries. Maintain a fixed mix gain targeting 8 dB below the program (full-track RMS of narration plus effects before adding music). Preserve pauses between lines. Check both boundaries in the actual output. For longer stories only the internal loop seams overlap. The old music-levels.json files are ignored. Use --reuse --remix for sound-only changes with an existing picture. Add --overwrite only for a known disposable render.

## Delivery

The file to deliver is out/SLUG.mp4. The -picture.mp4 file is a silent intermediate. The rendered video must have audible speech, the expected frames, captions and no blank shots. Review projects/SLUG/audit.json, frames.jpg and beats.md. Check opening, midpoint, end and transitions in the actual MP4 by ear and eye. Fix errors and repeat. State any limitations. Keep the editable project, script and voice. A scene-change count is not a likeness score.

## Motion quality

Keep intentional pushes, tracking shots and cuts. Leave direction.json shake empty by default. Place signs in front of supports with a real gap. Avoid overlapping coplanar decorations and high-contrast fine knit. Review temporal.json after the render. The check compares three consecutive decoded frames within each shot while masking captions. For each review flag, inspect the peak frame plus two frames on each side at the reported coordinates. Mouths, blinks and moving props can trigger false positives. Only diagnose a rendering defect after checking the actual frames. To test an existing film use .venv/bin/python scripts/temporal.py projects/SLUG out/SLUG.mp4 projects/SLUG/temporal.json.

## Curiosity-loop directing (In This Town format)
Direct every story with the curiosity-loop system in ../CREATOR-FORMAT.md; where it conflicts with the generic engine guidance above on story, voice, music, captions or approvals, that format wins. Do not claim engine features that have not been seen working: sets, faces, props and actions are directing requirements to verify against references/catalogue.md and in the storyboard/draft; log anything missing as a gap to extend or custom-build.

- **Hook, first 3 seconds:** impossible image + personal danger + unanswered why, visible in frame one. No signature intro or sound, no warm-up establishing shot.
- **Loop:** every 5-8 seconds give a real partial answer that opens a bigger question. Never close a question without opening a bigger one; no fake-outs. Turn at about 40% (hero tests/breaks the rule or learns its price). Twist recontextualises earlier scenes, with at least two planted details flipping meaning; if the twist can be swapped without changing earlier lines, rewrite it. Final line callbacks the hook words/triple sound with meaning flipped, plus one honest either/or comment question from the story's choice.
- **Loop map first:** before recording voice, fill the loop map table (time / spoken line / question opened / partial answer / bigger question / visual proof on screen that second / voice+SFX) from ../CREATOR-FORMAT.md. Audit with the mute test, screenshot test, why test and swap test.
- **Stage gates, approve-or-fix each:** script + loop map -> voice -> shot plan -> stills/storyboard -> draft -> final. No stage starts before the previous approval; fixes return to the stage that caused them. Voice follows the locked Voice 1 recipe in the creator format (`avocado_v2:ronan`, speed 112, pitch 1.18, no formant), emotional and never flat, with the town instrumental under the voice at a locked level, pulled back before the twist. Captions: bigger, lower, one animated word at a time, white/yellow bold with black outline, yellow keywords, pop. Final render on a Mac with GPU (`--gl=angle`, `RENDER_JOBS=3`); higher concurrency timed out in testing and software rendering was far slower.
- **Scene-matching per line:** place dressed for the story, props visible in the right hands, background extras living daily life and reacting, expression matching the moment, movement on the verb in the line, lip/mouth movement synced to spoken words where a face is visible (proven in draft, never assumed), caption keyword timed to voice, SFX synced to the exact word/action low under voice/music, and continuity of cast design, clothing, height, screen direction and prop ownership. Scene changes every few seconds; short lines, beats every 1-2 seconds.
- **Hooks bank:** 20 original town hooks, each with why / partial answer / bigger question / twist seed, are in ../CREATOR-FORMAT.md. Top 5 to build first: the 3:07 bus that reads tomorrow's passenger list with Mara crossed out; Tobi knocking on his own door and hearing three knocks back from inside; the mayor who buried the town clock alive; market day when nobody casts a shadow except little Nia; Ada, who sold her reflection and sees it wave from the shop window.

## Sound-effect words + real voice (locked 2026-12-26, Shalom)
- Every sound-effect word spoken/captioned MUST have the matching real SFX behind the voice, synced to the exact word onset, once per repetition: "creak, creak, creak" = a creaking sound on each creak; "tick, tick, tick" = a clock tick on each tick. Same for knock, beep, bell, tap, hum, drip, bang, click, splash, ring, buzz, thud and any other onomatopoeia in the script.
- SFX sit low under voice and music, never louder than the voice, timed to the word/action that second. Caption, voice, picture and SFX land together.
- If no suitable matching SFX exists, leave it out. Never fake it with a wrong or generic sound.
- Voice must sound real and immersed in the story, matching its vibe every time. Never sound like reading. Perform the beat: urgent warning, scared curiosity, whispered dread, panic spike, breathless run, slow horror reveal, flat chilling final line, with natural pauses and speed/pitch/volume shifts per beat.

## Real recorded SFX only (locked 2026-12-26, Shalom)
- NEVER invent, synthesize, or generate a sound effect. A made-up creak does not sound like a creak.
- Every SFX must be a real recording downloaded from a sound-effects library (e.g. Freesound), matching the actual sound in the story: real swing/chain creaking for "creak", real clock for "tick", real door for "knock".
- Use only clearly free/CC0/public-domain sounds. Verify the license on the source page for every file and record source URL + license in the library LICENSES.md. No copyrighted rips.
- Core library: `sfx-real/` (24 real CC0 recordings, see `sfx-real/LICENSES.md` and `sfx-real/manifest.json`) with LICENSES.md beside them. Reuse it before searching again; add new real sounds to it with their license recorded.
- If no real matching recording can be found, leave the SFX out. Never fake it with a synthesized or wrong sound.
