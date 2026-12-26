// Post chain: scene (HDR, linear, MSAA x4) -> AO -> selective bloom -> depth of field -> tone map + sRGB
// -> display-space grade. DOF is opt-in per look: the town looks enable a subtle background blur, the
// reference-calibrated looks leave it off. No grain or chromatic aberration: the reference has none.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
export interface PostParams {
  /** "none" | "aces" | "agx" | "neutral" | "reinhard" */
  toneMapping: string;
  exposure: number;
  bloom: { strength: number; radius: number; threshold: number };
  /** ambient occlusion (contact darkening in creases and under feet). radius in studs; omit or intensity 0 = off */
  ao?: { radius: number; intensity: number };
  /**
   * Depth of field / background blur. Omit (or maxBlur 0) = off.
   * Focus, in priority order: `focus` (fixed distance from camera, studs), else the distance to
   * `focusPoint` (world xyz, re-measured every frame, so a moving camera/actor stays sharp), else
   * the distance to [0, 2, 0] where story actors stand. The reel program fills `focusPoint` with the
   * first actor's live position unless the shot sets camera.focus or the look pins focus/focusPoint.
   * Settable per shot via lookOverrides.post.dof (the whole post object) or camera.focus in shots.json.
   */
  dof?: {
    focus?: number;
    focusPoint?: [number, number, number];
    /** blur growth away from the focal plane; 1 = subtle default, 0 = off, ~2 = strong */
    strength?: number;
    /** widest blur radius as a fraction of frame width (default 0.0038, about 4px at 1080 wide) */
    maxBlur?: number;
  };
  /** Display-space grade applied after tone mapping + sRGB encoding (like a video grade). */
  grade: {
    saturation: number;
    contrast: number;
    /** screen-blended into RGB (0..1 display units): lifts blacks / tints shadows */
    lift: [number, number, number];
    /** multiplies RGB: tints highlights */
    gain: [number, number, number];
    gamma: number;
    vignette: number;
  };
}

const TONE: Record<string, THREE.ToneMapping> = {
  none: THREE.NoToneMapping,
  aces: THREE.ACESFilmicToneMapping,
  agx: THREE.AgXToneMapping,
  neutral: THREE.NeutralToneMapping,
  reinhard: THREE.ReinhardToneMapping,
};

/** Final display-space grade: gain -> lift -> gamma -> contrast -> saturation -> vignette. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uLift: { value: new THREE.Vector3() },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uGamma: { value: 1 },
    uVignette: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation, uContrast, uGamma, uVignette;
    uniform vec3 uLift, uGain;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = c * uGain + uLift * (1.0 - c);
      c = pow(max(c, 0.0), vec3(1.0 / uGamma));
      c = (c - 0.5) * uContrast + 0.5;
      float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(y), c, uSaturation);
      vec2 d = vUv - 0.5;
      c *= 1.0 - uVignette * dot(d, d) * 2.0;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/**
 * Hide everything that must not write depth (sprites, points, lines, transparent or depthWrite:false
 * materials: sky dome, glows, glass, mist) while a pass re-renders the scene with an override material,
 * or those occlude like solid walls/rectangles. Returns the hidden objects for restoreHidden().
 */
const hideNonDepth = (scene: THREE.Scene): THREE.Object3D[] => {
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    const mats = m ? (Array.isArray(m) ? m : [m]) : [];
    const skip = (o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || mats.some((x) => x.transparent || !x.depthWrite);
    if (skip && o.visible) { o.visible = false; hidden.push(o); }
  });
  return hidden;
};
const restoreHidden = (hidden: THREE.Object3D[]) => hidden.forEach((o) => (o.visible = true));

/**
 * Depth of field: one depth prepass (override material, non-depth objects hidden), then a 24-tap
 * golden-spiral gather whose radius follows the circle of confusion. CoC uses reciprocal distance
 * (|1/focus - 1/dist|), so wide/drone shots barely blur while close-ups melt the background, and
 * foreground blur is scaled down (near props soften, they do not smear). Taps whose own CoC differs
 * from the centre pixel are down-weighted, which keeps sharp actors from bleeding into blurred
 * backgrounds. Runs in linear HDR before tone mapping, after bloom, so practicals blur with the scene.
 * Limits: transparent/glass/glow objects take the depth of whatever is behind them; alpha-tested
 * cutouts depth-test as solid quads; it is a gather, so very strong settings halo at depth edges.
 */
class DofPass extends Pass {
  private depthTarget: THREE.WebGLRenderTarget;
  private depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, blending: THREE.NoBlending });
  private material: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  private focusPoint = new THREE.Vector3();
  private oldClear = new THREE.Color();

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private post: PostParams, width: number, height: number) {
    super();
    this.depthTarget = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: this.depthTarget.texture },
        uFocus: { value: 14 },
        uStrength: { value: 12 },
        uMaxBlur: { value: 0.0038 },
        uAspect: { value: width / height },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tDepth;
        uniform float uFocus, uStrength, uMaxBlur, uAspect, uNear, uFar;
        varying vec2 vUv;
        float viewDistance(vec2 uv) {
          float depth = dot(texture2D(tDepth, uv), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
          return (uNear * uFar) / (uFar - (uFar - uNear) * depth);
        }
        float coc(float dist) {
          float c = uStrength * abs(1.0 / uFocus - 1.0 / max(dist, uNear));
          if (dist < uFocus) c *= 0.65;
          c = clamp(c, 0.0, 1.0);
          return c * c * (3.0 - 2.0 * c);
        }
        void main() {
          vec3 centre = texture2D(tDiffuse, vUv).rgb;
          float c0 = coc(viewDistance(vUv));
          if (c0 < 0.01) { gl_FragColor = vec4(centre, 1.0); return; }
          float radius = uMaxBlur * c0;
          vec3 sum = centre;
          float weight = 1.0;
          for (int i = 0; i < 24; i++) {
            float fi = float(i);
            float ang = fi * 2.39996;
            float rr = sqrt((fi + 0.5) / 24.0) * radius;
            vec2 off = vec2(cos(ang) * rr, sin(ang) * rr * uAspect);
            vec2 uv = vUv + off;
            float ct = coc(viewDistance(uv));
            float w = 0.25 + 0.75 * clamp(1.0 - abs(ct - c0) * 1.6, 0.0, 1.0);
            sum += texture2D(tDiffuse, uv).rgb * w;
            weight += w;
          }
          gl_FragColor = vec4(sum / weight, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const dof = this.post.dof ?? {};
    // focus is re-measured every frame: a tracking camera or walking actor stays sharp
    const focus = dof.focus ?? this.camera.position.distanceTo(this.focusPoint.fromArray(dof.focusPoint ?? [0, 2, 0]));
    const u = this.material.uniforms;
    u.uFocus.value = Math.max(0.5, focus);
    u.uStrength.value = 12 * (dof.strength ?? 1);
    u.uMaxBlur.value = dof.maxBlur ?? 0.0038;
    u.uNear.value = this.camera.near;
    u.uFar.value = this.camera.far;
    u.tDiffuse.value = readBuffer.texture;

    // depth prepass: white clear = far plane, so sky/background blur as distant
    const hidden = hideNonDepth(this.scene);
    const oldBackground = this.scene.background;
    const oldOverride = this.scene.overrideMaterial;
    const oldAutoClear = renderer.autoClear;
    renderer.getClearColor(this.oldClear);
    const oldClearAlpha = renderer.getClearAlpha();
    this.scene.background = null;
    this.scene.overrideMaterial = this.depthMaterial;
    renderer.autoClear = false;
    renderer.setClearColor(0xffffff);
    renderer.setClearAlpha(1);
    renderer.setRenderTarget(this.depthTarget);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.scene.overrideMaterial = oldOverride;
    this.scene.background = oldBackground;
    restoreHidden(hidden);
    renderer.setClearColor(this.oldClear);
    renderer.setClearAlpha(oldClearAlpha);
    renderer.autoClear = oldAutoClear;

    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.quad.render(renderer);
  }

  override setSize(width: number, height: number): void {
    this.depthTarget.setSize(width, height);
    this.material.uniforms.uAspect.value = width / height;
  }

  override dispose(): void {
    this.depthTarget.dispose();
    this.depthMaterial.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}

/** tone mapping lives on the renderer, so it is re-applied whenever the active shot changes */
export function applyToneMapping(gl: THREE.WebGLRenderer, post: PostParams): void {
  gl.setPixelRatio(1);
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = TONE[post.toneMapping] ?? THREE.NoToneMapping;
  gl.toneMappingExposure = post.exposure;
  gl.shadowMap.enabled = true;
  // PCFShadowMap is the soft mode in three r187: it Vogel-samples over shadow.radius texels.
  // PCFSoftShadowMap is deprecated there and falls back to hard BASIC shadows, so do not "upgrade" to it.
  gl.shadowMap.type = THREE.PCFShadowMap;
}

/**
 * Scene (HDR, linear, MSAA x4) -> AO -> bloom -> DOF -> tone map + sRGB -> grade.
 * Returns a composer; call composer.render() once per frame.
 */
export function makePipeline(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  post: PostParams,
): EffectComposer {
  applyToneMapping(gl, post);

  const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(gl, target);
  composer.setPixelRatio(1);
  composer.setSize(width, height);
  composer.addPass(new RenderPass(scene, camera));
  if (post.ao && post.ao.intensity > 0) {
    // The pass builds its sampling-noise texture from Math.random, which differs in every render tab. Feed it a
    // seeded generator while it is constructed so every tab gets the same texture.
    const realRandom = Math.random;
    let s = 0x2f6e2b1;
    Math.random = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const ao = new GTAOPass(scene, camera, width, height);
    Math.random = realRandom;
    // The pass re-renders the scene with a normal material. Sprites, transparent objects and anything that does not
    // write depth (sky dome, glows, mist) must sit that out, or they occlude like solid walls.
    const pass = ao as unknown as { _overrideVisibility: () => void; _restoreVisibility: () => void };
    let hidden: THREE.Object3D[] = [];
    pass._overrideVisibility = () => { hidden = hideNonDepth(scene); };
    pass._restoreVisibility = () => restoreHidden(hidden);
    ao.updateGtaoMaterial({ radius: post.ao.radius, distanceExponent: 1, thickness: 1, scale: 1, samples: 16 });
    ao.blendIntensity = post.ao.intensity;
    composer.addPass(ao);
  }
  if (post.bloom.strength > 0) {
    composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(width, height), post.bloom.strength, post.bloom.radius, post.bloom.threshold),
    );
  }
  if (post.dof && (post.dof.maxBlur ?? 0.0038) > 0 && (post.dof.strength ?? 1) > 0 && (camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    composer.addPass(new DofPass(scene, camera as THREE.PerspectiveCamera, post, width, height));
  }
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uSaturation.value = post.grade.saturation;
  grade.uniforms.uContrast.value = post.grade.contrast;
  grade.uniforms.uLift.value.set(...post.grade.lift);
  grade.uniforms.uGain.value.set(...post.grade.gain);
  grade.uniforms.uGamma.value = post.grade.gamma;
  grade.uniforms.uVignette.value = post.grade.vignette;
  composer.addPass(grade);
  return composer;
}
