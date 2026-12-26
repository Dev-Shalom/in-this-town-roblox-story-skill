// The blocky avatar, measured on the reference (reconstruction report B, section 1).
// Units are studs. Feet at y = 0, facing +Z. "L" = the left of the character = +X.
//   legs 1x2x1 (y 0..2), torso 2x2x1 (y 2..4), arms 1x2x1 hanging from the torso top corners,
//   head = rounded cylinder r 0.6, 1.2 tall, sitting on the torso with no neck. Box edges are hard (no bevel).
// Arms and legs are two 1-stud segments hinged at the elbow/knee (lower segment a touch narrower, so the
// joint reads when bent and the boxes do not clip); at rest the silhouette is the old single box.
import * as THREE from "three";
import type { CharacterDef } from "../../schema/cast";
import type { Pose } from "../anim/clips";
import { faceKey, type FaceOpts } from "./faces";
import { buildHair } from "./hair";
import { armSide, headTexture, legSide, torsoFront, torsoSide } from "./outfits";

const HEAD_PROFILE: [number, number][] = [[0, 0], [0.36, 0], [0.52, 0.06], [0.59, 0.18], [0.6, 0.3], [0.6, 0.92], [0.57, 1.06], [0.48, 1.16], [0.32, 1.2], [0, 1.2]];
let HEAD: THREE.BufferGeometry | null = null;
export const headGeometry = () => {
  if (HEAD) return HEAD;
  // phiStart = -PI puts u = 0.5 at the front (+Z); v is remapped to be linear in height
  HEAD = new THREE.LatheGeometry(HEAD_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 40, -Math.PI, Math.PI * 2);
  const pos = HEAD.getAttribute("position"), uv = HEAD.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / 1.2);
  HEAD.computeVertexNormals();
  return HEAD;
};
/** one 1-stud limb segment; its side UVs sample the matching half of the 1x2 limb texture (v=1 is the shoulder/hip) */
const segment = (w: number, d: number, upper: boolean) => {
  const g = new THREE.BoxGeometry(w, 1, d), uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setY(i, (upper ? 0.5 : 0) + uv.getY(i) * 0.5);
  return g;
};
const ARM_UP = segment(1, 1, true), ARM_LO = segment(0.92, 0.94, false);
const LEG_UP = segment(0.975, 1, true), LEG_LO = segment(0.9, 0.94, false); // legs touch; a hairline gap reads as the seam
const TORSO = new THREE.BoxGeometry(2, 2, 1);
/** real point lights are budgeted per scene (forward renderer: every light costs every fragment);
 *  avatars past the budget keep the emissive face fill below, so faces still read at night */
const FACE_LIGHT_BUDGET = 6;
const ROUGH = 0.85; // avatars are matte: no visible specular in the reference
const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: ROUGH, metalness: 0, ...o });
const d2r = Math.PI / 180;

export class Avatar {
  readonly root = new THREE.Group(); // place and yaw this
  private lean = new THREE.Group(); // torsoPitch + rootY
  private head = new THREE.Group();
  private shoulder: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private elbow: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private hip: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private knee: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private headMat: THREE.MeshStandardMaterial;
  private expression = "";
  /** warm key light riding in front of the face (child of the head, so it follows head turns).
   *  Starts off and is switched on by the first setPose once attached to a scene, if that scene is
   *  under FACE_LIGHT_BUDGET; use setFaceLight to force it. No shadow: it is a fill, not a sun. */
  readonly faceLight = new THREE.PointLight("#ffd9ae", 1.35, 5.5, 2);
  private faceLightMode: "auto" | "on" | "off" = "auto";
  private faceLightDecided = false;

  constructor(readonly def: CharacterDef, expression = "neutralTalk") {
    const { skin, outfit } = def;
    this.root.add(this.lean);
    const shadow = (m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; return m; };

    // torso material order: +x, -x, +y, -y, +z (front), -z
    const side = mat({ map: torsoSide(outfit.torso) }), top = mat({ color: outfit.torso.color });
    const torso = shadow(new THREE.Mesh(TORSO, [side, side, top, top, mat({ map: torsoFront(outfit.torso) }), side]));
    torso.position.y = 3;
    this.lean.add(torso);
    if(def.hair.style==="bob"||def.hair.style==="curly"){
      const cloth=mat({color:def.hair.style==="bob"?"#ffc054":"#e5abbc"});
      const scarf=shadow(new THREE.Mesh(new THREE.TorusGeometry(.76,.16,10,32),cloth));
      scarf.rotation.x=1.51;scarf.scale.y=.83;scarf.position.y=3.97;this.lean.add(scarf);
      for(const side of [-1,1]){
        const fold=shadow(new THREE.Mesh(new THREE.BoxGeometry(.31,side>0?.76:.53,.13),cloth));
        fold.position.set(.23+side*.13,3.62,.613+side*.023);fold.rotation.z=side*.23;this.lean.add(fold);
      }
    }

    const armM = mat({ map: armSide(outfit, skin) }), armTop = mat({ color: outfit.sleeves?.color ?? outfit.torso.color }), hand = mat({ color: skin });
    const legM = mat({ map: legSide(outfit, skin) }), legTop = mat({ color: outfit.legs.color }), sole = mat({ color: outfit.legs.shoes ?? "#0c0a0e" });
    for (const s of ["L", "R"] as const) {
      const sx = s === "L" ? 1 : -1;
      // shoulder pivot at the top corner of the torso; the arm hangs outside it, hinged at the elbow
      this.shoulder[s].position.set(sx * 1, 4, 0);
      this.shoulder[s].rotation.order = "ZXY";
      const upperArm = shadow(new THREE.Mesh(ARM_UP, [armM, armM, armTop, armM, armM, armM]));
      upperArm.position.set(sx * 0.5, -0.5, 0);
      this.shoulder[s].add(upperArm);
      this.elbow[s].position.set(sx * 0.5, -1, 0);
      const forearm = shadow(new THREE.Mesh(ARM_LO, [armM, armM, armM, hand, armM, armM]));
      forearm.position.y = -0.5;
      this.elbow[s].add(forearm);
      this.shoulder[s].add(this.elbow[s]);
      this.lean.add(this.shoulder[s]);
      // hip pivot at the torso bottom, hinged at the knee
      this.hip[s].position.set(sx * 0.5, 2, 0);
      const thigh = shadow(new THREE.Mesh(LEG_UP, [legM, legM, legTop, legM, legM, legM]));
      thigh.position.y = -0.5;
      this.hip[s].add(thigh);
      this.knee[s].position.y = -1;
      const shin = shadow(new THREE.Mesh(LEG_LO, [legM, legM, legM, sole, legM, legM]));
      shin.position.y = -0.5;
      this.knee[s].add(shin);
      this.hip[s].add(this.knee[s]);
      this.lean.add(this.hip[s]);
    }

    this.head.position.set(0, 4.035, 0);
    this.head.scale.setScalar(1.27);
    // emissive-ish fill: the face texture is its own emissive map, so skin lifts a warm step at night
    // while the near-black ink of the features stays dark. Cheap (no light), always on, subtle by day.
    this.headMat = mat({ roughness: 0.7, emissive: "#ffdcbc", emissiveIntensity: 0.16 });
    this.head.add(shadow(new THREE.Mesh(headGeometry(), this.headMat)));
    this.head.add(buildHair(def.hair.style, def.hair.color));
    // key light up and to the character's left of the face, ~1.4 studs off it once head scale applies;
    // short reach (5.5) so it models the face and chest, not the room
    this.faceLight.position.set(0.5, 1.02, 1.45);
    this.faceLight.visible = false;
    this.faceLight.userData.faceKeyLight = true;
    this.head.add(this.faceLight);
    this.lean.add(this.head);
    this.setExpression(expression);
  }

  /** hide everything but the head (used by the expression sheet); the key light goes off too,
   *  so a sheet of heads does not become a sheet of point lights */
  showOnlyHead() {
    for (const c of this.lean.children) c.visible = c === this.head;
    this.setFaceLight(false);
  }

  /** force the face key light on/off, or set its intensity (0 = off). Overrides the per-scene budget. */
  setFaceLight(v: boolean | number) {
    if (typeof v === "number") this.faceLight.intensity = Math.max(0, v);
    this.faceLight.visible = typeof v === "number" ? v > 0 : v;
    this.faceLightMode = this.faceLight.visible ? "on" : "off";
    this.faceLightDecided = true;
  }

  /** first posed frame in a scene: claim a light slot if the scene is under budget, else stay emissive-only.
   *  Posed actors claim slots in pose order; unposed background avatars never claim one. */
  private decideFaceLight() {
    if (this.faceLightDecided || this.faceLightMode !== "auto") return;
    let top: THREE.Object3D = this.root;
    while (top.parent) top = top.parent;
    if (!(top as THREE.Scene).isScene) return; // not attached yet: decide on a later pose (duck-typed: instanceof breaks across duplicate three copies)
    let lit = 0;
    top.traverse((o) => { if (o !== this.faceLight && o.userData.faceKeyLight && o.visible) lit++; });
    this.faceLight.visible = lit < FACE_LIGHT_BUDGET;
    // a scaled-up avatar holds its light further off the face; intensity follows the square of that
    const s = this.head.getWorldScale(new THREE.Vector3()).y / 1.27;
    this.faceLight.intensity = 1.35 * s * s;
    this.faceLightDecided = true;
  }

  /** swap the whole face decal (instant, as in the reference) */
  setExpression(name: string, opts?: FaceOpts) {
    const key = faceKey(name, opts);
    if (key === this.expression) return;
    this.expression = key;
    this.headMat.map = headTexture(this.def.skin, name, opts);
    this.headMat.emissiveMap = this.headMat.map; // the fill follows the face, ink included
    this.headMat.needsUpdate = true;
  }

  /**
   * Apply a pose (degrees, root offsets in studs). Missing channels are 0 = rest.
   * Channels: L/R.shoulderPitch/Roll/Yaw (yaw swings a raised arm sideways; + moves the hand toward +X,
   * so for the right arm + is across the body), L/R.elbowPitch (+ bends the forearm forward/up from the
   * upper arm, clamped -10..145), L/R.hipPitch/Roll (roll splays the leg outward), L/R.kneePitch
   * (+ bends the shin backward, heel toward the seat, clamped 0..150; hipPitch 90 + kneePitch 90 = sitting),
   * headPitch/Yaw/Roll, torsoPitch (lean; pivots at the feet, so +-90 lays the whole body down),
   * torsoYaw (turns the whole body inside its root heading), torsoRoll (side lean / fall sideways),
   * rootX/rootY/rootZ (offset inside the root, e.g. jump height, stepping back from a door).
   * Missing elbow/knee channels are 0 = straight limb, so older clips pose exactly as before.
   */
  setPose(p: Pose) {
    this.decideFaceLight();
    const v = (k: string) => p[k] ?? 0;
    const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
    for (const s of ["L", "R"] as const) {
      const sx = s === "L" ? 1 : -1;
      const pitch = v(`${s}.shoulderPitch`), roll = v(`${s}.shoulderRoll`);
      // roll always opens the arm outward, whether it hangs down or points up
      this.shoulder[s].rotation.set(-pitch * d2r, v(`${s}.shoulderYaw`) * d2r, sx * roll * d2r * (Math.tanh(3*Math.cos(pitch*d2r))));
      this.elbow[s].rotation.set(-clamp(v(`${s}.elbowPitch`), -10, 145) * d2r, 0, 0);
      this.hip[s].rotation.set(-v(`${s}.hipPitch`) * d2r, 0, sx * v(`${s}.hipRoll`) * d2r);
      this.knee[s].rotation.set(clamp(v(`${s}.kneePitch`), 0, 150) * d2r, 0, 0);
    }
    this.head.rotation.set(v("headPitch") * d2r, v("headYaw") * d2r, v("headRoll") * d2r, "YXZ");
    this.lean.rotation.set(v("torsoPitch") * d2r, v("torsoYaw") * d2r, v("torsoRoll") * d2r, "YXZ");
    this.lean.position.set(v("rootX"), v("rootY"), v("rootZ"));
  }

  /** attachment point at the end of an arm (for held props and hand VFX); rides the forearm, so props follow elbow bends */
  handAnchor(s: "L" | "R") {
    const a = new THREE.Object3D();
    a.position.set(0, -1, 0);
    this.elbow[s].add(a);
    return a;
  }
}
