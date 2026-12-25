"""Build story.json for The Town That Blinks (custom shots: crowd, statues, window).
Run from studio root: .venv/bin/python projects/town-blinks/make_story.py
Word cues counted from script.txt (147 words)."""
import json, math
from pathlib import Path

HERE = Path(__file__).parent

def A(char, x, z, yaw=0, face="neutralTalk", clip="rest", size=1.0, talk=False,
      blink=True, faces=None, clips=None, elevation=None, to=None, look=None):
    a = {"character": char, "pos": [x, z], "yaw": yaw,
         "faces": faces or [{"f": 0, "v": face}],
         "clips": clips or [{"at": 0, "clip": clip}]}
    if size != 1.0: a["size"] = size
    if talk: a["talk"] = True
    if not blink: a["blink"] = False
    if elevation is not None: a["elevation"] = elevation
    if to is not None: a["to"] = to
    if look is not None: a["look"] = look
    return a

def statue(char, x, z, yaw=0, face="blank", size=1.3):
    return A(char, x, z, yaw=yaw, face=face, clip="rest", size=size,
             blink=False, elevation=1.0)

def plinths(*pts):
    return [{"type": "props", "items": [
        {"shape": "box", "pos": [x, 0.5, z], "size": [2.8, 1.0, 2.8], "color": "#4e555c"}
        for x, z in pts]}]

def cam(tx, ty, tz, dist, angle=0.12, h=0.6, push=0.88, swing=-0.06):
    def key(u, d, ang, hh):
        return {"u": u, "pos": [round(tx + math.sin(ang) * d, 2), round(ty + hh, 2),
                                round(tz + math.cos(ang) * d, 2)],
                "target": [tx, ty, tz], **({"ease": "linear"} if u else {})}
    return {"fov": 47, "keys": [key(0, dist, angle, h), key(1, dist * push, angle + swing, h * 0.7)]}

SHOTS = []
def S(id, cue, set_, look, actors, camera, crowds=None, vfx=None, params=None,
      shadow=None, sfx=None, sound=None, overrides=None):
    s = {"id": id, "cue": cue, "set": set_, "look": look, "actors": actors, "camera": camera}
    if crowds: s["crowds"] = crowds
    if vfx: s["vfx"] = vfx
    if params: s["setParams"] = params
    if shadow: s["shadow"] = shadow
    if sfx: s["sfx"] = sfx
    if sound: s["sound"] = sound
    if overrides: s["lookOverrides"] = overrides
    SHOTS.append(s)

DAY, DUSK, NIGHT = "DAY_SUN", "DUSK_MAGENTA", "NIGHT_EMBER"
STREET = {"houses": {"lit": 0.35}}
CROWD_DAY = [{"palette": "fire", "count": 18, "area": [-8, -42, 6, -22], "facing": 0,
              "mood": "calm", "walk": 0.45, "bothWays": True, "seed": 7}]

# 0 Wait... me? Again?  (close, hero points at himself, bg lively)
S("01_wait_me", 0, "fireStreet", DAY,
  [A("hero", -1.5, -2, yaw=8, talk=True, clips=[{"at": 0, "clip": "handUpQuick"}],
     faces=[{"f": 0, "v": "stunned"}, {"word": 2, "v": "smug"}]),
   A("bg1", 2.2, -6, yaw=-14, face="happyArcs", clip="walk"),
   A("bg2", -4.6, -8, yaw=18, face="dotSmile", clip="wave")],
  cam(-1.5, 4.45, -2, 8.2, angle=0.14), crowds=CROWD_DAY, params=STREET,
  sfx=[{"type": "pop_soft_in", "at": 0, "gain": -6}])
# 1 In this town, nobody blinks at the same time. (wide town, then hero rule)
S("02_in_this_town", 3, "fireStreet", DAY,
  [A("hero", -2.5, -4, yaw=6, face="angryTalk", clip="look", talk=True),
   A("teacher", 1.8, -7, yaw=-10, face="dotSmile", clip="walk"),
   A("mother", -5.2, -9, yaw=12, face="happyArcs", clip="hold"),
   A("baby", -4.35, -8.4, yaw=8, face="bigHappy", size=0.55, elevation=2.1)],
  cam(-2.2, 3.9, -5, 19, angle=0.2, h=2.4), crowds=CROWD_DAY, params=STREET,
  shadow={"focus": [-2, 0, -12], "extent": 45})
S("03_nobody_blinks", 7, "waterStreet", DAY,
  [A("hero", -1.2, -2, yaw=-8, face="smug", clip="deny", talk=True),
   A("bg3", 2.4, -5.5, yaw=-20, face="blank", clip="look"),
   A("bg4", -4.4, -7, yaw=16, face="dotSmile", clip="walk")],
  cam(-1.2, 4.1, -2, 11.5, angle=-0.16), crowds=CROWD_DAY)
# 2 Blink. Blink. Blink. (three rapid closeups)
for i, (cue, who, bg) in enumerate([(12, "teacher", "bg1"), (13, "driver", "bg2"), (14, "baby", "mother")]):
    actors = [A(who, -1.4, -2, yaw=6, size=0.62 if who == "baby" else 1.0,
                elevation=1.9 if who == "baby" else None,
                faces=[{"f": 0, "v": "neutralTalk"}, {"f": 3, "v": "eyesClosedTalk"}])]
    if who == "baby":
        actors.append(A("mother", -3.1, -2.6, yaw=22, face="dotSmile", clip="hold"))
    else:
        actors.append(A(bg, 2.0, -6.5, yaw=-16, face="happyArcs", clip="walk"))
    S(f"0{4+i}_blink_{who}", cue, "fireStreet", DAY, actors,
      cam(-1.4, 4.6 if who != "baby" else 4.4, -2, 7.8, angle=0.15 if i % 2 == 0 else -0.15),
      params=STREET, sfx=[{"type": ["pop_b", "pop_c", "pop_soft"][i], "at": 2, "gain": -7}])
# 3 Teacher blinks. Driver blinks. Even the baby blinks. (mediums, different places)
S("07_teacher", 15, "tabletPlaza", "DAY_COOL",
  [A("teacher", -1.6, -3, yaw=10, clip="nod",
     faces=[{"f": 0, "v": "dotSmile"}, {"word": 16, "v": "eyesClosedTalk"}]),
   A("bg1", 1.6, -5, yaw=-24, face="blank", clip="look"),
   A("bg3", -4.2, -6, yaw=20, face="happyArcs", clip="wave")],
  cam(-1.6, 4.05, -3, 11.8, angle=0.18))
S("08_driver", 17, "fireStreet", DAY,
  [A("driver", -2.0, -3, yaw=-6, clip="look",
     faces=[{"f": 0, "v": "blank"}, {"word": 18, "v": "eyesClosedTalk"}]),
   A("hero", 1.7, -5.5, yaw=-28, face="smug", clip="pointUp")],
  cam(-2.0, 4.05, -3, 11.8, angle=-0.18), crowds=CROWD_DAY, params=STREET)
S("09_baby", 19, "waterStreet", DAY,
  [A("mother", -2.2, -3, yaw=14, face="dotSmile", clip="hold"),
   A("baby", -1.25, -2.35, yaw=4, size=0.62, elevation=2.0,
     faces=[{"f": 0, "v": "bigHappy"}, {"word": 22, "v": "eyesClosedTalk"}]),
   A("hero", 1.9, -4.5, yaw=-24, face="stunned", clip="recoil")],
  cam(-1.7, 4.0, -3, 12.2, angle=0.16))
# 4 But never together.
S("10_never_together", 23, "fireStreet", DAY,
  [A("hero", -1.4, -2.5, yaw=4, face="angryTalk", clip="deny", talk=True),
   A("teacher", 1.9, -5, yaw=-18, face="blank"),
   A("driver", -4.5, -6, yaw=20, face="dotSmile"),
   A("bg4", 0.4, -8.5, yaw=-6, face="happyArcs", clip="walk")],
  cam(-1.4, 4.05, -3, 13.5, angle=0.14), crowds=CROWD_DAY, params=STREET)
# 5 Except once a year. (dusk begins, statues in profile behind)
S("11_once_a_year", 26, "fireCourtyard", DUSK,
  [A("hero", -1.6, -2, yaw=8, face="smug", clip="pointUp", talk=True),
   statue("statue1", 3.4, -9, yaw=90), statue("statue2", -5.6, -11, yaw=90)],
  cam(-1.6, 4.0, -3, 14.5, angle=0.2, h=1.2), vfx=plinths((3.4, -9), (-5.6, -11)),
  shadow={"focus": [0, 0, -8], "extent": 50})
# 6 At sunset, the whole town closes their eyes.
S("12_sunset_town", 30, "fireStreet", DUSK,
  [A("hero", -2.6, -3, yaw=10, face="worried", clip="look", talk=True),
   A("teacher", 0.8, -6, yaw=-8, face="blank"),
   A("mother", -5.4, -7, yaw=14, face="dotSmile", clip="hold"),
   A("baby", -4.55, -6.4, yaw=6, face="happyArcs", size=0.55, elevation=2.1),
   A("bg2", 3.2, -9, yaw=-16, face="blank", clip="walk")],
  cam(-2.0, 3.9, -5, 20, angle=0.18, h=2.8), crowds=CROWD_DAY,
  params={"houses": {"lit": 0.6}}, shadow={"focus": [-2, 0, -12], "extent": 48})
S("13_closes_eyes", 35, "fireStreet", DUSK,
  [A("teacher", -3.4, -3, yaw=10, face="eyesClosedTalk", blink=False),
   A("driver", -0.6, -3.6, yaw=-4, face="deadpan", blink=False),
   A("mother", 2.2, -4.2, yaw=-14, face="eyesClosedTalk", clip="hold", blink=False),
   A("baby", 3.05, -3.6, yaw=-8, face="deadpan", size=0.55, elevation=2.1, blink=False),
   A("bg1", -5.6, -6, yaw=18, face="eyesClosedTalk", blink=False)],
  cam(-0.8, 4.0, -3.6, 14.5, angle=-0.12, h=1.0), params={"houses": {"lit": 0.6}})
# 7 For three seconds.
S("14_three_seconds", 38, "tabletPlaza", DUSK,
  [A("hero", -1.5, -2.5, yaw=6, face="worried", clip="pointUp", talk=True),
   statue("statue3", 3.2, -8, yaw=90)],
  cam(-1.5, 4.1, -2.5, 11.5, angle=0.16), vfx=plinths((3.2, -8)),
  sfx=[{"type": "clock_tick", "at": 0, "gain": -8}])
# 8 So I brought my camera. (camera prop on tripod in front of hero)
S("15_camera", 41, "fireStreet", DUSK,
  [A("hero", -2.2, -3, yaw=16, face="bigHappy", clip="offer", talk=True),
   A("bg3", 2.4, -6, yaw=-20, face="happyArcs", clip="wave")],
  cam(-1.4, 4.0, -3, 12, angle=0.22), params={"houses": {"lit": 0.6}},
  vfx=[{"type": "props", "items": [
      {"shape": "box", "pos": [-0.55, 3.55, -2.2], "size": [1.15, 0.8, 0.7], "color": "#141826"},
      {"shape": "cyl", "pos": [-0.55, 3.55, -1.65], "size": [0.34, 0.55], "color": "#2e3a52", "rotX": 90},
      {"shape": "cyl", "pos": [-0.55, 1.55, -2.2], "size": [0.09, 3.1], "color": "#3a3f4a"}]}],
  sfx=[{"type": "camera_shutter", "at": 10, "gain": -7}])
# 9 I was going to catch it.
S("16_catch_it", 46, "fireCourtyard", DUSK,
  [A("hero", -3.5, -8, yaw=24, face="smug", clip="walk", talk=True, to=[-0.8, -2.5]),
   statue("statue1", 3.6, -10, yaw=90), statue("statue2", -6.0, -12, yaw=90),
   A("bg4", 2.0, -5, yaw=-24, face="blank", clip="look")],
  cam(-1.8, 3.9, -5, 16.5, angle=0.2, h=1.6), vfx=plinths((3.6, -10), (-6.0, -12)),
  shadow={"focus": [0, 0, -8], "extent": 50})
# 10 Views, baby. Views.
S("17_views", 52, "fireStreet", DUSK,
  [A("hero", -1.5, -2, yaw=4, face="bigHappy", clip="cheerLoop", talk=True),
   A("bg1", 1.8, -5, yaw=-18, face="happyArcs", clip="cheerLoop"),
   A("bg2", -4.4, -6, yaw=18, face="bigHappy", clip="armsUp")],
  cam(-1.5, 4.45, -2, 8.4, angle=-0.14), crowds=CROWD_DAY,
  params={"houses": {"lit": 0.65}}, sfx=[{"type": "camera_shutter", "at": 4, "gain": -8}])
# 11 An old woman grabbed my arm.
S("18_grabbed", 55, "fireStreet", DUSK,
  [A("oldwoman", -3.3, -2.8, yaw=38, face="worried", clip="reachForward"),
   A("hero", -0.7, -2.4, yaw=-26, face="stunned", clip="recoil", talk=True),
   A("bg3", 2.4, -7, yaw=-16, face="blank", clip="walk")],
  cam(-2.0, 4.0, -2.6, 12.5, angle=0.16), params={"houses": {"lit": 0.65}})
# 12 She whispered, whatever moves during the blink, stays moved.
S("19_whisper", 61, "fireStreet", DUSK,
  [A("oldwoman", -2.6, -2.2, yaw=30, face="worried", clip="plead"),
   A("hero", -0.2, -2.8, yaw=-34, face="blank", clip="look")],
  cam(-1.9, 4.55, -2.2, 8.0, angle=0.3), params={"houses": {"lit": 0.7}})
S("20_whatever_moves", 63, "fireCourtyard", DUSK,
  [statue("statue1", -1.8, -4, yaw=90), statue("statue2", 2.6, -9, yaw=90),
   A("hero", -4.6, -1.5, yaw=42, face="worried", clip="look")],
  cam(-0.6, 4.2, -5, 15.5, angle=0.24, h=1.4), vfx=plinths((-1.8, -4), (2.6, -9)),
  shadow={"focus": [0, 0, -8], "extent": 50},
  sfx=[{"type": "riser", "at": 0, "gain": -10, "lead": 1.2}])
S("21_stays_moved", 68, "fireStreet", DUSK,
  [A("hero", -1.4, -2, yaw=6, face="hollowShock", clip="recoil", blink=False),
   A("oldwoman", -4.0, -4.5, yaw=26, face="worried", clip="deny")],
  cam(-1.4, 4.55, -2, 8.0, angle=-0.14), params={"houses": {"lit": 0.7}})
# 13 I laughed. 14 Big mistake.
S("22_laughed", 70, "waterStreet", DUSK,
  [A("hero", -1.5, -2.2, yaw=-6, face="laugh", clip="shrugOut", talk=True),
   A("oldwoman", 1.9, -4.5, yaw=-24, face="angryFrown", clip="deny")],
  cam(-1.5, 4.1, -2.2, 11.2, angle=0.16))
S("23_big_mistake", 72, "waterStreet", NIGHT,
  [A("hero", -1.5, -2, yaw=4, face="deadpan", clip="deny", talk=True, blink=False),
   statue("statue3", 2.8, -8, yaw=90)],
  cam(-1.5, 4.5, -2, 8.2, angle=-0.12), vfx=plinths((2.8, -8)),
  sfx=[{"type": "pop_soft", "at": 0, "gain": -8}])
# 15 The sun dropped. 16 The street went quiet.
S("24_sun_dropped", 74, "fireStreet", NIGHT,
  [A("hero", -3.2, -4, yaw=18, face="worried", clip="look", talk=True),
   statue("statue1", 2.8, -10, yaw=90), statue("statue2", -6.4, -13, yaw=90),
   A("teacher", 0.6, -7, yaw=-10, face="blank")],
  cam(-1.8, 3.9, -6, 21, angle=0.2, h=3.0), params={"houses": {"lit": 0.85}},
  vfx=plinths((2.8, -10), (-6.4, -13)), shadow={"focus": [-2, 0, -12], "extent": 52})
S("25_street_quiet", 77, "nightField", NIGHT,
  [A("hero", -1.6, -3, yaw=8, face="blank", clip="look", talk=True),
   A("driver", 2.2, -6.5, yaw=-14, face="blank"),
   A("bg1", -4.8, -7.5, yaw=16, face="blank")],
  cam(-1.2, 3.9, -4.5, 17.5, angle=-0.16, h=2.0),
  shadow={"focus": [0, 0, -10], "extent": 48})
# 17 Blink. 18 Every eye in town closed. 19 Except mine.
S("26_blink", 81, "fireStreet", NIGHT,
  [A("teacher", -1.5, -2, yaw=4, face="eyesClosedTalk", blink=False),
   A("bg4", 1.9, -6, yaw=-16, face="deadpan", blink=False)],
  cam(-1.5, 4.6, -2, 7.8, angle=0.13), params={"houses": {"lit": 0.85}},
  sfx=[{"type": "pop_b", "at": 1, "gain": -7}])
S("27_every_eye_closed", 82, "fireStreet", NIGHT,
  [A("teacher", -4.6, -4, yaw=12, face="eyesClosedTalk", blink=False),
   A("driver", -2.2, -4.6, yaw=4, face="deadpan", blink=False),
   A("mother", 0.4, -4.4, yaw=-6, face="eyesClosedTalk", clip="hold", blink=False),
   A("baby", 1.25, -3.8, yaw=-4, face="deadpan", size=0.55, elevation=2.1, blink=False),
   A("oldwoman", 3.0, -5.2, yaw=-14, face="eyesClosedTalk", blink=False),
   A("hero", -0.9, -1.2, yaw=178, face="blank", clip="look", blink=False)],
  cam(-0.8, 4.0, -3.8, 15.5, angle=0.1, h=1.2), params={"houses": {"lit": 0.85}},
  shadow={"focus": [-1, 0, -8], "extent": 42})
S("28_except_mine", 87, "fireStreet", NIGHT,
  [A("hero", -1.5, -2, yaw=2, face="hollowShock", clip="recoil", talk=True, blink=False),
   A("teacher", 2.0, -5.5, yaw=-18, face="eyesClosedTalk", blink=False)],
  cam(-1.5, 4.6, -2, 7.9, angle=-0.13), params={"houses": {"lit": 0.85}},
  sfx=[{"type": "riser_fear", "at": 0, "gain": -12}])
# 20 And then the statues moved. 21 Slow. Heavy. Turning. 22 All of them. Facing me.
S("29_statues_moved", 89, "fireCourtyard", NIGHT,
  [A("hero", -1.2, -0.5, yaw=176, face="blank", clip="recoil", blink=False),
   statue("statue1", -3.6, -9, yaw=0), statue("statue2", 0.4, -11, yaw=0, size=1.42),
   statue("statue3", 4.0, -9, yaw=0)],
  cam(-0.6, 4.1, -6, 17.5, angle=0.08, h=1.6), vfx=plinths((-3.6, -9), (0.4, -11), (4.0, -9)),
  shadow={"focus": [0, 0, -8], "extent": 52}, sound="hit")
S("30_slow_heavy_turning", 94, "fireCourtyard", NIGHT,
  [statue("statue2", -1.6, -5.5, yaw=18, size=1.45),
   statue("statue1", 2.8, -9.5, yaw=-12),
   A("hero", -4.4, -1.8, yaw=48, face="nervous", clip="recoil", blink=False)],
  cam(-0.9, 4.3, -5.5, 13.5, angle=0.3, h=0.4, push=0.92, swing=0.14),
  vfx=plinths((-1.6, -5.5), (2.8, -9.5)), shadow={"focus": [0, 0, -8], "extent": 50},
  sfx=[{"type": "transition", "at": 0, "gain": -9}])
S("31_facing_me", 97, "fireStreet", NIGHT,
  [A("hero", -1.6, -1.6, yaw=6, face="scream", clip="armsUp", talk=True, blink=False),
   statue("statue1", -4.6, -8, yaw=0), statue("statue2", -0.6, -9.5, yaw=0, size=1.42),
   statue("statue3", 3.2, -8, yaw=0)],
  cam(-1.2, 4.2, -4.5, 15.5, angle=-0.1, h=1.2), params={"houses": {"lit": 0.9}},
  vfx=plinths((-4.6, -8), (-0.6, -9.5), (3.2, -8)),
  shadow={"focus": [-1, 0, -10], "extent": 48}, sound="hit")
# 23 Three seconds felt like forever.
S("32_forever", 102, "fireStreet", NIGHT,
  [A("hero", -2.2, -2, yaw=10, face="nervous", clip="plead", talk=True, blink=False),
   statue("statue2", 1.6, -6.5, yaw=-10, size=1.5)],
  cam(-1.4, 4.55, -2.6, 9.5, angle=0.2), params={"houses": {"lit": 0.9}},
  vfx=plinths((1.6, -6.5)))
# 24 Then everybody opened their eyes. 25 Nobody remembered. 26 Nobody noticed.
S("33_opened_eyes", 107, "fireStreet", NIGHT,
  [A("teacher", -4.4, -4, yaw=12, face="dotSmile", clip="nod"),
   A("driver", -2.0, -4.6, yaw=4, face="blank", clip="look"),
   A("mother", 0.6, -4.4, yaw=-6, face="happyArcs", clip="hold"),
   A("baby", 1.45, -3.8, yaw=-4, face="bigHappy", size=0.55, elevation=2.1),
   A("hero", -0.9, -1.2, yaw=172, face="stunned", clip="recoil")],
  cam(-0.8, 4.0, -3.8, 15.5, angle=-0.1, h=1.2), params={"houses": {"lit": 0.9}},
  shadow={"focus": [-1, 0, -8], "extent": 42})
S("34_nobody_remembered", 112, "waterStreet", NIGHT,
  [A("bg1", -3.2, -3, yaw=20, face="dotSmile", clip="shrugOut"),
   A("bg2", -0.4, -4, yaw=-8, face="happyArcs", clip="walk"),
   A("hero", 2.2, -3, yaw=-30, face="worried", clip="plead", talk=True)],
  cam(-0.8, 4.0, -3.4, 13.5, angle=0.14))
S("35_nobody_noticed", 114, "fireStreet", NIGHT,
  [A("hero", -3.4, -2.6, yaw=34, face="angryTalk", clip="pointUp", talk=True),
   statue("statue1", 1.8, -7.5, yaw=0),
   A("teacher", -0.6, -5, yaw=82, face="dotSmile", clip="walk"),
   A("driver", 3.6, -4, yaw=-78, face="blank", clip="walk")],
  cam(-0.8, 4.0, -4.2, 15, angle=0.12, h=1.0), params={"houses": {"lit": 0.9}},
  vfx=plinths((1.8, -7.5)))
# 27 But now every statue in town faces my house. 28 Every single one.
S("36_faces_my_house", 116, "fireStreet", NIGHT,
  [A("hero", -3.6, -2.2, yaw=22, face="worried", clip="look", talk=True),
   statue("statue1", -0.8, -8.5, yaw=-24), statue("statue2", 2.6, -10.5, yaw=-30, size=1.42),
   statue("statue3", 5.4, -8, yaw=-38)],
  cam(-0.6, 4.0, -5.5, 18.5, angle=0.16, h=1.8), params={"houses": {"lit": 0.95}},
  vfx=plinths((-0.8, -8.5), (2.6, -10.5), (5.4, -8)),
  shadow={"focus": [0, 0, -10], "extent": 50})
S("37_every_single_one", 125, "fireCourtyard", NIGHT,
  [statue("statue1", -4.4, -7, yaw=0), statue("statue2", -0.8, -9, yaw=0, size=1.42),
   statue("statue3", 2.8, -7, yaw=0),
   A("hero", -1.0, -1.0, yaw=178, face="blank", clip="recoil", blink=False)],
  cam(-0.8, 4.7, -5.5, 19.5, angle=-0.22, h=1.8, push=0.94, swing=0.3),
  vfx=plinths((-4.4, -7), (-0.8, -9), (2.8, -7)),
  shadow={"focus": [0, 0, -8], "extent": 52})
# 29 And last night, I looked out my window.
KITCHEN_LIGHT = {"lights": {"hemi": {"sky": "#8a94b8", "ground": "#4a4038", "intensity": 1.15},
                            "key": {"color": "#ffd9a8", "intensity": 1.35,
                                    "from": [0.5, 0.8, 0.7], "shadow": True}}}
S("38_last_night_window", 128, "kitchen", "INTERIOR_NEUTRAL",
  [A("hero", -5.5, -3.2, yaw=-72, face="worried", clip="look", talk=True)],
  {"fov": 40, "keys": [{"u": 0, "pos": [8.8, 4.6, 2.8], "target": [-5.0, 4.0, -3.2]},
                        {"u": 1, "pos": [7.2, 4.5, 2.0], "target": [-5.2, 4.05, -3.2],
                         "ease": "linear"}]},
  params={"chairs": [], "table": None}, overrides=KITCHEN_LIGHT,
  shadow={"focus": [-4, 3, -3], "extent": 26})
S("39_looked_out", 132, "kitchen", "INTERIOR_NEUTRAL",
  [A("hero", -6.2, -3.2, yaw=-84, face="hollowShock", clip="recoil", blink=False)],
  {"fov": 40, "keys": [{"u": 0, "pos": [5.2, 4.6, 3.4], "target": [-5.8, 4.15, -3.2]},
                        {"u": 1, "pos": [3.8, 4.55, 2.6], "target": [-5.9, 4.2, -3.2],
                         "ease": "linear"}]},
  params={"chairs": [], "table": None}, overrides=KITCHEN_LIGHT,
  shadow={"focus": [-4, 3, -3], "extent": 26})
# 30 One statue was closer. 31 It blinked back. 32 I should have blinked.
S("40_statue_closer", 136, "fireStreet", NIGHT,
  [statue("statue2", -1.4, -4.2, yaw=4, size=1.55),
   A("hero", 2.6, -7.5, yaw=-20, face="hollowShock", clip="recoil", size=0.9, blink=False)],
  cam(-1.0, 4.6, -4.6, 12.5, angle=0.14, h=0.3), params={"houses": {"lit": 0.95}},
  vfx=plinths((-1.4, -4.2)), sfx=[{"type": "riser_fear", "at": 0, "gain": -11}])
S("41_blinked_back", 140, "fireStreet", NIGHT,
  [A("statue2", -1.5, -2.6, yaw=2, size=1.5, elevation=1.0, blink=False,
     faces=[{"f": 0, "v": "blank"}, {"f": 7, "v": "deadpan"},
            {"f": 22, "v": "blank"}])],
  cam(-1.5, 5.5, -2.6, 11.5, angle=0.06, h=0.5), params={"houses": {"lit": 0.95}},
  vfx=plinths((-1.5, -2.6)), sfx=[{"type": "click", "word": 141, "gain": -6}])
S("42_should_have_blinked", 143, "kitchen", "INTERIOR_NEUTRAL",
  [A("hero", -3.2, -3.4, yaw=18, talk=True, blink=False, clip="deny",
     faces=[{"f": 0, "v": "nervous"}, {"word": 146, "v": "deadpan"}])],
  {"fov": 40, "keys": [{"u": 0, "pos": [8.6, 4.7, 2.6], "target": [-3.4, 4.15, -3.4]},
                        {"u": 1, "pos": [7.0, 4.6, 1.9], "target": [-3.5, 4.2, -3.4],
                         "ease": "linear"}]},
  params={"chairs": [], "table": None}, overrides=KITCHEN_LIGHT,
  shadow={"focus": [-3, 3, -3], "extent": 26},
  sfx=[{"type": "pop_soft", "word": 146, "gain": -8}])

# Shalom removed the "Wait... me? Again?" intro (2026-12-25, all future videos):
# drop shot 01 and shift every word cue/reference back by its 3 words.
SHOTS = SHOTS[1:]
def _shift(obj):
    if isinstance(obj, dict):
        return {k: (v - 3 if k in ("cue", "word") and isinstance(v, int) else _shift(v))
                for k, v in obj.items()}
    if isinstance(obj, list):
        return [_shift(v) for v in obj]
    return obj
SHOTS = [_shift(s) for s in SHOTS]

story = {"width": 540, "height": 960, "names": [], "sfx": ["Blink"],
         "endHoldFrames": 32, "shots": SHOTS}
(HERE / "story.json").write_text(json.dumps(story, indent=1) + "\n")
print(f"{len(SHOTS)} shots, cues {[s['cue'] for s in SHOTS]}")
