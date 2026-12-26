// Animation clips as keyframe data (degrees, frames at 30 fps) and a seekable evaluator.
// Conventions: shoulderPitch 0 = arm down, 90 = forward, 180 = up; shoulderRoll 0 = against body, 90 = straight out;
// shoulderYaw swings a raised arm sideways (+ = hand toward +X, across the body for the right arm);
// elbowPitch + = forearm bends forward/up from the upper arm; kneePitch + = shin bends backward (heel to seat);
// hipPitch + = leg forward; hipRoll + = leg splayed outward; headYaw + = to the left of the character;
// headPitch + = down; torsoPitch + = lean forward (pivots at the feet: +90 = face-down, -90 = on the back);
// torsoYaw + = whole body turns left inside its heading; torsoRoll + = side lean; rootX/Y/Z = studs offset.
// Timings measured on the reference (reconstruction report D, section 8); rig-space angles are estimates.
import { evalTrack, Key } from "../core/ease";
import { Registry } from "../core/registry";

export type Pose = Record<string, number>;
export type Clip = { loop?: boolean; period?: number; tracks: Record<string, Key[]> };

export const clips = new Registry<Clip>("clip");
const both = (name: string, keys: Key[]) => ({ ["L." + name]: keys, ["R." + name]: keys });

clips.add("rest", { tracks: {} });
clips.add("shrugOut", { tracks: both("shoulderRoll", [{ f: 0, v: 0 }, { f: 2, v: 40, ease: "backOut" }, { f: 3, v: 42 }, { f: 15, v: 35, ease: "settle" }]) });
clips.add("wave", {
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 6, v: 165, ease: "sine" }, { f: 24, v: 165 }, { f: 30, v: 0, ease: "sine" }],
    "R.shoulderRoll": [{ f: 0, v: 0 }, { f: 6, v: 48, ease: "sine" }, { f: 10, v: 26, ease: "sine" }, { f: 15, v: 49, ease: "sine" }, { f: 20.25, v: 24, ease: "sine" }, { f: 24, v: 45, ease: "sine" }, { f: 30, v: 0, ease: "sine" }],
  },
});
clips.add("handUpQuick", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 2, v: 120, ease: "snap" }], "R.shoulderRoll": [{ f: 0, v: 0 }, { f: 2, v: 15, ease: "snap" }] } });
clips.add("pointUp", {
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 2, v: 135, ease: "snap" }, { f: 3, v: 145, ease: "backOut" }, { f: 5, v: 140 }, { f: 18, v: 140 }, { f: 20, v: 0, ease: "snap" }],
    "R.shoulderRoll": [{ f: 0, v: 0 }, { f: 3, v: 20, ease: "snap" }, { f: 18, v: 20 }, { f: 20, v: 0, ease: "snap" }],
  },
});
clips.add("armsUp", { tracks: { ...both("shoulderPitch", [{ f: 0, v: 0 }, { f: 2, v: 160, ease: "backOut" }]), ...both("shoulderRoll", [{ f: 0, v: 0 }, { f: 2, v: 20, ease: "snap" }]) } });
clips.add("castForward", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 7, v: 95, ease: "snap" }, { f: 9, v: 90 }], torsoPitch: [{ f: 0, v: 0 }, { f: 9, v: 0 }, { f: 11, v: -10, ease: "snap" }] } });
clips.add("castUpBoth", { tracks: { ...both("shoulderPitch", [{ f: 0, v: 0 }, { f: 4, v: 150, ease: "snap" }]), ...both("shoulderRoll", [{ f: 0, v: 0 }, { f: 4, v: 25, ease: "snap" }]) } });
clips.add("reachForward", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 3, v: 62, ease: "snap" }] } }); // arm held forward and down, as in S24
clips.add("presentPlate", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 14, v: 80, ease: "smooth" }] } });
clips.add("cheerLoop", {
  loop: true, period: 12,
  tracks: {
    "L.shoulderPitch": [{ f: 0, v: 150 }, { f: 6, v: 175, ease: "sine" }, { f: 12, v: 150, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 175 }, { f: 6, v: 150, ease: "sine" }, { f: 12, v: 175, ease: "sine" }],
    ...both("shoulderRoll", [{ f: 0, v: 20 }]),
    rootY: [{ f: 0, v: 0 }, { f: 3, v: 0.15, ease: "sine" }, { f: 6, v: 0, ease: "sine" }, { f: 9, v: 0.15, ease: "sine" }, { f: 12, v: 0, ease: "sine" }],
  },
});
clips.add("walk", {
  loop: true, period: 20,
  tracks: {
    "L.shoulderPitch": [{ f: 0, v: -30 }, { f: 10, v: 30, ease: "sine" }, { f: 20, v: -30, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 30 }, { f: 10, v: -30, ease: "sine" }, { f: 20, v: 30, ease: "sine" }],
    // elbows carry a soft bend, deeper as the arm swings forward, opening as it swings back
    "L.elbowPitch": [{ f: 0, v: 16 }, { f: 10, v: 40, ease: "sine" }, { f: 20, v: 16, ease: "sine" }],
    "R.elbowPitch": [{ f: 0, v: 40 }, { f: 10, v: 16, ease: "sine" }, { f: 20, v: 40, ease: "sine" }],
    "L.hipPitch": [{ f: 0, v: 35 }, { f: 10, v: -35, ease: "sine" }, { f: 20, v: 35, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: -35 }, { f: 10, v: 35, ease: "sine" }, { f: 20, v: -35, ease: "sine" }],
    // knees: near-straight at heel strike, a small give through stance, folding as the leg swings through
    "L.kneePitch": [{ f: 0, v: 6 }, { f: 5, v: 14, ease: "sine" }, { f: 10, v: 30, ease: "sine" }, { f: 15, v: 60, ease: "sine" }, { f: 20, v: 6, ease: "sine" }],
    "R.kneePitch": [{ f: 0, v: 30 }, { f: 5, v: 60, ease: "sine" }, { f: 10, v: 6, ease: "sine" }, { f: 15, v: 14, ease: "sine" }, { f: 20, v: 30, ease: "sine" }],
  },
});
clips.add("runLeaning", {
  loop: true, period: 14,
  tracks: {
    torsoPitch: [{ f: 0, v: 28 }], ...both("shoulderPitch", [{ f: 0, v: -40 }]), headPitch: [{ f: 0, v: -25 }],
    ...both("elbowPitch", [{ f: 0, v: 55 }]), // upper arms trail, forearms still reach forward
    "L.hipPitch": [{ f: 0, v: 55 }, { f: 7, v: -55, ease: "sine" }, { f: 14, v: 55, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: -55 }, { f: 7, v: 55, ease: "sine" }, { f: 14, v: -55, ease: "sine" }],
    // knees fold hard in swing (heel kick), land soft, then fold again off the toe
    "L.kneePitch": [{ f: 0, v: 14 }, { f: 3.5, v: 30, ease: "sine" }, { f: 7, v: 60, ease: "sine" }, { f: 10.5, v: 100, ease: "sine" }, { f: 14, v: 14, ease: "sine" }],
    "R.kneePitch": [{ f: 0, v: 60 }, { f: 3.5, v: 100, ease: "sine" }, { f: 7, v: 14, ease: "sine" }, { f: 10.5, v: 30, ease: "sine" }, { f: 14, v: 60, ease: "sine" }],
  },
});

/** pose of a clip at local frame f (frames since the clip started). Pure and seekable. */
export const evalClip = (id: string, f: number): Pose => {
  const c = clips.get(id);
  const lf = c.loop && c.period ? ((f % c.period) + c.period) % c.period : f;
  const pose: Pose = {};
  for (const [name, keys] of Object.entries(c.tracks)) pose[name] = evalTrack(keys, lf);
  return pose;
};

const track=(...a:number[])=>a.map((v,i)=>({v,f:i*7,ease:'sine'}));
clips.add("nod",{tracks:{headPitch:track(-3,11,1,7,0)}});
clips.add("deny",{tracks:{headYaw:track(0,28,-28,18,0)}});
clips.add("look",{tracks:{headYaw:track(-10,-8,12,21),headPitch:track(0,-6,3)}});
clips.add("recoil",{tracks:{torsoPitch:track(0,-10,-5),headPitch:track(2,-14,-3),...both('shoulderPitch',track(0,48,26))}});
clips.add("plead",{tracks:{...both('shoulderPitch',track(0,58,47,67,54)),headRoll:track(0,13,8,0)}});
clips.add("sob",{loop:true,period:28,tracks:{headPitch:track(12,23,15,24,12),torsoPitch:track(1,5,3,4,1)}});
clips.add("hold",{tracks:{...both("shoulderPitch",track(66,78,72)),headPitch:track(8,16,6)}});
clips.add("knock",{loop:true,period:28,tracks:{"R.shoulderPitch":track(75,115,75,115,75),"L.shoulderPitch":track(100,90,100,90,100)}});
clips.add("offer",{tracks:{"R.shoulderPitch":track(22,74,89,85),headPitch:track(0,9,0)}});
clips.add("hug",{tracks:{...both("shoulderPitch",track(38,74,84)),headRoll:track(0,11,16),headPitch:track(0,14,16)}});

// ---- everyday movements -----------------------------------------------------------------------------------
// Non-looping clips hold their last pose (layer a later clip, e.g. rest/stand, to come back). Looping clips
// (run, sweep, chatGesture, carryBag sway) wrap on their period. All angles degrees, frames at 30 fps.
const K = (f: number, v: number, ease?: Key["ease"]): Key => ({ f, v, ease });

/** point straight ahead (right arm) with two jab pulses; pair with a face/talk for "look, there!" */
clips.add("point", {
  tracks: {
    "R.shoulderPitch": [K(0, 0), K(4, 92, "snap"), K(7, 88, "sine"), K(10, 96, "sine"), K(13, 89, "sine"), K(16, 95, "sine"), K(30, 92), K(36, 0, "sine")],
    "R.shoulderRoll": [K(0, 0), K(4, 6, "snap"), K(30, 6), K(36, 0, "sine")],
    "L.shoulderPitch": [K(0, 0), K(4, -14, "sine"), K(30, -14), K(36, 0, "sine")],
    torsoYaw: [K(0, 0), K(4, -12, "sine"), K(30, -12), K(36, 0, "sine")],
    headYaw: [K(0, 0), K(4, 10, "sine"), K(30, 10), K(36, 0, "sine")],
  },
});
/** shake the head "no" (alias of deny, kept under both names) */
clips.add("headShake", clips.get("deny"));
/** turn right around (180 degrees) and stay facing the new way; spin goes the full 360 */
clips.add("turn", {
  tracks: {
    torsoYaw: [K(0, 0), K(5, -18, "sine"), K(16, 180, "smooth"), K(20, 172, "sine"), K(24, 180, "sine")],
    rootY: [K(0, 0), K(5, -0.08, "sine"), K(10, 0.14, "sine"), K(16, 0, "sine")],
    ...both("shoulderRoll", [K(0, 0), K(8, 26, "sine"), K(16, 8, "sine"), K(22, 0, "sine")]),
    "L.hipPitch": [K(0, 0), K(8, 24, "sine"), K(16, 0, "sine")],
    "R.hipPitch": [K(0, 0), K(8, -24, "sine"), K(16, 0, "sine")],
  },
});
clips.add("turnAround", clips.get("turn"));
clips.add("spin", {
  tracks: {
    torsoYaw: [K(0, 0), K(6, -24, "sine"), K(24, 360, "smooth")],
    rootY: [K(0, 0), K(6, -0.1, "sine"), K(13, 0.3, "sine"), K(20, 0, "sine"), K(24, -0.06, "sine"), K(28, 0, "sine")],
    ...both("shoulderRoll", [K(0, 0), K(8, 70, "sine"), K(20, 70), K(27, 0, "sine")]),
  },
});
/** fall flat on the face (arms throw out to catch, body lands with a small bounce, stays down) */
clips.add("fall", {
  tracks: {
    torsoPitch: [K(0, 0), K(5, -7, "sine"), K(13, 90, "easeInQuad"), K(16, 85, "sine"), K(19, 88.5, "sine"), K(23, 87.5, "sine")],
    rootY: [K(0, 0), K(13, 0.55, "easeInQuad"), K(16, 0.48, "sine"), K(19, 0.55, "sine")],
    ...both("shoulderPitch", [K(0, 0), K(6, 130, "snap"), K(13, 95, "sine"), K(20, 80, "sine")]),
    ...both("shoulderRoll", [K(0, 0), K(8, 42, "sine"), K(20, 30, "sine")]),
    headPitch: [K(0, 0), K(8, -22, "sine"), K(16, -8, "sine")],
    "L.hipPitch": [K(0, 0), K(10, 16, "sine"), K(18, 4, "sine")],
    "R.hipPitch": [K(0, 0), K(10, -12, "sine"), K(18, -3, "sine")],
  },
});
/** fall flat on the back */
clips.add("fallBack", {
  tracks: {
    torsoPitch: [K(0, 0), K(5, 8, "sine"), K(13, -90, "easeInQuad"), K(16, -85, "sine"), K(19, -88.5, "sine"), K(23, -87.5, "sine")],
    rootY: [K(0, 0), K(13, 0.55, "easeInQuad"), K(16, 0.48, "sine"), K(19, 0.55, "sine")],
    ...both("shoulderPitch", [K(0, 0), K(6, 150, "snap"), K(14, 40, "sine"), K(20, 18, "sine")]),
    ...both("shoulderRoll", [K(0, 0), K(8, 55, "sine"), K(20, 38, "sine")]),
    headPitch: [K(0, 0), K(8, 18, "sine"), K(16, 6, "sine")],
    ...both("hipPitch", [K(0, 0), K(10, 26, "sine"), K(18, 6, "sine")]),
  },
});
/** one jump: crouch, up with arms thrown, land soft, recover to standing */
clips.add("jump", {
  tracks: {
    rootY: [K(0, 0), K(5, -0.28, "sine"), K(8, 0.25, "snap"), K(13, 1.15, "sine"), K(18, 0.2, "easeInQuad"), K(20, -0.22, "sine"), K(26, 0, "sine")],
    torsoPitch: [K(0, 0), K(5, 16, "sine"), K(11, -6, "sine"), K(20, 14, "sine"), K(26, 0, "sine")],
    ...both("shoulderPitch", [K(0, 0), K(5, -32, "sine"), K(11, 168, "snap"), K(17, 150), K(21, 24, "sine"), K(26, 0, "sine")]),
    ...both("shoulderRoll", [K(0, 0), K(11, 24, "sine"), K(21, 8, "sine"), K(26, 0, "sine")]),
    "L.hipPitch": [K(0, 0), K(5, 24, "sine"), K(13, 34, "sine"), K(20, 20, "sine"), K(26, 0, "sine")],
    "R.hipPitch": [K(0, 0), K(5, 24, "sine"), K(13, -26, "sine"), K(20, 20, "sine"), K(26, 0, "sine")],
    headPitch: [K(0, 0), K(5, 12, "sine"), K(13, -12, "sine"), K(26, 0, "sine")],
  },
});
/** carry a bag in the right hand: arm hangs a little out and stiff, swaying gently (layers over walk) */
clips.add("carryBag", {
  loop: true, period: 40,
  tracks: {
    "R.shoulderPitch": [K(0, -6), K(10, 4, "sine"), K(20, -6, "sine"), K(30, -14, "sine"), K(40, -6, "sine")],
    "R.shoulderRoll": [K(0, 20), K(20, 24, "sine"), K(40, 20, "sine")],
    "L.shoulderPitch": [K(0, 10), K(10, -12, "sine"), K(20, 10, "sine"), K(30, 26, "sine"), K(40, 10, "sine")],
    torsoRoll: [K(0, -3), K(20, -5, "sine"), K(40, -3, "sine")],
    headRoll: [K(0, 3), K(20, 5, "sine"), K(40, 3, "sine")],
  },
});
/** reach for a handle, turn it, pull the door open while stepping back, let go */
clips.add("openDoor", {
  tracks: {
    "R.shoulderPitch": [K(0, 0), K(8, 84, "smooth"), K(14, 84), K(17, 78, "sine"), K(28, 52, "smooth"), K(34, 40), K(42, 0, "sine")],
    "R.shoulderYaw": [K(0, 0), K(8, 26, "smooth"), K(17, 26), K(28, 6, "smooth"), K(42, 0, "sine")],
    "R.shoulderRoll": [K(0, 0), K(14, 10, "sine"), K(17, 22, "sine"), K(28, 14, "sine"), K(42, 0, "sine")],
    torsoYaw: [K(0, 0), K(14, -8, "sine"), K(28, -26, "smooth"), K(42, -6, "sine")],
    torsoPitch: [K(0, 0), K(8, 9, "sine"), K(28, -5, "sine"), K(42, 0, "sine")],
    rootZ: [K(0, 0), K(17, 0), K(28, -0.55, "smooth"), K(42, -0.55)],
    headYaw: [K(0, 0), K(8, -10, "sine"), K(28, 8, "sine"), K(42, 0, "sine")],
    headPitch: [K(0, 0), K(8, 12, "sine"), K(28, 2, "sine"), K(42, 0, "sine")],
  },
});
/** sweep the floor: bent over, both hands on the broom, pushing side to side (loop) */
clips.add("sweep", {
  loop: true, period: 32,
  tracks: {
    torsoPitch: [K(0, 24), K(16, 28, "sine"), K(32, 24, "sine")],
    torsoYaw: [K(0, -16), K(16, 16, "sine"), K(32, -16, "sine")],
    headPitch: [K(0, 26), K(16, 30, "sine"), K(32, 26, "sine")],
    "R.shoulderPitch": [K(0, 38), K(16, 66, "sine"), K(32, 38, "sine")],
    "R.shoulderYaw": [K(0, 34), K(16, 8, "sine"), K(32, 34, "sine")],
    "L.shoulderPitch": [K(0, 72), K(16, 46, "sine"), K(32, 72, "sine")],
    "L.shoulderYaw": [K(0, -6), K(16, -36, "sine"), K(32, -6, "sine")],
    rootX: [K(0, -0.14), K(16, 0.14, "sine"), K(32, -0.14, "sine")],
    "L.hipPitch": [K(0, 10), K(16, -6, "sine"), K(32, 10, "sine")],
    "R.hipPitch": [K(0, -6), K(16, 10, "sine"), K(32, -6, "sine")],
  },
});
/** talking-with-hands gesture (loop): right hand beats the points, left joins in, head nods and tilts.
 *  Layer under talkWords; the mouth and this gesture share no channels. */
clips.add("chatGesture", {
  loop: true, period: 42,
  tracks: {
    "R.shoulderPitch": [K(0, 34), K(7, 72, "sine"), K(13, 44, "sine"), K(20, 78, "sine"), K(27, 40, "sine"), K(34, 62, "sine"), K(42, 34, "sine")],
    "R.shoulderRoll": [K(0, 14), K(13, 30, "sine"), K(27, 10, "sine"), K(42, 14, "sine")],
    "R.shoulderYaw": [K(0, 10), K(20, 26, "sine"), K(42, 10, "sine")],
    "L.shoulderPitch": [K(0, 18), K(10, 8, "sine"), K(21, 52, "sine"), K(31, 14, "sine"), K(42, 18, "sine")],
    "L.shoulderRoll": [K(0, 18), K(21, 34, "sine"), K(42, 18, "sine")],
    headPitch: [K(0, 2), K(7, 9, "sine"), K(14, 0, "sine"), K(21, 8, "sine"), K(28, 1, "sine"), K(42, 2, "sine")],
    headRoll: [K(0, 0), K(11, 7, "sine"), K(25, -6, "sine"), K(42, 0, "sine")],
    torsoPitch: [K(0, 3), K(14, 7, "sine"), K(28, 2, "sine"), K(42, 3, "sine")],
  },
});
/** proper run (loop): arms pump opposite the legs, body leans in, feet leave the ground between strides.
 *  With a path, the loop advances with distance covered (see STRIDE in the reel program). */
clips.add("run", {
  loop: true, period: 12,
  tracks: {
    torsoPitch: [K(0, 17)],
    headPitch: [K(0, -12)],
    "L.shoulderPitch": [K(0, 62), K(6, -48, "sine"), K(12, 62, "sine")],
    "R.shoulderPitch": [K(0, -48), K(6, 62, "sine"), K(12, -48, "sine")],
    ...both("shoulderRoll", [K(0, 9)]),
    // elbows stay cocked like a sprinter's, closing as the hand drives forward, opening on the backswing
    "L.elbowPitch": [K(0, 95), K(6, 70, "sine"), K(12, 95, "sine")],
    "R.elbowPitch": [K(0, 70), K(6, 95, "sine"), K(12, 70, "sine")],
    "L.hipPitch": [K(0, -58), K(6, 68, "sine"), K(12, -58, "sine")],
    "R.hipPitch": [K(0, 68), K(6, -58, "sine"), K(12, 68, "sine")],
    // knees: deep fold in swing, extended for the strike, giving under load, folding off the toe
    "L.kneePitch": [K(0, 65), K(3, 115, "sine"), K(5, 40, "sine"), K(6, 16, "sine"), K(9, 30, "sine"), K(12, 65, "sine")],
    "R.kneePitch": [K(0, 16), K(3, 30, "sine"), K(6, 65, "sine"), K(9, 115, "sine"), K(11, 40, "sine"), K(12, 16, "sine")],
    rootY: [K(0, 0.1), K(3, 0.3, "sine"), K(6, 0.1, "sine"), K(9, 0.3, "sine"), K(12, 0.1, "sine")],
  },
});
/** sit down (on a chair/bench about 1 stud high: hips drop, legs stick straight forward, hands rest forward) and stay seated */
clips.add("sit", {
  tracks: {
    rootY: [K(0, 0), K(10, -1.05, "smooth")],
    ...both("hipPitch", [K(0, 0), K(10, 88, "smooth")]),
    ...both("hipRoll", [K(0, 0), K(10, 6, "sine")]),
    torsoPitch: [K(0, 0), K(6, 14, "sine"), K(12, 4, "sine")],
    ...both("shoulderPitch", [K(0, 0), K(6, 52, "sine"), K(12, 30, "sine")]),
    ...both("shoulderRoll", [K(0, 0), K(12, 10, "sine")]),
    headPitch: [K(0, 0), K(6, 10, "sine"), K(12, 2, "sine")],
  },
});
/** lie down on the back to sleep and stay there (pair with the sleeping face); rootY lifts the body half-thickness off the floor */
clips.add("sleepLie", {
  tracks: {
    torsoPitch: [K(0, 0), K(7, 10, "sine"), K(20, -88, "smooth")],
    rootY: [K(0, 0), K(20, 0.55, "smooth")],
    ...both("shoulderPitch", [K(0, 0), K(10, 46, "sine"), K(22, 12, "sine")]),
    ...both("shoulderRoll", [K(0, 0), K(22, 26, "sine")]),
    ...both("hipPitch", [K(0, 0), K(8, 30, "sine"), K(20, 2, "sine")]),
    ...both("hipRoll", [K(0, 0), K(22, 7, "sine")]),
    headPitch: [K(0, 0), K(20, 10, "sine")],
    headRoll: [K(0, 0), K(22, 9, "sine")],
  },
});
