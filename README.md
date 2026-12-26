<div align="center">

# 🎬 In This Town — Roblox Story Skill

### Turn a story script into a vertical Roblox-style animated Short.
**Hook-first scripts · living town scenery · emotional voice · synced SFX · pop captions · GPU rendering on your own machine.**

Works with **any AI** — Claude, ChatGPT, Antigravity, Cursor, Gemini — or by hand.
No Blender. No Roblox Studio. No paid render farm.

![Preview frames](docs/preview/final-frames.jpg)

|  |  |  |  |
|---|---|---|---|
| ![frame](docs/preview/frame-3.jpg) | ![frame](docs/preview/frame-18.jpg) | ![frame](docs/preview/frame-35.jpg) | ![frame](docs/preview/frame-48.jpg) |

![Storyboard preview](docs/preview/storyboard.jpg)

*Storyboard contact sheet generated before the final render — approve or fix every shot first.*

</div>

---

## 📥 Start here (you just bought this)

1. **Download** the kit ZIP from the sales page right after payment. The download link works for 60 minutes. If it expires, go back to the sales page, tap "Already paid but did not get the download?", paste your Paystack payment reference, and a fresh link appears. You never pay twice.
2. **Unzip** it. Mac: double click the ZIP. Windows: right click, Extract All. You get a folder called `in-this-town-roblox-story-skill`. That folder is your studio.
3. **Open this README** inside the folder and follow the easy setup below for Mac or Windows. One setup command installs the free tools for you.
4. **Give the whole folder to your AI** (Claude, ChatGPT, Antigravity, Cursor, Gemini) and paste the starter prompt from the "Use with any AI" section below. Tell it your story, approve the storyboard, render.

## 🔒 Private access

This kit is delivered as a **ZIP download after purchase**. That ZIP is the full kit, everything you need to set up and generate unlimited videos on your own machine. A private GitHub repo invite is optional and arranged by hand after purchase if you ask for it. Please do not redistribute the package.

---


## Story-matched places, faces and lip sync

Eight reusable story places ship in the studio: rainy night bus stop, school gate, classroom, bedroom, shop street and market, hospital corridor, playground and church hall. Each has signs, props and clues for the storyline, foreground and background depth, and day, dusk, night or rain variants. Six town lighting looks cover day, golden hour (the anti-flat default for day exteriors), dusk, night, rain and warm interiors.

Seventeen canonical expressions are the directing vocabulary (happy, laugh, smug, proud, determined, worried, scared, shocked, hollow shock, scream, sad, tear, angry, gritted angry, confused, sleeping, evil smile), plus special faces, brows, blink and look direction. Every actor declares an expression in every shot, swapped on the beat word. Word-timed lip sync moves only the speaker mouth, opening and closing with each word shape and loudness. Movements include point, wave, head shake, nod, turn, hug, fall, jump, knock, carry bag, open door, sweep, chat gestures, walk and run.

The directing system uses a curiosity loop: an impossible hook with personal danger, a partial answer every few seconds that opens a bigger question, a turn, a twist that changes what earlier clues meant, and a final callback. Twenty starter hooks with loop maps are included in CREATOR-FORMAT.md.

![Story places proof](docs/preview/story-places-proof.jpg)

Graphics are procedural and textured, not flat colour: brick, wood planks, woven fabric, roof shingles and asphalt are painted in code with bump, soft shadows fall from a high-resolution shadow map, and a subtle depth of field keeps the speaker sharp while backgrounds melt. A warm face key light follows each actor so expressions read at night. Arms and legs bend at elbow and knee in walk and run cycles, and faces carry sweat, tears and freckles on the beats that need them. Interiors are dressed in detail: kitchen cabinets, stove, sink and shelves; bedroom dresser, shelves and school bag; classroom coat hooks, reading corner and teacher-desk clutter. The direction check now also fails wide dialogue, wide emotional faces, consecutive wides and high angles on emotional beats, so close and low cameras are enforced, not hoped for.

![Equivalents proof sheet](docs/preview/proof-sheet-equivalents.jpg)

## ✨ What it creates

Vertical **540×960, 30 fps** animated story Shorts in the viral "In this town…" form:

- **Hook in 3 seconds** — impossible image + personal danger + an unanswered "why is this happening?"
- **Living town scenery** — buildings, streetlights, shops, porches, signs; background characters with their own daily life (walking to school, unlocking doors, carrying bags, chatting), not standing decoration
- **Named cast** with locked designs — hero, rival, elder, mayor, friend, mum
- **Emotional voiceover** — immersed narration, never flat reading: shock spikes, whispers, panic rush, slow horror reveal
- **Emotion & body SFX** — gasps, screams, excited pops, crying, hugs, heartbeat, whooshes, synced to the exact word, low under voice and music
- **Pop captions** — bigger, lower, one animated word at a time, white/yellow bold with black outline
- **Fast pacing** — beats every 1–2 seconds, scene changes every few seconds, twist that recontextualises the rule, short chilling final line
- **Storyboard-first workflow** — proof sheet of every shot, QA checklist (wrong face, flat/cheap, dark faces, camera behind head, missing props, background depth, sign readability, caption sync), approve-or-fix before the final render
- **Direction check** — `direction-check --strict` fails a faceless actor and flags undeclared camera moves (close-up, low angle, drone, tracking, push-in, pull-back, whip, locked) and undressed shots before you render
- **Voice-first directing** — one-sentence stakes test, approved voice aligned to words, then cuts, captions and face swaps land on word onsets
- **MY-STYLE.md corrections loop** — every accepted fix becomes a dated rule your AI reads before the next story, so nothing is corrected twice
- **Automatic audits** — black frames, cut changes, camera shake, audio levels checked for you

### Styles you can create

| Style | Example hook |
|---|---|
| 🏘️ Town-rule thriller | "In this town, nobody blinks at the same time." |
| 🚌 Last-bus mystery | "Never wave at the last bus." |
| 🔢 Countdown curse | "Everybody has a number over their head except me. Mine says zero." |
| 🌧️ Doppelgänger horror | "Everybody sleeps through the 3:07 bus except me." |
| 😂 Dark comedy | A rule everyone follows, broken by one kid, with a funny cost |
| 💔 Emotional twist | A stranger who turns out to be family from another town |
| 🎃 Seasonal / festive | Christmas, Halloween, back-to-school town rules |

Any story with a clear rule, a named cast, and a twist works. The included **Creator Format** (`CREATOR-FORMAT.md`) teaches your AI the full formula.

---

## 🧰 Requirements

| Requirement | Version | Notes |
|---|---|---|
| Node.js | **22+** | Includes npm |
| Python | **3.10+** (3.12 recommended) | Setup checks this |
| FFmpeg | recent | Includes ffprobe |
| Google Chrome | recent | Used for GPU WebGL rendering |
| RAM | 16 GB minimum, 32 GB comfortable | More RAM = steadier renders |
| GPU | Any modern integrated/discrete GPU | Apple Silicon M1+ works great |
| Disk | ~3 GB free | Dependencies + renders |
| OS | macOS or Windows 10/11 | Linux also works |

> **Proven example:** a 110-second, 85-shot film rendered in **15m 32s** on an M1 Pro MacBook (GPU mode, concurrency 3), audits passing with 0 black frames. A 60-second story lands around 8 minutes.

---

## 🚀 Easy setup

### 🍎 macOS

1. Install tools (skip any you already have):
   ```bash
   brew install node python@3.12 ffmpeg
   brew install --cask google-chrome
   ```
2. Clone and enter the repo:
   ```bash
   git clone https://github.com/Dev-Shalom/in-this-town-roblox-story-skill.git
   cd in-this-town-roblox-story-skill
   ```
3. Run setup (creates a Python venv, installs Node + Python packages, typechecks):
   ```bash
   bash scripts/setup.sh
   ```
   > **"Missing python3.12"?** You already have another Python — point setup at it, no download needed:
   > ```bash
   > PYTHON=python3 bash scripts/setup.sh
   > # or an existing venv:
   > PYTHON=~/.2-5d-skill/venv/bin/python bash scripts/setup.sh
   > ```
4. Render the included sample story (`echo`, "Never wave at the last bus"):
   ```bash
   time env GL_MODE=angle RENDER_JOBS=3 .venv/bin/python scripts/produce.py echo --reuse
   ```
   Sample audio is not bundled to keep the repo lean — add your own narration (see workflow below) or ask your AI to generate one from `projects/echo/script.txt`.

### 🪟 Windows (PowerShell)

1. Install tools:
   ```powershell
   winget install OpenJS.NodeJS.LTS Python.Python.3.12 Gyan.FFmpeg Google.Chrome Git.Git
   ```
   Close and reopen PowerShell so the new tools are on PATH.
2. Clone and enter the repo:
   ```powershell
   git clone https://github.com/Dev-Shalom/in-this-town-roblox-story-skill.git
   cd in-this-town-roblox-story-skill
   ```
3. Run setup in Git Bash (installed with Git), or manually:
   ```powershell
   python -m venv .venv
   .venv\Scripts\python -m pip install -r requirements.txt
   npm ci --legacy-peer-deps --no-audit --no-fund
   npm run typecheck
   ```
4. Render a story (GPU mode):
   ```powershell
   $env:GL_MODE="angle"; $env:RENDER_JOBS="3"
   .venv\Scripts\python scripts\produce.py echo --reuse
   ```

### ⚡ GPU vs software rendering (important)

| Mode | Flag | When |
|---|---|---|
| **GPU (fast)** | `GL_MODE=angle` | Your Mac/Windows machine with Chrome — always prefer this |
| Software (slow) | `GL_MODE=swangle` (default) | Servers/VMs with no GPU only |

If you see **`SOFTWARE RENDERER in use`** and hours remaining, you are in software mode — stop with `Ctrl+C` and re-run with `GL_MODE=angle`. Keep `RENDER_JOBS=3`; higher concurrency can time out browser tabs.

---

## 🤖 Use it with any AI

Open this folder in **Claude Code, Antigravity, Cursor**, or paste the files into **ChatGPT/Gemini**, then use this prompt:

```text
Use the roblox-animation skill in skill/SKILL.md and follow CREATOR-FORMAT.md exactly.
Write an "In this town" story: hook in 3 seconds, clear town rule, named cast,
triple repeated sound, twist that recontextualises the rule, short final line.
Then direct it: cast.json, plan.txt, direction.json, living-town background life,
emotion SFX synced to words, pop captions. Generate the storyboard preview first
and stop for my approval before the final render. Render on my machine with
GL_MODE=angle and RENDER_JOBS=3.
```

Your AI handles script → cast → shot plan → direction. You approve the storyboard. The studio renders.

---

## 🎞️ Workflow

```text
1. SCRIPT      projects/<slug>/script.txt     one beat per line, short lines
2. VOICE       narration audio (your TTS/recording), emotional delivery
3. ALIGN       word timestamps generated locally (faster-whisper)
4. DIRECT      cast.json + plan.txt + direction.json (your AI writes these)
5. STORYBOARD  contact sheet of every shot — inspect, fix, re-check
6. RENDER      GPU render + SFX mix + music underscore + captions
7. AUDIT       black frames / cuts / shake / audio verified automatically
```

Render command pattern:

```bash
# macOS
time env GL_MODE=angle RENDER_JOBS=3 .venv/bin/python scripts/produce.py <slug> --audio projects/<slug>/audio/voice.wav --overwrite

# reuse already-timed voice + words.json (fastest, no alignment download)
time env GL_MODE=angle RENDER_JOBS=3 .venv/bin/python scripts/produce.py <slug> --reuse --overwrite

# audio-only remix onto an existing picture (voice/music/SFX change)
.venv/bin/python scripts/produce.py <slug> --reuse --overwrite --remix
```

---

## 📁 Where your output is stored

| What | Location |
|---|---|
| **Final video** | `out/<slug>.mp4` |
| Picture-only render | `out/<slug>-picture.mp4` |
| Storyboard frames | `projects/<slug>/storyboard.json` + beat table `projects/<slug>/beats.md` |
| Voice + mix | `projects/<slug>/audio/voice.wav`, `projects/<slug>/audio/mix.wav` |
| Word timings | `projects/<slug>/words.json` |
| Script / cast / direction | `projects/<slug>/script.txt`, `cast.json`, `direction.json`, `plan.txt` |
| Audits | printed at end of render + `projects/<slug>/temporal.json` |

---

## 🛠️ Troubleshooting

| Problem | Fix |
|---|---|
| `Missing python3.12` | `PYTHON=python3 bash scripts/setup.sh` (any Python 3.10+) |
| `SOFTWARE RENDERER`, hours remaining | `Ctrl+C`, re-run with `GL_MODE=angle` |
| Render tab timed out | Lower concurrency: `RENDER_JOBS=3` (or 2 on 16 GB RAM) |
| Stuck on HF Hub download | First alignment downloads the whisper model once. Or pre-time words elsewhere and use `--reuse` |
| `Existing video` error | Add `--overwrite`, or pick a new slug |
| Voice sounds rough/robotic | Generate narration fresh in your chosen voice; never pitch-shift a deep sample voice |
| Captions/SFX out of sync | Re-run alignment after any voice change (drop `--reuse` once) |

---

## 📦 What's inside

```text
src/            Three.js + Remotion animation engine
scripts/        setup, produce, align, mix, audit, export pipeline
skill/          SKILL.md for your AI + references
CREATOR-FORMAT.md   hook / voice / SFX / scenery / caption formula
projects/echo/  sample story: script, cast, direction, plan
sfx/  music/    sound effects and underscore bed
docs/preview/   preview frames and storyboard from a generated film
```

---

## ⚖️ License & attribution

The underlying animation engine is **Apache License 2.0** work by **Clara-Vale-Studio** (`roblox-animation`); see `LICENSE` and `NOTICE`. This package adds the Creator Format, hook/voice/SFX system, setup and workflow documentation, and sample direction. Keep the license and attribution notices in any copy. Roblox is a trademark of Roblox Corporation; this project is not affiliated with or endorsed by Roblox Corporation.

<div align="center">

**Make the town. Break the rule. Hook them in 3 seconds.** 🎬

</div>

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
