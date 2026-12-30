import { AnimationClip, AnimationMixer, Bone, BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute, LoopRepeat, Matrix4, MeshPhysicalMaterial, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, Sphere, Vector3, VectorKeyframeTrack, type AnimationAction } from 'three';

export type CastId = 'runner' | 'asthma' | 'parent' | 'child' | 'commuter' | 'rider' | 'worker' | 'gardener' | 'photographer';
export type ClipId = 'idle' | 'walk' | 'run' | 'wave' | 'cheer' | 'sit' | 'floor' | 'hammer' | 'dig' | 'hold';
interface Rig { bones: Record<string, { p: string | null; at: [number, number, number]; rot: [number, number, number, number] }>; clips: Record<string, { t: number; n: number; hip: number[]; q: Record<string, number[]> }> }

const BASE = `${import.meta.env.BASE_URL}cast/`;
const get = async (f: string) => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(`${f} ${r.status}`); return r; };
let rig: Promise<{ rig: Rig; clips: Map<string, AnimationClip> }> | null = null;
/** Track names cannot hold dots, so "upperarm.l" becomes "upperarm_l". */
const safe = (n: string) => n.replace('.', '_');

const loadRig = () => (rig ??= get('clips.json').then((r) => r.json() as Promise<Rig>).then((r) => ({
  rig: r,
  clips: new Map(Object.entries(r.clips).map(([id, c]) => {
    const times = Array.from({ length: c.n }, (_, i) => (i / (c.n - 1)) * c.t);
    return [id, new AnimationClip(id, c.t, [new VectorKeyframeTrack('hips.position', times, c.hip), ...Object.entries(c.q).map(([b, q]) => new QuaternionKeyframeTrack(`${safe(b)}.quaternion`, times, q.map((v) => v / 1000)))])];
  })),
})).catch((e: unknown) => { rig = null; throw e; }));

/** Extra bones that KayKit's rig does not have: two eyelids and the brows. */
const FACE: Record<string, [number, number, number]> = { 'lid.l': [0.052, 1.675, 0.126], 'lid.r': [-0.052, 1.675, 0.126], brow: [0, 1.73, 0.13] };

/** Printed cloth, drawn per pixel so edges stay sharp however close you look. Numbers match scripts/cast/people.py. */
const CLOTH = `
float ed(float d) { float w = fwidth(d); return smoothstep(w, -w, d); }
vec3 ink(vec3 c, vec3 to, float base) { return to * clamp(dot(c, vec3(0.34)) / base, 0.35, 1.0); }
vec3 cloth(vec3 c, vec3 p, int k) {
  float x = abs(p.x);
  if (k == 1) { float s = 0.112 - 0.9 * pow(p.y - 1.17, 2.0) - 0.004; return mix(c, ink(c, vec3(1.0, 0.45, 0.04), 0.33), ed(s - x) * step(p.y, 1.36)); }
  if (k == 2) { float a = ed(0.35 - sin(p.x * 95.0)) + ed(0.35 - sin(p.y * 95.0 + 1.2)); vec3 t = mix(c, c * vec3(0.75, 0.30, 0.18), 0.42 * a); return mix(t, c * 1.35, 0.5 * (ed(0.985 - sin(p.x * 95.0 + 2.9)) + ed(0.985 - sin(p.y * 95.0 + 4.1)))); }
  if (k == 3) return mix(c, ink(c, vec3(0.95), 0.27), ed(0.1 - sin(p.y * 82.0)));
  if (k == 4) { float b = ed(x - 0.007) * step(0.0, p.z); vec3 t = mix(c, c * 0.55, b); float d = length(vec2(x - 0.034, mod(p.y + 0.02, 0.095) - 0.0475)); return mix(t, vec3(0.10, 0.05, 0.02), ed(d - 0.0085) * step(0.06, p.z) * step(p.y, 1.24)); }
  if (k == 5) { vec3 d = ink(c, vec3(0.018, 0.021, 0.028), 0.24); vec3 t = mix(d, c, ed(1.235 - p.y)); t = mix(t, ink(c, vec3(0.92), 0.24), max(ed(abs(p.y - 1.228) - 0.020) * step(x, 0.2), ed(abs(x - 0.355) - 0.014) * step(1.2, p.y))); return mix(t, vec3(0.55), ed(x - 0.0035) * step(0.0, p.z)); }
  if (k == 6) { float b = max(ed(abs(p.y - 1.06) - 0.021), ed(abs(x - 0.098) - 0.015) * step(1.08, p.y)); return mix(c, ink(c, vec3(0.80, 0.86, 0.88), 0.36), b); }
  if (k == 7) { vec2 q = vec2(atan(p.x, p.z + 0.001) * 0.17 + p.x * 0.4, p.y) * 26.0; q.x += 0.5 * mod(floor(q.y), 2.0); return mix(c, ink(c, vec3(1.0, 0.76, 0.38), 0.12), ed(length(fract(q) - 0.5) - 0.19)); }
  if (k == 8) { float d = max(x - 0.080, abs(p.y - 0.945) - 0.058); return mix(c, ink(c, vec3(0.75, 0.65, 0.42), 0.10), ed(abs(d) - 0.0028)); }
  if (k == 9) return mix(c, ink(c, vec3(0.92), 0.24), ed(abs(x - 0.030) - 0.011) * step(1.72, p.y));
  if (k == 10) { float r = length(p.xz - vec2(0.0, 0.010)), b = ed(abs(p.y - 1.788) - 0.017) * step(r, 0.20); vec3 t = c * (0.93 + 0.10 * sin(r * 520.0) * sin(atan(p.x, p.z) * 60.0)); return mix(t, ink(c, vec3(0.66, 0.075, 0.045), 0.5), b); }
  return c;
}
`;
function material(): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 0, sheen: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough; attribute float pat; varying float vRough; varying float vPat; varying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = rough; vPat = pat; vBind = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough; varying float vPat; varying vec3 vBind;\n' + CLOTH)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = cloth(diffuseColor.rgb, vBind, int(vPat + 0.5));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;')
      // Skin and cloth let a little warm light through where they turn away from the sun.
      .replace('#include <opaque_fragment>', `float soft = smoothstep(0.1, 0.45, vRough); float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0); outgoingLight += diffuseColor.rgb * soft * (vec3(0.05, 0.02, 0.014) + edge * vec3(0.16, 0.13, 0.12));
#include <opaque_fragment>`);
  };
  return m;
}
let shared: MeshPhysicalMaterial | null = null;
const shapes = new Map<CastId, Promise<{ geo: BufferGeometry; bones: string[]; size: number; head: number }>>();
const loadShape = (id: CastId) => {
  let p = shapes.get(id);
  if (!p) {
    p = get(`${id}.bin`).then((r) => r.arrayBuffer()).then((buf) => {
      const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { v: number; t: number; bones: string[]; size?: number; head?: number }, V = head.v;
      let o = 4 + n;
      const q = new Int16Array(buf, o, V * 3), pos = new Float32Array(V * 3); for (let i = 0; i < pos.length; i++) pos[i] = q[i]! / 16000;
      o += V * 6; o += V % 2 ? 2 : 0;
      const nor = new Int8Array(buf, o, V * 4), pat = new Uint8Array(V); for (let i = 0; i < V; i++) pat[i] = nor[i * 4 + 3]!; o += V * 4;
      const cr = new Uint8Array(buf, o, V * 4), col = new Float32Array(V * 3), rough = new Uint8Array(V); o += V * 4;
      for (let i = 0; i < V; i++) { for (let k = 0; k < 3; k++) col[i * 3 + k] = (cr[i * 4 + k]! / 255) ** 2.2; rough[i] = cr[i * 4 + 3]!; }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new InterleavedBufferAttribute(new InterleavedBuffer(nor, 4), 3, 0, true)); g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('pat', new BufferAttribute(pat, 1)); g.setAttribute('rough', new BufferAttribute(rough, 1, true));
      g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(buf, o, V * 4), 4)); o += V * 4;
      g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(buf, o, V * 4), 4, true)); o += V * 4;
      g.setIndex(new BufferAttribute(new Uint16Array(buf, o, head.t * 3), 1));
      g.boundingSphere = new Sphere(new Vector3(0, 1, 0), 1.6);
      return { geo: g, bones: head.bones, size: head.size ?? 1, head: head.head ?? 1 };
    });
    shapes.set(id, p); p.catch(() => shapes.delete(id));
  }
  return p;
};

/** One living character: a body, a clip that can cross-fade, and a face that blinks and looks around. */
export class Actor {
  readonly root = new Group();
  readonly bones: Record<string, Bone> = {};
  readonly mesh: SkinnedMesh;
  private mixer: AnimationMixer;
  private clips: Map<string, AnimationClip>;
  private action: AnimationAction | null = null;
  private blink = 1 + Math.random() * 3;
  private t = Math.random() * 10;
  clip: ClipId = 'idle';
  /** Where to look, radians: left and right, up and down. */
  look = { x: 0, y: 0 };
  private gaze = { x: 0, y: 0 };
  /** Fixes the pose by hand after the clip has played, for example to hold handlebars. */
  pose: ((b: Record<string, Bone>, t: number) => void) | null = null;

  constructor(shape: Awaited<ReturnType<typeof loadShape>>, rg: Awaited<ReturnType<typeof loadRig>>) {
    const world: Record<string, Matrix4> = {}, one = new Vector3(1, 1, 1);
    for (const n of shape.bones) {
      const b = (this.bones[n] = new Bone()), r = rg.rig.bones[n], up = r ? r.p : 'head';
      b.name = safe(n);
      const at = r ? r.at : FACE[n]!, rot = r ? r.rot : ([0, 0, 0, 1] as const);
      world[n] = new Matrix4().compose(new Vector3(...at), new Quaternion(...rot), one);
      const local = up ? world[up]!.clone().invert().multiply(world[n]!) : world[n]!;
      local.decompose(b.position, b.quaternion, b.scale);
      if (up) this.bones[up]!.add(b); else this.root.add(b);
    }
    if (shape.head !== 1) this.bones.head!.scale.setScalar(shape.head);
    this.mesh = new SkinnedMesh(shape.geo, (shared ??= material()));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.bind(new Skeleton(shape.bones.map((n) => this.bones[n]!), shape.bones.map((n) => world[n]!.clone().invert())), new Matrix4());
    this.root.add(this.mesh);
    this.root.scale.setScalar(shape.size);
    this.clips = rg.clips;
    this.mixer = new AnimationMixer(this.root);
    this.play('idle', 0);
  }
  play(id: ClipId, fade = 0.35, speed = 1): void {
    const c = this.clips.get(id);
    if (!c || (this.action && this.clip === id)) { if (this.action) this.action.timeScale = speed; return; }
    const next = this.mixer.clipAction(c);
    next.reset().setLoop(LoopRepeat, Infinity).play(); next.timeScale = speed; next.enabled = true; next.setEffectiveWeight(1);
    if (this.action && fade) next.crossFadeFrom(this.action, fade, false); else this.action?.stop();
    this.action = next; this.clip = id;
  }
  update(dt: number): void {
    this.t += dt;
    this.mixer.update(dt);
    const k = 1 - Math.exp(-dt * 6), h = this.bones.head!, l = this.bones['lid.l']!, r = this.bones['lid.r']!, b = this.bones.brow!;
    this.gaze.x += (this.look.x - this.gaze.x) * k; this.gaze.y += (this.look.y - this.gaze.y) * k;
    h.rotateY(this.gaze.x); h.rotateX(-this.gaze.y);
    this.pose?.(this.bones, this.t);
    this.blink -= dt;
    if (this.blink < -0.17) this.blink = 1.6 + Math.random() * 3.6;
    const shut = this.blink < 0 ? Math.sin((Math.min(0.17, -this.blink) / 0.17) * Math.PI) : 0;
    l.rotation.x = r.rotation.x = shut * 1.5;
    b.position.y = b.userData.y ??= b.position.y; b.position.y += Math.max(0, Math.sin(this.t * 0.7) - 0.85) * 0.05;
  }
  dispose(): void { this.mixer.stopAllAction(); this.mesh.skeleton.dispose(); }
}
export const loadActor = async (id: CastId): Promise<Actor> => { const [s, r] = await Promise.all([loadShape(id), loadRig()]); return new Actor(s, r); };
