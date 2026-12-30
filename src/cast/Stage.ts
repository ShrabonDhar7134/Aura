import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Points, PointsMaterial, Quaternion, Raycaster, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2, Vector3,
  WebGLRenderer, WebGLRenderTarget, type BufferGeometry as Geo, type Material, type Object3D, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mix, toHex, toLab, type Theme } from '../design/palette';
import type { ProfileId } from '../engine';
import { loadActor, type Actor } from './actor';
import { ride, scooter } from './scooter';

/** This hour, as the picture needs it. The camera faces north, so east is on the right and the sun crosses as it really does. */
export interface Light { theme: Theme; altitude: number; azimuth: number; cloud: number; rain: number; wind: number; visibility: number; pm25: number }
interface Beat { dt: number; t: number; e: Light; night: number }
interface Play { step: (b: Beat) => void; act: () => void; /** Metres a second the world slides past. */ pace?: number; actors: Actor[] }

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const PALE = toLab('#fff8ee');
const GROUND = `${import.meta.env.BASE_URL}ground/`;
type Cover = 'grass' | 'soil' | 'road' | 'sand' | 'slab';

/** One small film set: a character, a place that suits them, and this hour's real light on both. */
export class Stage {
  private gl: WebGLRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(30, 1, 0.1, 220);
  private sun = new DirectionalLight('#fff', 3);
  private hemi = new HemisphereLight('#fff', '#998', 1);
  private lamp = new PointLight('#ffcf8a', 0, 14, 1.6);
  private far = new Group();
  private rain: LineSegments;
  private stars: Points;
  private clouds = new Group();
  private windows: MeshStandardMaterial[] = [];
  private leaves: Object3D[] = [];
  private movers: { o: Object3D; span: number; k: number }[] = [];
  private lanes: { maps: Texture[]; tile: number; k: number }[] = [];
  private pmrem: PMREMGenerator;
  private envMap: WebGLRenderTarget | null = null;
  private lit = '';
  private backdrop: CanvasTexture;
  private paint: CanvasRenderingContext2D;
  private set: Play | null = null;
  private junk: { dispose: () => void }[] = [];
  private mats = new Map<string, MeshStandardMaterial>();
  private loader = new TextureLoader();
  private t = 0;
  private boost = 0;
  private wave = 0;
  private low: boolean;
  private gone = false;
  private photo: { target: WebGLRenderTarget; card: Group; k: number; cam: PerspectiveCamera } | null = null;
  readonly ready: Promise<void>;

  constructor(canvas: HTMLCanvasElement, who: ProfileId, low: boolean) {
    this.low = low; seed = 7;
    this.gl = new WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
    this.gl.toneMapping = NeutralToneMapping;
    this.gl.shadowMap.enabled = !low; this.gl.shadowMap.type = PCFShadowMap;
    this.pmrem = new PMREMGenerator(this.gl);
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; this.paint = c.getContext('2d')!;
    this.backdrop = new CanvasTexture(c); this.backdrop.colorSpace = SRGBColorSpace; this.scene.background = this.backdrop;
    this.scene.fog = new Fog('#fff', 16, 120);
    this.sun.castShadow = !low; this.sun.shadow.mapSize.set(1536, 1536); this.sun.shadow.normalBias = 0.025; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 3;
    Object.assign(this.sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 40 });
    this.lamp.position.set(1.4, 3, 2.4);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.lamp, this.far);
    const drops = new Float32Array(900 * 6); for (let i = 0; i < 900; i++) { const x = (rnd() - 0.5) * 16, y = rnd() * 7, z = (rnd() - 0.6) * 11; drops.set([x, y, z, x, y + 0.22, z], i * 6); }
    this.rain = new LineSegments(this.keep(new BufferGeometry().setAttribute('position', new BufferAttribute(drops, 3))), this.keep(new LineBasicMaterial({ color: '#e6f3fb', transparent: true, opacity: 0.55 })));
    this.rain.frustumCulled = false; this.scene.add(this.rain);
    const sky = new Float32Array(260 * 3); for (let i = 0; i < 260; i++) sky.set([(rnd() - 0.5) * 190, 8 + rnd() * 60, -120], i * 3);
    this.stars = new Points(this.keep(new BufferGeometry().setAttribute('position', new BufferAttribute(sky, 3))), this.keep(new PointsMaterial({ color: '#fff', size: 1.6, sizeAttenuation: false, transparent: true, fog: false })));
    this.scene.add(this.stars, this.clouds);
    for (let i = 0; i < 9; i++) this.clouds.add(this.puff((rnd() - 0.5) * 90, 11 + rnd() * 13, -62 - rnd() * 22));
    this.ready = this.build(who).then((s) => { if (this.gone) return; this.set = s; });
  }

  /* Building blocks */
  private keep<T extends { dispose: () => void }>(x: T): T { this.junk.push(x); return x; }
  private mat(color: string, rough = 0.85, metal = 0): MeshStandardMaterial { const k = `${color}${rough}${metal}`; let m = this.mats.get(k); if (!m) this.mats.set(k, (m = this.keep(new MeshStandardMaterial({ color, roughness: rough, metalness: metal })))); return m; }
  private put(geo: Geo, m: Material | string, x: number, y: number, z: number, to: Object3D = this.scene, rx = 0, ry = 0, rz = 0): Mesh { const o = new Mesh(this.keep(geo), typeof m === 'string' ? this.mat(m) : m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; to.add(o); return o; }
  private box(w: number, h: number, d: number, m: Material | string, x: number, y: number, z: number, to?: Object3D, r = 0.03) { return this.put(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z, to); }
  private rod(a: Vector3, b: Vector3, r: number, m: Material | string, to?: Object3D) { const o = this.put(new CylinderGeometry(r, r, a.distanceTo(b), 12), m, 0, 0, 0, to); o.position.lerpVectors(a, b, 0.5); o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize()); return o; }
  private tex(file: string, x: number, y: number, colour: boolean): Texture { const t = this.keep(this.loader.load(GROUND + file)); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(x, y); t.anisotropy = 8; if (colour) t.colorSpace = SRGBColorSpace; return t; }
  /** A strip of ground made from a photographed surface, sliding if the world moves. */
  private lane(kind: Cover, z0: number, z1: number, y = 0, tint = '#ffffff', tile = 2, k = 1, rough = 1): Mesh {
    const W = 120, d = z1 - z0, map = this.tex(`${kind}.jpg`, W / tile, d / tile, true), normalMap = this.tex(`${kind}-n.jpg`, W / tile, d / tile, false);
    this.lanes.push({ maps: [map, normalMap], tile, k });
    const o = this.put(new PlaneGeometry(W, d), this.keep(new MeshStandardMaterial({ map, normalMap, color: tint, roughness: rough })), 0, y, (z0 + z1) / 2, this.scene, -Math.PI / 2); o.castShadow = false; return o;
  }
  private slide(o: Object3D, span: number, k = 1): void { this.movers.push({ o, span, k }); }
  /** Lumpy, rounded shapes: hand-modelled rather than perfect spheres. */
  private lump(r: number, detail = 9, amt = 0.16): Geo {
    const g = mergeVertices(new IcosahedronGeometry(r, detail).deleteAttribute('normal').deleteAttribute('uv')), p = g.getAttribute('position') as BufferAttribute, v = new Vector3(), s = rnd() * 9;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const u = v.clone().normalize(), n = Math.sin(u.x * 5 + s) * Math.sin(u.y * 6 + s * 2) * Math.sin(u.z * 5 + s * 3) + 0.4 * Math.sin(u.x * 13 + s) * Math.sin(u.y * 12) * Math.sin(u.z * 14 + s); v.multiplyScalar(1 + n * amt * 1.6); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  }
  private leaf: BufferGeometry | null = null;
  private puff(x: number, y: number, z: number): Group { const g = new Group(), m = this.keep(new MeshStandardMaterial({ color: '#fff', roughness: 1, fog: false, transparent: true, emissive: '#fff', emissiveIntensity: 0.25 })); for (let i = 0; i < 5; i++) { const o = this.put(this.lump(1.6 + rnd() * 1.6, 7, 0.035), m, (i - 2) * 2.1, rnd() * 1.2, rnd(), g); o.scale.y = 0.62; o.castShadow = o.receiveShadow = false; } g.position.set(x, y, z); return g; }
  private tree(x: number, z: number, s = 1, tone = 0, to: Object3D = this.scene): Group {
    const g = new Group(), greens = ['#5f9a4a', '#4c8a4f', '#7aa84c', '#3f7d58'], crown = new Group();
    this.put(new CylinderGeometry(0.09, 0.17, 1.9, 10), '#76533a', 0, 0.95, 0, g);
    if (!this.leaf) { const l = new PlaneGeometry(0.13, 0.2, 2, 2), p = l.getAttribute('position') as BufferAttribute; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (Math.abs(p.getY(i)) > 0.05 ? 0.3 : 1), p.getY(i), -Math.abs(p.getX(i)) * 0.5); l.computeVertexNormals(); this.leaf = this.keep(l); }
    const per = this.low ? 60 : 190, m = new Matrix4(), v = new Vector3(), up = new Vector3(0, 0, 1), rot = new Quaternion(), c = new Color(), im = new InstancedMesh(this.leaf, this.keep(new MeshStandardMaterial({ roughness: 0.65, side: DoubleSide })), per * 7);
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, q = i ? 0.6 : 0, r = 0.74 - i * 0.045, at = new Vector3(Math.cos(a) * q, 2.35 + (i % 3) * 0.34, Math.sin(a) * q); this.put(this.lump(r), greens[(tone + (i > 3 ? 1 : 0)) % 4]!, at.x, at.y, at.z, crown);
      // Leaves stand off the crown, so its edge is leafy rather than smooth.
      for (let j = 0; j < per; j++) { const y = 1 - (2 * (j + 0.5)) / per, w = Math.sqrt(1 - y * y), f = j * 2.39996; v.set(Math.cos(f) * w, y, Math.sin(f) * w); rot.setFromUnitVectors(up, v.clone().add(new Vector3(rnd() - 0.5, rnd() * 0.9, rnd() - 0.5)).normalize()); const k = 0.8 + rnd() * 0.7; m.compose(v.clone().multiplyScalar(r * (0.98 + rnd() * 0.14)).add(at), rot, new Vector3(k, k, k)); im.setMatrixAt(n, m); im.setColorAt(n++, c.set(greens[(tone + (j % 2)) % 4]!).multiplyScalar(0.8 + rnd() * 0.65)); }
    }
    im.castShadow = !this.low; im.receiveShadow = true; im.frustumCulled = false; crown.add(im); this.keep(im);
    g.add(crown); this.leaves.push(crown); g.position.set(x, 0, z); g.scale.setScalar(s); to.add(g); return g;
  }
  private palm(x: number, z: number, h: number): Group {
    const g = new Group(), crown = new Group(), lean = (rnd() - 0.3) * 0.5; let at = new Vector3();
    for (let i = 1; i <= 7; i++) { const b = new Vector3(lean * (i / 7) ** 2, (h * i) / 7, 0); const o = this.rod(at, b.clone(), 0.13 - i * 0.008, i % 2 ? '#94714e' : '#866443', g); o.scale.y = 1.04; at = b; }
    const leaf = new PlaneGeometry(0.42, 1.9, 4, 9), p = leaf.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + 0.95) / 1.9, w = Math.sin(Math.min(1, v * 1.02) * Math.PI * 0.93 + 0.12), X = p.getX(i) * w; p.setXYZ(i, X, 0.42 * Math.sin(v * 2.2) - v * v * 0.62 - Math.abs(X) * 0.75, v * 1.9); } leaf.computeVertexNormals();
    const m = this.keep(new MeshStandardMaterial({ color: '#4f9650', roughness: 0.7, side: DoubleSide }));
    for (let i = 0; i < 11; i++) { const o = this.put(leaf, m, 0, 0, 0, crown, 0, (i / 11) * Math.PI * 2 + rnd() * 0.3); o.rotation.order = 'YXZ'; o.rotation.x = (i % 3) * 0.24 - 0.2; }
    for (let i = 0; i < 3; i++) this.put(new SphereGeometry(0.11, 12, 10), '#6b4a2d', Math.cos(i * 2.1) * 0.15, -0.1, Math.sin(i * 2.1) * 0.15, crown);
    crown.position.copy(at); g.add(crown); this.leaves.push(crown); g.position.set(x, 0, z); this.scene.add(g); return g;
  }
  private house(x: number, z: number, w: number, h: number, colour: string): Mesh {
    const c = document.createElement('canvas'), nx = Math.max(2, Math.round(w / 1.1)), ny = Math.max(2, Math.round(h / 1.3)); c.width = nx * 32; c.height = ny * 40; const g = c.getContext('2d')!, glow = document.createElement('canvas'); glow.width = c.width; glow.height = c.height; const q = glow.getContext('2d')!;
    g.fillStyle = colour; g.fillRect(0, 0, c.width, c.height); q.fillStyle = '#000'; q.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const X = i * 32 + 8, Y = j * 40 + 9; g.fillStyle = 'rgb(255 255 255 / 0.35)'; g.fillRect(X - 2, Y - 2, 20, 26); g.fillStyle = rnd() > 0.5 ? '#3f5866' : '#526e7b'; g.fillRect(X, Y, 16, 22); g.fillStyle = 'rgb(255 255 255 / 0.18)'; g.fillRect(X, Y, 16, 7); if (rnd() > 0.45) { q.fillStyle = rnd() > 0.3 ? '#ffc877' : '#ffe6b8'; q.fillRect(X, Y, 16, 22); } }
    const map = this.keep(new CanvasTexture(c)), em = this.keep(new CanvasTexture(glow)); map.colorSpace = em.colorSpace = SRGBColorSpace;
    const m = this.keep(new MeshStandardMaterial({ map, emissiveMap: em, emissive: '#fff', emissiveIntensity: 0, roughness: 0.8 })); this.windows.push(m);
    const o = this.put(new BoxGeometry(w, h, 3), m, x, h / 2, z); this.box(w + 0.2, 0.16, 3.2, '#e9e2d4', 0, h / 2, 0, o); return o;
  }
  /** Real blades along the near edge, so grass is not only a picture. */
  private blades(z0: number, z1: number, n: number, k: number, x0 = -11, x1 = 11, y = 0): void {
    if (this.low) n = Math.round(n * 0.4);
    for (let part = 0; part < 2; part++) {
      const im = new InstancedMesh(this.keep(new ConeGeometry(0.014, 0.17, 3)), this.mat(part ? '#7fae4f' : '#5d9343', 0.8), n / 2), m = new Matrix4();
      for (let i = 0; i < n / 2; i++) { m.makeRotationZ((rnd() - 0.5) * 0.8).setPosition(x0 + rnd() * (x1 - x0), y + 0.06, z0 + rnd() * (z1 - z0)); im.setMatrixAt(i, m); }
      im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im); if (k) this.slide(im, x1 - x0, k); if (k) { const twin = im.clone(); twin.position.x = x1 - x0; this.scene.add(twin); this.slide(twin, x1 - x0, k); }
    }
  }
  private lampPost(x: number, z: number): Group { const g = new Group(); this.put(new CylinderGeometry(0.04, 0.07, 3.4, 12), '#39434b', 0, 1.7, 0, g); this.box(0.7, 0.06, 0.08, '#39434b', 0.3, 3.4, 0, g); const m = this.keep(new MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffd08a', emissiveIntensity: 0 })); this.windows.push(m); this.box(0.34, 0.05, 0.13, m, 0.55, 3.35, 0, g); g.position.set(x, 0, z); this.scene.add(g); return g; }
  private view(x: number, y: number, z: number, lx: number, ly: number, lz: number, fov = 30): void { this.cam.userData = { at: new Vector3(x, y, z), to: new Vector3(lx, ly, lz) }; this.cam.fov = fov; }
  /** Many small painted parts become one mesh: the same look for one draw. */
  private bake(g: Group): Mesh {
    g.updateMatrixWorld(true); const back = g.matrixWorld.clone().invert(), parts: BufferGeometry[] = [];
    g.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; let q = m.geometry.clone().applyMatrix4(back.clone().multiply(m.matrixWorld)); if (q.index) q = q.toNonIndexed() as never; q.deleteAttribute('uv'); const c = (m.material as MeshStandardMaterial).color, n = q.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute('color', new BufferAttribute(a, 3)); parts.push(q); });
    const one = new Mesh(this.keep(mergeGeometries(parts)), (this.painted ??= this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })))); one.castShadow = one.receiveShadow = true; parts.forEach((q) => q.dispose()); g.clear(); g.add(one); return one;
  }
  private painted: MeshStandardMaterial | null = null;
  /** A mountain range as a real height field: ridges, gullies and snow above a line. */
  private range(z: number, w: number, d: number, tall: number, s0: number): void {
    const nx = 150, nz = 44, g = new PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2), p = g.getAttribute('position') as BufferAttribute, col = new Float32Array(p.count * 3), c = new Color();
    const ridge = (x: number, y: number) => { let v = 0, a = 1, f = 1, t = 0; for (let i = 0; i < 6; i++) { const n = Math.sin(x * f + s0 + i * 1.7 + Math.sin(y * f * 1.3 + i) * 1.1) * Math.cos(y * f * 1.1 - i * 2.3 + Math.sin(x * f * 0.8 + s0) * 0.9); v += a * (1 - Math.abs(n)) ** 2; t += a; a *= 0.5; f *= 2.05; } return v / t; };
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getZ(i), k = (y + d / 2) / d, h = tall * ridge(x * 0.05, y * 0.06) * Math.sin(Math.min(1, (1 - k) * 1.5) * Math.PI * 0.5) * (0.65 + 0.35 * Math.sin(x * 0.045 + s0)); p.setY(i, h - 0.4); }
    g.computeVertexNormals(); const n = g.getAttribute('normal'); for (let i = 0; i < p.count; i++) { const h = p.getY(i) / tall, flat = n.getY(i); c.set(h > 0.52 && flat > 0.45 ? '#f2f5f7' : flat > 0.72 && h < 0.4 ? '#6f8f62' : h > 0.4 ? '#8b8f92' : '#7a8576').toArray(col, i * 3); }
    g.setAttribute('color', new BufferAttribute(col, 3)); const o = this.put(g, this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 1 })), 0, 0, z); o.castShadow = o.receiveShadow = false;
  }
  private hand(a: Actor, tool: Object3D): void { tool.scale.setScalar(1 / a.root.scale.x); a.bones['hand.r']!.add(tool); }

  /* The eight sets */
  private async build(who: ProfileId): Promise<Play> {
    const [a, kid] = await Promise.all([loadActor(who), who === 'parent' ? loadActor('child') : null]);
    if (!this.gone) this.scene.add(a.root);
    const actors = kid ? [a, kid] : [a];
    const make: Record<ProfileId, () => Play> = {
      runner: () => {
        const sea = this.water(-160, -8.5); this.lane('sand', -10, -1.5, 0, '#ffffff', 2.4); this.lane('slab', -1.5, 1.5, 0.012, '#e8674a', 1.6, 1, 0.95); this.lane('grass', 1.5, 9, 0.01, '#ffffff', 2.2);
        for (const z of [-1.42, 0, 1.42]) this.box(120, 0.006, 0.06, '#fff4e2', 0, 0.016, z).castShadow = false;
        for (let i = 0; i < 8; i++) this.slide(this.palm(i * 5 - 20 + rnd() * 2, -2.6 - (i % 3) * 1.3, 3.1 + rnd() * 1.3), 40);
        for (let i = 0; i < 3; i++) this.slide(this.lampPost(i * 13.3 - 18, -1.9), 40);
        this.blades(1.55, 3.2, 1400, 1); this.view(3.1, 1.25, 5.3, 0.1, 0.98, 0);
        a.root.rotation.y = Math.PI / 2; a.play('run', 0);
        const dog = this.dog(); dog.g.position.set(-1.15, 0, 0.62); this.scene.add(dog.g); let up = 0;
        return { actors, pace: 2.9, step: ({ dt, t }) => { sea(dt); dog.step(t * (1 + this.boost * 0.6)); up += (this.boost - up) * dt * 2; dog.g.position.x = -1.15 + up * 0.75; a.play('run', 0.2, 1 + this.boost * 0.55); }, act: () => {} };
      },
      asthma: () => {
        this.lane('grass', -40, 9, 0, '#ffffff', 2.4, 0); const big = this.tree(-1.35, -1.5, 1.45, 0); for (const [x, z, s] of [[5, -9, 1.3], [-7, -11, 1.5], [9, -15, 1.6], [1.5, -17, 1.4], [-13, -16, 1.7], [14, -20, 1.8]] as const) this.tree(x, z, s, Math.abs(Math.round(x)));
        this.blades(-2.5, 3.2, 1800, 0, -5, 5); for (let i = 0; i < 26; i++) { const x = (rnd() - 0.5) * 8, z = -2 + rnd() * 4.5; if (Math.hypot(x - 0.3, z) > 0.9) this.put(new SphereGeometry(0.035, 8, 6), ['#fff6de', '#ffd451', '#f59ab5'][i % 3]!, x, 0.16, z); }
        this.view(1.5, 1.15, 5.2, 0, 0.92, 0); a.root.position.set(0.25, 0, 0); a.root.rotation.y = 0.35; a.play('floor', 0);
        const N = 420, home = new Float32Array(N * 3), p = new BufferAttribute(new Float32Array(N * 3), 3), geo = this.keep(new BufferGeometry().setAttribute('position', p)); for (let i = 0; i < N; i++) home.set([(rnd() - 0.5) * 8, rnd() * 3.2, (rnd() - 0.5) * 5], i * 3);
        const dust = new Points(geo, this.keep(new PointsMaterial({ color: '#7d5c3c', size: 0.05, transparent: true, opacity: 0.75 }))); dust.frustumCulled = false; this.scene.add(dust);
        a.pose = (b, t) => { const k = 1 + Math.sin(t * 1.1) * 0.022; b.chest!.scale.set(k, 1, k * 1.01); };
        return { actors, step: ({ t, e }) => { geo.setDrawRange(0, Math.round(Math.min(1, e.pm25 / 150) * N)); big.rotation.z = Math.sin(t * 0.7) * 0.004 * e.wind * 0.2; for (let i = 0; i < N; i++) { let x = ((home[i * 3]! + 4 + t * e.wind * 0.02) % 8) - 4, y = home[i * 3 + 1]! + Math.sin(t * 0.6 + i) * 0.08, z = home[i * 3 + 2]!; const d = Math.hypot(x - 0.25, y - 0.8, z), R = 1.1 + this.boost * 1.9; if (d < R) { const q = R / Math.max(d, 0.05); x = 0.25 + (x - 0.25) * q; y = 0.8 + (y - 0.8) * q; z *= q; } p.setXYZ(i, x, y, z); } p.needsUpdate = true; }, act: () => {} };
      },
      parent: () => {
        this.lane('grass', -40, 9, 0, '#ffffff', 2.4, 0); this.lane('sand', -1.7, 1.3, 0.012, '#ffffff', 2, 0); for (const [x, z, s] of [[-5, -7, 1.3], [5.5, -8, 1.4], [0.5, -12, 1.5], [10, -13, 1.6], [-11, -13, 1.6]] as const) this.tree(x, z, s, Math.abs(Math.round(x)));
        for (let i = 0; i < 6; i++) this.house(-24 + i * 9, -34, 6, 7 + rnd() * 8, ['#e6c9a4', '#c9a08a', '#d9d2c0'][i % 3]!); this.blades(1.35, 3.4, 1200, 0, -6, 6);
        const red = this.mat('#dd4b3a', 0.4), P = new Vector3(0.45, 2.45, -0.25); for (const z of [-1.05, 0.55]) for (const x of [-0.62, 1.52]) this.rod(new Vector3(x, 0, z + (z < 0 ? -0.05 : 0.05)), new Vector3(P.x, P.y + 0.05, z), 0.045, red); this.rod(new Vector3(P.x, P.y + 0.05, -1.15), new Vector3(P.x, P.y + 0.05, 0.65), 0.05, red);
        const swing = new Group(); swing.position.copy(P); this.scene.add(swing); for (const z of [-0.2, 0.2]) this.rod(new Vector3(0, 0, z), new Vector3(0, -1.75, z), 0.012, this.mat('#aeb6bb', 0.3, 0.8), swing); this.box(0.3, 0.05, 0.5, '#f2b632', 0, -1.77, 0, swing);
        kid!.play('sit', 0); kid!.root.rotation.y = Math.PI / 2; swing.add(kid!.root); kid!.update(0.01); this.scene.updateMatrixWorld(true); const hip = kid!.bones.hips!.getWorldPosition(new Vector3()).sub(swing.position); kid!.root.position.set(-hip.x, -1.77 + 0.13 - hip.y, -hip.z);
        kid!.pose = (b) => { for (const s of ['.l', '.r']) b[`lowerleg${s}`]!.rotateX(-0.5 * v); };
        a.root.position.set(-1.45, 0, -0.25); a.root.rotation.y = Math.PI / 2 - 0.2; let q = 0.5, v = 0, pushed = 0; this.view(2.6, 1.35, 6, -0.25, 1.12, 0, 32);
        return { actors, step: ({ dt }) => { v += -5.6 * Math.sin(q) * dt; q += v * dt; const en = v * v / 2 + 5.6 * (1 - Math.cos(q)); v *= en > 0.75 ? 1 - dt * 0.3 : 1 + dt * 0.25; q = Math.max(-1.1, Math.min(1.1, q)); swing.rotation.z = q; pushed -= dt; if (q < -0.3 && v < 0.2) pushed = 0.7; a.play(pushed > 0 ? 'hold' : this.wave > 0 ? 'wave' : 'idle', 0.18); if (this.boost > 0.7) kid!.look.y = 0.25; else kid!.look.y = 0; }, act: () => { v += v >= 0 ? 1.4 : -1.4; } };
      },
      commuter: () => {
        this.lane('road', -7.2, -1.7, 0, '#ffffff', 2.6, 0); this.lane('slab', -1.7, 9, 0.1, '#ffffff', 1.7, 0); this.box(120, 0.12, 0.2, '#d8d2c6', 0, 0.06, -1.72); this.lane('slab', -10, -7.2, 0.1, '#ffffff', 1.7, 0); for (let i = 0; i < 14; i++) this.box(1.4, 0.006, 0.1, '#f3ead6', i * 3 - 20, 0.006, -4.45).castShadow = false;
        for (let i = 0; i < 9; i++) this.house(-28 + i * 7, -12.5 - rnd(), 5.8, 6 + rnd() * 9, ['#d9a47f', '#e9d3ac', '#a9bcb6', '#cf8f78', '#dcd5c6'][i % 5]!); for (let i = 0; i < 5; i++) this.tree(-13 + i * 7, -8.6, 0.95, i);
        const steel = this.mat('#3d4a55', 0.35, 0.6), glass = this.keep(new MeshStandardMaterial({ color: '#cfe6ee', roughness: 0.08, transparent: true, opacity: 0.32 })); for (const [x, z] of [[-2.75, -1.1], [-0.75, -1.1], [-2.75, -0.1], [-0.75, -0.1]] as const) this.rod(new Vector3(x, 0.1, z), new Vector3(x, 2.5, z), 0.04, steel); this.box(2.5, 0.09, 1.5, '#2a9d8f', -1.75, 2.54, -0.6); this.box(0.03, 1.9, 0.9, glass, -2.75, 1.25, -0.6).castShadow = false; this.box(1.3, 0.07, 0.4, '#b87a4b', -1.9, 0.58, -0.75); for (const x of [-2.4, -1.4]) this.box(0.06, 0.45, 0.3, steel, x, 0.33, -0.75);
        this.rod(new Vector3(1.35, 0.1, -1.1), new Vector3(1.35, 2.6, -1.1), 0.035, steel); this.box(0.5, 0.5, 0.05, '#ffc93c', 1.35, 2.45, -1.1, undefined, 0.02); this.box(0.3, 0.17, 0.02, '#1c2b36', 1.35, 2.47, -1.065);
        const bus = this.bus(); bus.g.position.set(-30, 0, -3.1); this.scene.add(bus.g); let u = 3, at = -30; a.root.position.set(0.3, 0.1, -0.2); a.root.rotation.y = 0.42; this.view(1.6, 1.55, 5.9, -0.1, 1.2, -0.4, 31);
        return { actors, step: ({ dt }) => { u += dt; const T = u % 15, E = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3, prev = at; at = T < 5 ? -26 + 25.4 * E(T / 5) : T < 9 ? -0.6 : -0.6 + 34 * ((T - 9) / 6) ** 2; bus.roll(Math.abs(prev - at) < 5 ? at - prev : 0); bus.g.position.x = at; const near = T > 2.6 && T < 9; a.look.x = T < 4 ? -0.55 : near ? -0.2 : 0; a.play(this.wave > 0 || (T > 3.4 && T < 6.4) ? 'wave' : 'idle', 0.3); }, act: () => { if (u % 15 > 9) u = 0.4; else if (u % 15 >= 5) u = 9; } };
      },
      rider: () => {
        this.lane('road', -2.9, 2.6, 0, '#ffffff', 2.6); this.lane('grass', 2.6, 9, 0.02, '#ffffff', 2.2); this.lane('slab', -5, -2.9, 0.1, '#ffffff', 1.7); this.box(120, 0.12, 0.16, '#d8d2c6', 0, 0.06, -2.92); for (let i = 0; i < 12; i++) { const m = this.box(1.5, 0.006, 0.1, '#fff1cf', i * 3.5 - 20, 0.006, -1.1); m.castShadow = false; this.slide(m, 42); }
        for (let i = 0; i < 8; i++) { this.slide(this.house(-28 + i * 7, -8.5 - rnd(), 5.6, 5 + rnd() * 8, ['#d9a47f', '#e9d3ac', '#a9bcb6', '#cf8f78', '#dcd5c6'][i % 5]!), 56); this.slide(this.tree(-26 + i * 7, -4.3, 0.95, i), 56); } for (let i = 0; i < 4; i++) this.slide(this.lampPost(-26 + i * 14, -3.3), 56); this.blades(2.7, 3.9, 900, 1);
        const g = new Group(), bike = new Group(), sc = scooter(); bike.add(sc, a.root); bike.position.z = 0.46; sc.position.z = 0; g.add(bike); const pivot = new Group(); pivot.add(g); g.position.y = 0; pivot.rotation.y = Math.PI / 2; pivot.position.x = -0.45; this.scene.add(pivot); a.play('sit', 0); a.pose = ride; let tilt = 0; this.view(2.9, 1.2, 5.2, 0.05, 0.95, 0);
        return { actors, pace: 6.4, step: ({ dt, t }) => { tilt += ((this.boost > 0.45 ? 0.42 : 0) - tilt) * dt * 5; g.rotation.x = -tilt; bike.position.y = Math.sin(t * 17) * 0.006; pivot.rotation.z = Math.sin(t * 0.9) * 0.015; }, act: () => {} };
      },
      worker: () => {
        this.lane('soil', -40, 9, 0, '#ffffff', 2.4, 0); this.lane('slab', -2.4, 1.6, 0.02, '#ffffff', 2.2, 0); const steel = this.mat('#b9c1c6', 0.35, 0.75);
        for (const x of [-2.6, -0.6, 1.4, 3.4]) for (const z of [-3.6, -2.7]) this.rod(new Vector3(x, 0, z), new Vector3(x, 4.8, z), 0.035, steel); for (const y of [1.6, 3.2, 4.6]) { for (const z of [-3.6, -2.7]) this.rod(new Vector3(-2.8, y + 0.35, z), new Vector3(3.6, y + 0.35, z), 0.028, steel); this.box(6.4, 0.06, 0.8, '#b98a55', 0.4, y, -3.15); }
        for (let i = 0; i < 5; i++) this.house(-22 + i * 11, -30, 7, 9 + rnd() * 9, ['#d6bd9d', '#b9b3a5'][i % 2]!); const crane = new Group(), y = this.mat('#f2b02c', 0.5); this.box(0.8, 22, 0.8, y, 0, 11, 0, crane); const jib = new Group(); this.box(15, 0.6, 0.6, y, 4.5, 0, 0, jib); this.box(1.4, 1.2, 1.4, '#6a737a', -3, -0.5, 0, jib); this.rod(new Vector3(9, 0, 0), new Vector3(9, -6, 0), 0.05, '#39434b', jib); jib.position.y = 21; crane.add(jib); crane.position.set(-12, 0, -38); this.scene.add(crane);
        this.box(1.5, 0.75, 0.7, '#a9713f', -1.9, 0.4, -0.9); const wall: Mesh[] = []; for (let i = 0; i < 24; i++) { const row = Math.floor(i / 4), k = i % 4; wall.push(this.box(0.4, 0.17, 0.24, ['#c65f43', '#b9533a', '#d07150'][i % 3]!, 0.72 + k * 0.42 + (row % 2) * 0.2, 0.11 + row * 0.18, 0.15, undefined, 0.02)); }
        let n = 8; const fall = wall.map(() => 0); a.root.position.set(-0.25, 0.02, 0.1); a.root.rotation.y = 0.95; a.play('hammer', 0);
        const tool = new Group(); this.put(new CylinderGeometry(0.016, 0.018, 0.34, 10), '#b98a55', 0, 0.02, 0, tool, Math.PI / 2); this.box(0.07, 0.17, 0.07, this.mat('#59636a', 0.3, 0.8), 0, 0.02, 0.17, tool, 0.012); tool.position.set(0, 0.06, 0); this.hand(a, tool); this.view(2, 1.4, 5.5, 0.35, 1.02, 0);
        return { actors, step: ({ dt, t }) => { jib.rotation.y = Math.sin(t * 0.12) * 0.7 - 0.5; wall.forEach((w, i) => { const on = i < n; w.visible = on; fall[i] = on ? Math.min(1, fall[i]! + dt * (2.4 - (i % 4) * 0.25)) : 0; const k = fall[i]!; w.position.y = 0.11 + Math.floor(i / 4) * 0.18 + (1 - k * k) * 2.6; }); a.play(this.wave > 0 ? 'wave' : this.boost > 0.4 && n === 24 ? 'cheer' : 'hammer', 0.3); }, act: () => { n = n >= 24 ? 4 : n + 4; } };
      },
      gardener: () => {
        this.lane('grass', -40, 9, 0, '#ffffff', 2.4, 0); this.blades(-1.5, 3.2, 1300, 0, -5, 5); for (const [x, z, s] of [[-5, -8, 1.3], [6, -9, 1.4], [1, -12, 1.5], [12, -14, 1.6], [-12, -13, 1.6]] as const) this.tree(x, z, s, Math.abs(Math.round(x))); for (let i = 0; i < 34; i++) { const p = this.box(0.2, 0.95, 0.05, '#fdf3e0', -6.6 + i * 0.4, 0.5, -3.4); p.position.y += (i % 2) * 0.03; } for (const y of [0.35, 0.75]) this.box(13.6, 0.08, 0.04, '#efe2c8', 0, y, -3.45);
        const heads: Group[] = [], cs = ['#f2553f', '#ffc22e', '#f28cb1', '#fff4df', '#8767d3']; for (const [bx, bz] of [[1.15, 0.05], [0.2, -1.75], [-1.75, -1.3]] as const) { this.box(1.7, 0.3, 0.85, '#8a5b38', bx, 0.15, bz); const soil = this.put(new PlaneGeometry(1.56, 0.72), this.keep(new MeshStandardMaterial({ map: this.tex('soil.jpg', 1, 0.5, true), color: '#d8b9a0' })), bx, 0.305, bz, this.scene, -Math.PI / 2); soil.castShadow = false; for (let i = 0; i < 12; i++) { const f = new Group(), c = cs[(i * 7 + heads.length) % 5]!; this.put(new CylinderGeometry(0.012, 0.016, 0.5, 6), '#4f8f45', 0, 0.25, 0, f); for (const s of [-1, 1]) { const l = this.put(new SphereGeometry(0.09, 10, 6), '#5d9f4c', s * 0.08, 0.2 + s * 0.05, 0, f, 0, 0, s * 0.6); l.scale.set(1, 0.22, 0.45); } const h = new Group(); h.position.set(0, 0.5, 0.02); h.rotation.x = 0.7; for (let q = 0; q < 7; q++) { const z = (q / 7) * Math.PI * 2, o = this.put(new SphereGeometry(0.055, 10, 8), c, Math.cos(z) * 0.07, 0, Math.sin(z) * 0.07, h); o.scale.y = 0.45; } this.put(new SphereGeometry(0.045, 10, 8), '#f6c445', 0, 0.02, 0, h); f.add(h); this.bake(f); f.position.set(bx - 0.68 + (i % 6) * 0.27, 0.3, bz - 0.18 + Math.floor(i / 6) * 0.36); this.scene.add(f); heads.push(f); } }
        a.root.position.set(-0.35, 0, 0.35); a.root.rotation.y = 0.85; a.play('dig', 0); const tool = new Group(); this.put(new CylinderGeometry(0.017, 0.017, 0.8, 10), '#b98a55', 0, 0, 0.18, tool, Math.PI / 2); this.box(0.17, 0.02, 0.24, this.mat('#7d878c', 0.3, 0.8), 0, 0, 0.68, tool, 0.009); tool.position.set(0, 0.06, 0); this.hand(a, tool);
        const drops = this.water2(); const flies = [0, 1, 2].map((i) => { const g = new Group(), m = this.keep(new MeshStandardMaterial({ color: cs[i + 1]!, side: DoubleSide })); const w = [-1, 1].map((s) => { const h = new Group(); this.put(new PlaneGeometry(0.1, 0.09), m, s * 0.05, 0, 0, h, -Math.PI / 2); g.add(h); return h; }); this.scene.add(g); return { g, w }; });
        let grow = 0.1, goal = 0.7, taps = 0; this.view(2, 1.5, 5.3, 0.3, 0.92, 0);
        return { actors, step: ({ dt, t, e, night }) => { goal = Math.min(1.35, 0.7 + (taps % 5) * 0.16 + Math.min(0.15, e.rain * 0.03)); grow += (goal - grow) * dt * 1.8; heads.forEach((f, i) => { f.scale.setScalar(grow * (0.8 + ((i * 37) % 10) / 24)); f.rotation.z = Math.sin(t * 1.6 + i) * (0.02 + e.wind * 0.005); }); drops(dt, this.boost); flies.forEach(({ g, w }, i) => { g.visible = night < 0.5 && e.rain < 0.3; g.position.set(0.6 + Math.sin(t * 0.5 + i * 2) * 1.6, 1.1 + Math.sin(t * 1.3 + i) * 0.3, 0.2 + Math.cos(t * 0.4 + i) * 0.8); g.rotation.y = t * 0.5 + i; w.forEach((h, s) => { h.rotation.z = (s ? -1 : 1) * Math.sin(t * 16 + i) * 0.9; }); }); a.play(this.wave > 0 ? 'wave' : this.boost > 0.5 ? 'cheer' : 'dig', 0.3); }, act: () => { taps++; } };
      },
      photographer: () => {
        this.lane('grass', -9, 9, 0, '#ffffff', 2.4, 0); const lake = this.water(-90, -9); this.blades(-2, 3.2, 1500, 0, -5, 5); this.range(-104, 190, 40, 40, 2.1); for (const [x, z, s] of [[-5.5, -6.5, 1.3], [-7.5, -8, 1.5], [7, -7.5, 1.35]] as const) this.tree(x, z, s, Math.abs(Math.round(x)));
        const dark = this.mat('#23292e', 0.45), C = new Vector3(0.95, 1.36, 0.1); for (const [x, z] of [[0.45, 0.3], [-0.15, -0.5], [-0.3, 0.42]] as const) this.rod(new Vector3(C.x + x, 0, C.z + z), new Vector3(C.x, 1.2, C.z), 0.018, dark); const body = new Group(); this.box(0.24, 0.17, 0.12, dark, 0, 0, 0, body, 0.025); this.box(0.1, 0.06, 0.09, dark, 0, 0.1, 0, body, 0.02); this.put(new CylinderGeometry(0.06, 0.065, 0.16, 20), dark, 0, 0, -0.13, body, Math.PI / 2); body.position.copy(C); body.rotation.y = -0.55; this.scene.add(body);
        a.root.position.set(0.3, 0, 0.3); a.root.rotation.y = 1.75; this.view(1.9, 1.5, 5.3, 0.55, 1.05, 0); const target = this.keep(new WebGLRenderTarget(420, 300, { samples: this.low ? 0 : 4 })); target.texture.colorSpace = SRGBColorSpace;
        const card = new Group(); this.box(1.16, 0.98, 0.02, '#fffaf0', 0, 0, 0, card, 0.01); const pic = new Mesh(this.keep(new PlaneGeometry(1.02, 0.73)), this.keep(new MeshBasicMaterial({ map: target.texture, fog: false, toneMapped: false }))); pic.position.set(0, 0.055, 0.0125); card.add(pic); card.visible = false; this.scene.add(card); const pc = new PerspectiveCamera(38, 1.4, 0.1, 220); pc.position.set(1.05, 1.5, -1); pc.lookAt(-3, 3.4, -40); this.photo = { target, card, k: 0, cam: pc };
        return { actors, step: ({ dt }) => { lake(dt); a.play(this.wave > 0 ? 'wave' : this.boost > 0.3 ? 'cheer' : 'idle', 0.3); a.look.y = this.boost > 0.3 ? 0 : -0.1; }, act: () => { this.photo!.k = 0.001; card.visible = false; this.snap = true; } };
      },
    };
    return make[who]();
  }
  private snap = false;
  private water(z0: number, z1: number): (dt: number) => void {
    const n = this.tex('sand-n.jpg', 60, (z1 - z0) / 5, false), m = this.keep(new MeshStandardMaterial({ color: '#2b8ea0', roughness: 0.16, normalMap: n, normalScale: new Vector2(0.45, 0.45) })), o = this.put(new PlaneGeometry(260, z1 - z0), m, 0, -0.05, (z0 + z1) / 2, this.scene, -Math.PI / 2); o.castShadow = o.receiveShadow = false;
    return (dt) => { n.offset.x += dt * 0.03; n.offset.y += dt * 0.05; };
  }
  /** Water from the can: falls on the beds after a tap. */
  private water2(): (dt: number, k: number) => void {
    const N = 90, p = new BufferAttribute(new Float32Array(N * 3), 3), o = new Points(this.keep(new BufferGeometry().setAttribute('position', p)), this.keep(new PointsMaterial({ color: '#bfe6f5', size: 0.035 }))), v = Float32Array.from({ length: N }, () => rnd()); o.frustumCulled = false; this.scene.add(o); let t = 0;
    return (dt, k) => { o.visible = k > 0.15; t += dt; for (let i = 0; i < N; i++) { const q = (v[i]! + t * 1.4) % 1; p.setXYZ(i, 0.4 + ((i * 0.618) % 1) * 1.5, 0.35 + (1 - q * q) * 1.7, -0.3 + ((i * 0.37) % 1) * 0.7); } p.needsUpdate = true; };
  }
  private bus(): { g: Group; roll: (dx: number) => void } {
    const g = new Group(), glass = this.keep(new MeshStandardMaterial({ color: '#22323c', roughness: 0.08, metalness: 0.2, emissive: '#ffd9a0', emissiveIntensity: 0 })); this.windows.push(glass);
    this.box(8, 2.35, 2.2, this.mat('#e2553d', 0.35), 0, 1.62, 0, g, 0.24); this.box(8.03, 0.34, 2.23, this.mat('#fff1d8', 0.4), 0, 1.12, 0, g, 0.1); for (let i = 0; i < 6; i++) this.box(1.02, 0.86, 2.26, glass, -3.1 + i * 1.12, 2.02, 0, g, 0.08); this.box(0.08, 1.15, 1.9, glass, 3.98, 1.95, 0, g, 0.03); this.box(0.78, 1.75, 2.27, glass, 3.45, 1.42, 0, g, 0.05); const light = this.keep(new MeshStandardMaterial({ color: '#fff', emissive: '#fff0c8', emissiveIntensity: 0.6 })); for (const z of [-0.75, 0.75]) this.box(0.06, 0.18, 0.34, light, 4, 0.82, z, g, 0.02);
    const wheels = [-2.5, 2.35].flatMap((x) => [-0.98, 0.98].map((z) => { const w = new Group(); this.put(new CylinderGeometry(0.46, 0.46, 0.3, 28), '#1c2125', 0, 0, 0, w, Math.PI / 2); for (let i = 0; i < 5; i++) this.put(new SphereGeometry(0.05, 8, 6), '#c9d0d4', Math.cos(i * 1.257) * 0.2, Math.sin(i * 1.257) * 0.2, Math.sign(z) * 0.15, w); this.put(new CylinderGeometry(0.27, 0.27, 0.31, 24), '#9aa4aa', 0, 0, 0, w, Math.PI / 2); w.position.set(x, 0.46, z); g.add(w); return w; }));
    return { g, roll: (dx) => wheels.forEach((w) => { w.rotation.z -= dx / 0.46; }) };
  }
  /** The dog keeps up. It always keeps up. */
  private dog(): { g: Group; step: (t: number) => void } {
    const g = new Group(), b = new Group(), fur = this.mat('#c98242', 0.95), cream = this.mat('#f3dcb8', 0.95), dark = this.mat('#2a1c14', 0.4); g.add(b); this.put(new CapsuleGeometry(0.125, 0.34, 8, 18), fur, 0, 0.42, 0, b, 0, 0, Math.PI / 2); this.put(new SphereGeometry(0.135, 18, 14), cream, 0.15, 0.4, 0, b).scale.set(1, 0.95, 0.9);
    const head = new Group(); this.put(new SphereGeometry(0.125, 20, 16), fur, 0, 0, 0, head); const nose = this.put(new CapsuleGeometry(0.055, 0.09, 6, 14), cream, 0.12, -0.035, 0, head, 0, 0, Math.PI / 2); nose.scale.y = 1; this.put(new SphereGeometry(0.026, 12, 10), dark, 0.215, -0.015, 0, head); for (const s of [-1, 1]) { this.put(new SphereGeometry(0.019, 10, 8), dark, 0.098, 0.035, s * 0.052, head); const e = this.put(new SphereGeometry(0.07, 12, 10), '#8e5527', -0.03, 0.045, s * 0.115, head, s * 0.35); e.scale.set(0.75, 1.25, 0.35); } this.box(0.07, 0.012, 0.045, '#ee7d86', 0.15, -0.095, 0, head, 0.005); head.position.set(0.33, 0.6, 0); b.add(head); this.put(new TorusGeometry(0.1, 0.018, 8, 20), '#e2453a', 0.26, 0.51, 0, b, 0, Math.PI / 2, 0).rotation.set(0.6, Math.PI / 2, 0);
    const tail = new Group(); this.put(new CapsuleGeometry(0.03, 0.2, 6, 10), fur, -0.07, 0.1, 0, tail, 0, 0, 0.6); tail.position.set(-0.27, 0.48, 0); b.add(tail); const legs = [[0.18, 0.07], [0.18, -0.07], [-0.19, 0.07], [-0.19, -0.07]].map(([x, z]) => { const l = new Group(); this.put(new CapsuleGeometry(0.036, 0.24, 6, 10), fur, 0, -0.15, 0, l); this.put(new SphereGeometry(0.045, 10, 8), cream, 0.015, -0.3, 0, l).scale.y = 0.7; l.position.set(x!, 0.34, z!); b.add(l); return l; });
    return { g, step: (t) => { const p = t * 11; legs.forEach((l, i) => { l.rotation.z = Math.sin(p + (i < 2 ? 0 : 2.6) + (i % 2) * 0.5) * 0.85; }); b.position.y = Math.abs(Math.sin(p * 0.5 + 0.4)) * 0.09; b.rotation.z = Math.sin(p + 1) * 0.09; head.rotation.z = -Math.sin(p + 1) * 0.1; tail.rotation.x = Math.sin(t * 17) * 0.7; } };
  }

  /* Running it */
  resize(w: number, h: number, scale = 1): void { this.gl.setPixelRatio(Math.min(devicePixelRatio, this.low ? 1 : 1.75) * scale); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  act(): void { this.boost = 1; this.wave = 0; this.set?.act(); }
  /** True when the tap landed on a person. */
  poke(x: number, y: number): boolean {
    if (!this.set) return false;
    const r = new Raycaster(); r.setFromCamera(new Vector2(x, y), this.cam);
    const hit = this.set.actors.some((a) => { const h = a.bones.chest!.getWorldPosition(new Vector3()); return r.ray.distanceToPoint(h) < 0.55 * a.root.scale.x; });
    if (hit) this.wave = 2.2; return hit;
  }
  gaze(x: number, y: number): void { this.eye.set(x, y); }
  private eye = new Vector2();

  private relight(e: Light, night: number): void {
    const { theme } = e, key = `${toHex(theme.top)}${toHex(theme.horizon)}${Math.round(e.altitude / 2)}${Math.round(e.cloud * 8)}${Math.round(Math.log2(Math.max(200, e.visibility)) * 3)}`;
    if (key === this.lit) return;
    this.lit = key;
    const g = this.paint, q = g.createLinearGradient(0, 0, 0, 256), hor = toHex(theme.horizon), top = toHex(theme.top); q.addColorStop(0, top); q.addColorStop(0.62, hor); q.addColorStop(1, hor); g.fillStyle = q; g.fillRect(0, 0, 4, 256); this.backdrop.needsUpdate = true;
    const f = this.scene.fog as Fog; f.color.set(hor); const v = Math.min(1, Math.max(0, Math.log10(Math.max(100, e.visibility) / 100) / 2.1)); f.near = 4 + 22 * v; f.far = 16 + 190 * v * v;
    const alt = (Math.max(-90, e.altitude) * Math.PI) / 180, az = (e.azimuth * Math.PI) / 180, moon = e.altitude < -1.5, day = Math.min(1, Math.max(0, (e.altitude + 1.5) / 12));
    if (moon) this.sun.position.set(-5, 9, 6); else this.sun.position.set(Math.sin(az) * Math.cos(alt), Math.max(0.1, Math.sin(alt)), Math.max(-0.35, -Math.cos(az) * Math.cos(alt))).normalize().multiplyScalar(14);
    this.sun.color.set(moon ? '#a9c4ee' : toHex(mix(theme.sun, PALE, 0.35 + 0.45 * day))); this.sun.intensity = moon ? 0.75 : (0.7 + 2.9 * day) * (1 - 0.72 * e.cloud ** 2);
    this.hemi.color.set(toHex(mix(theme.top, PALE, 0.5))); this.hemi.groundColor.set('#8f8263'); this.hemi.intensity = moon ? 0.75 : 0.85 + 0.45 * day; this.lamp.intensity = night * 16;
    for (const m of this.windows) m.emissiveIntensity = night * 1.1;
    const c = new Color(toHex(mix(theme.horizon, PALE, moon ? 0.12 : 0.72))); this.clouds.children.forEach((p, i) => { p.visible = i < 2 + e.cloud * 8; p.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m) { m.color.copy(c); m.emissive.copy(c); m.emissiveIntensity = moon ? 0.1 : 0.35; m.opacity = 0.94; } }); });
    (this.stars.material as PointsMaterial).opacity = Math.max(0, night - 0.3) * (1 - e.cloud * 0.85); this.stars.visible = night > 0.3;
    // Everything shiny reflects this sky, not a studio.
    const s = new Scene(), dome = new Mesh(new SphereGeometry(10, 24, 16), new MeshBasicMaterial({ side: BackSide, vertexColors: true })), P = dome.geometry.getAttribute('position'), col = new Float32Array(P.count * 3), T = new Color(top), H = new Color(hor), G = new Color('#6f6a52').multiplyScalar(0.35 + 0.65 * day), C = new Color();
    for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 10; if (y < 0) C.copy(H).lerp(G, Math.min(1, -y * 5)); else C.copy(H).lerp(T, Math.min(1, y * 1.6)); C.toArray(col, i * 3); } dome.geometry.setAttribute('color', new BufferAttribute(col, 3)); s.add(dome);
    const old = this.envMap; this.envMap = this.pmrem.fromScene(s, 0.03); this.scene.environment = this.envMap.texture; this.scene.environmentIntensity = moon ? 0.5 : 0.65; old?.dispose(); dome.geometry.dispose(); dome.material.dispose();
  }

  frame(dt: number, e: Light): void {
    if (!this.set || this.gone) return;
    this.step(dt, e); this.draw();
  }
  /** Moves everything on without drawing it. */
  step(dt: number, e: Light): void {
    const s = this.set; if (!s || this.gone) return;
    const night = Math.min(1, Math.max(0, (2 - e.altitude) / 8)); this.t += dt; const t = this.t;
    this.boost = Math.max(0, this.boost - dt * 0.42); this.wave = Math.max(0, this.wave - dt);
    this.relight(e, night);
    const v = (s.pace ?? 0) * (1 + this.boost * 0.75) * dt;
    for (const l of this.lanes) for (const m of l.maps) m.offset.x = (m.offset.x + (v * (s.pace ? l.k : 0)) / l.tile) % 1;
    for (const m of this.movers) { m.o.position.x -= v * m.k; if (m.o.position.x < -m.span / 2 - (m.o instanceof InstancedMesh ? m.span / 2 : 0)) m.o.position.x += m.span * (m.o instanceof InstancedMesh ? 2 : 1); }
    this.leaves.forEach((o, i) => { o.rotation.z = Math.sin(t * 1.2 + i) * (0.008 + e.wind * 0.0016); o.rotation.x = Math.cos(t * 0.9 + i) * 0.01; });
    this.clouds.position.x = ((t * (0.1 + e.wind * 0.03) + 45) % 90) - 45;
    const wet = e.rain >= 0.1; this.rain.visible = wet; if (wet) { this.rain.geometry.setDrawRange(0, Math.round(Math.min(900, 160 + e.rain * 120)) * 2); const p = this.rain.geometry.getAttribute('position') as BufferAttribute; for (let i = 0; i < p.count; i += 2) { let Y = p.getY(i) - dt * 8.5; if (Y < 0) Y += 7; p.setY(i, Y); p.setY(i + 1, Y + 0.22); } p.needsUpdate = true; this.rain.rotation.z = -Math.min(0.5, e.wind * 0.012); }
    s.actors[0]!.look.x = this.eye.x * 0.4; s.actors[0]!.look.y = this.eye.y * 0.18;
    s.step({ dt, t, e, night });
    for (const a of s.actors) a.update(dt);
    // A slow, hand-held camera that leans a little towards your finger. Wide screens see more of the set.
    const { at, to } = this.cam.userData as { at: Vector3; to: Vector3 }, k = Math.max(1, 1.06 / this.cam.aspect) * (1 + 0.1 * this.boost * (s.pace ? 1 : 0));
    this.cam.position.copy(at).sub(to).multiplyScalar(k).add(to); this.cam.position.x += Math.sin(t * 0.23) * 0.12 + this.eye.x * 0.3; this.cam.position.y += Math.sin(t * 0.31) * 0.04 + this.eye.y * 0.1; this.cam.lookAt(to);
    const p = this.photo;
    if (p && p.k > 0) {
      p.k = Math.min(1, p.k + dt * 0.9); const u = 1 - (1 - p.k) ** 3, f = new Vector3(); p.card.visible = p.k > 0.12; this.cam.getWorldDirection(f); p.card.position.copy(this.cam.position).addScaledVector(f, 4.1); p.card.quaternion.copy(this.cam.quaternion); p.card.translateX(this.cam.aspect > 1.5 ? 1.35 : 0.42); p.card.translateY(-1.9 + u * 1.5); p.card.rotateZ(0.07 + (1 - u) * 0.5);
    }
  }
  private draw(): void {
    const p = this.photo;
    if (p) {
      if (this.snap) { this.snap = false; this.gl.setRenderTarget(p.target); this.gl.render(this.scene, p.cam); this.gl.setRenderTarget(null); }
    }
    this.gl.toneMappingExposure = 1 + (p && this.boost > 0.93 ? (this.boost - 0.93) * 30 : 0);
    this.gl.render(this.scene, this.cam);
  }

  get stats(): string { const r = this.gl.info.render; return `${r.calls} draws, ${Math.round(r.triangles / 1000)}k triangles`; }

  dispose(): void {
    this.gone = true; this.set?.actors.forEach((a) => a.dispose());
    for (const j of this.junk) j.dispose();
    this.envMap?.dispose(); this.pmrem.dispose(); this.backdrop.dispose(); this.sun.shadow.map?.dispose(); this.gl.dispose(); this.gl.forceContextLoss();
  }
}
