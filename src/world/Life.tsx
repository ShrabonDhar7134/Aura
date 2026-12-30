import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry,
  LineBasicMaterial, LineSegments, Mesh, Object3D, PlaneGeometry, Points, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3, type Camera, type Material, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FindId } from '../data/finds';
import { useStore } from '../store/store';
import { clock, isCalm } from '../store/time';
import type { Built } from './City';
import { env } from './env';
import { kick, rnd, shoreZ, skyLit } from './kit';
import { lifeAt, type Life as Hours } from './schedule';
import { stage, wake } from './stage';
import { lookAt, toybox, toys } from './toybox';
import { HEAD, U } from './uniforms';

/** Drops a ring on the city: buildings hop, windows light and water ripples as it passes. */
let nextPulse = 0;
export function pulse(x: number, z: number, power = 1): void {
  U.uPulse.value[nextPulse++ % 4]!.set(x, z, 0, isCalm() ? 0 : power);
  wake(2600);
}

const V = Vector3;
const LIGHTHOUSE = new V(-11.5, 2.4, shoreZ(-11.5) + 5.4);
const TURBINES: [number, number, number][] = [[13, 3.4, 12.4], [16.4, 2.9, 11.4], [19.3, 2.5, 12.6]];
const BOATS: [number, number, number][] = [[-3.5, 0.5, 11.2], [2.8, 0.4, 12.8], [7.4, 0.4, 10.4], [-17.5, 0.4, 11.5]];
const WHEEL = new V(-4.2, 2.25, shoreZ(-4.2) + 1.05), RIM = 1.75;

/** Gives a shape one flat colour and makes it ready to merge. */
function tint(g: BufferGeometry, c: string | ((i: number) => string)): BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g;
  f.deleteAttribute('uv');
  const n = f.attributes.position!.count, a = new Float32Array(n * 3), col = new Color();
  for (let i = 0; i < n; i++) { col.set(typeof c === 'string' ? c : c(Math.floor(i / 3))); a.set([col.r, col.g, col.b], i * 3); }
  f.setAttribute('color', new BufferAttribute(a, 3));
  return f;
}
const at = (g: BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const join = (...g: BufferGeometry[]) => mergeGeometries(g)!;
const lit = () => { const m = skyLit('plain'); m.vertexColors = true; return m; };

/** Lamps: a plain colour by day, a warm glow by night. */
const lampMat = (day: string, night = '1., .84, .55') => new ShaderMaterial({
  uniforms: { ...U, uDay: { value: new Color(day) } },
  vertexShader: `${HEAD} varying vec3 vW; void main() { vec4 p = vec4(position, 1.);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    p = modelMatrix * p; vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `${HEAD} uniform vec3 uDay; varying vec3 vW; void main() { int i = gl_FragCoord.x > uSplit ? 1 : 0; float n = clamp(uNight[i] + uWet[i] * .5 + uHaze[i] * .3, 0., 1.); vec3 c = mix(uDay * (.35 + .65 * (1. - uNight[i])), vec3(${night}), n);
    float m = 1. - exp(-max(0., length(vW - cameraPosition) - uFogBase) * uFogD[i]); gl_FragColor = vec4(mix(c, mistOf(i), clamp(m, 0., .9)), 1.); }`,
});

function inst(g: BufferGeometry, m: Material, n: number, colours?: string[]): InstancedMesh {
  const k = new InstancedMesh(g, m, n);
  k.instanceMatrix.setUsage(DynamicDrawUsage); k.frustumCulled = false;
  const c = new Color();
  if (colours) for (let i = 0; i < n; i++) k.setColorAt(i, c.set(colours[i % colours.length]!));
  return k;
}

const O = new Object3D();
function put(m: InstancedMesh, i: number, x: number, y: number, z: number, s = 1, ry = 0, rz = 0, sy = s, rx = 0): void {
  O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.set(s, sy, s); O.updateMatrix(); m.setMatrixAt(i, O.matrix);
}
const hide = (m: InstancedMesh, i: number) => put(m, i, 0, -50, 0, 0.0001);
/** Heading of the coast at x, for things that follow it. */
const bend = (x: number) => -Math.atan(2.3 * 0.16 * Math.cos(x * 0.16 + 0.5) + 0.07);
const wrap = (v: number, n: number) => ((v % n) + n) % n;

const CARS = ['#f7f3ea', '#e0573d', '#f2b63d', '#3f7f86', '#24414c', '#c9d6d2', '#e88f6a'];
const COATS = ['#e2553c', '#f4b942', '#2f8f8b', '#f3ede2', '#3d5a80', '#d98cae', '#7fae62', '#8b5e9b'];
const SKINS = ['#8d5a3b', '#c68a5f', '#6b4128', '#e0ac84', '#a9704a'];
const BROLLIES = ['#e8503a', '#f6c445', '#2a9d8f', '#f28fae', '#4d7ea8', '#fff3df'];

function build(city: Built) {
  const r = rnd(4401);
  const root = new Group();
  const add = <T extends Object3D>(o: T, to: Object3D = root): T => { to.add(o); return o; };

  // Cars: the coast road, then the inner streets.
  const carGeo = join(tint(at(new BoxGeometry(0.62, 0.17, 0.27), 0, 0.15, 0), '#ffffff'), tint(at(new BoxGeometry(0.34, 0.14, 0.23), -0.03, 0.3, 0), '#5a727a'), tint(at(new BoxGeometry(0.12, 0.1, 0.29), 0.18, 0.05, 0), '#22282b'), tint(at(new BoxGeometry(0.12, 0.1, 0.29), -0.18, 0.05, 0), '#22282b'));
  const nCar = 34;
  const cars = add(inst(carGeo, lit(), nCar, CARS));
  const lights = add(inst(at(new BoxGeometry(0.03, 0.07, 0.22), 0.315, 0.16, 0), lampMat('#fff6df'), nCar));
  const glow = add(inst(new PlaneGeometry(1.5, 0.62).rotateX(-Math.PI / 2).translate(1, 0.03, 0), new ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `${HEAD} varying vec2 vUv; void main() { int i = gl_FragCoord.x > uSplit ? 1 : 0; gl_FragColor = vec4(vec3(1., .84, .52) * pow(1. - vUv.x, 1.6) * smoothstep(.5, .1, abs(vUv.y - .5)) * .55 * max(uNight[i], uWet[i] * .4), 1.); }`,
  }), nCar));
  const car = Array.from({ length: nCar }, (_, i) => ({ coast: i < 16, dir: i % 2 ? 1 : -1, x: r() * 40 - 20, z: [0, -2.4, -4.8, -7.2, -9.6][i % 5]!, v: 1.1 + r() * 0.8, need: r(), size: 0, hop: 0 }));

  // The coast tram, three cars long.
  const tramGeo = join(tint(at(new BoxGeometry(1.24, 0.4, 0.3), 0, 0.3, 0), '#f6efe2'), tint(at(new BoxGeometry(1.26, 0.14, 0.32), 0, 0.16, 0), '#d9492f'), tint(at(new BoxGeometry(1.1, 0.05, 0.22), 0, 0.53, 0), '#41525a'));
  const tram = add(inst(tramGeo, lit(), 3)), panes = add(inst(at(new BoxGeometry(1.08, 0.13, 0.315), 0, 0.36, 0), lampMat('#7d99a0'), 3));
  const trolley = { x: -6, hop: 0 };

  // People, their heads, and what they hold over them.
  const nWalk = 60;
  const bodies = add(inst(at(new CapsuleGeometry(0.075, 0.13, 2, 7), 0, 0.17, 0), skyLit('plain'), nWalk, COATS));
  const heads = add(inst(at(new SphereGeometry(0.068, 8, 6), 0, 0.37, 0), skyLit('plain'), nWalk, SKINS));
  const brolly = add(inst(at(new ConeGeometry(0.21, 0.12, 8), 0, 0.52, 0), skyLit('plain'), nWalk, BROLLIES));
  const person = Array.from({ length: nWalk }, (_, i) => ({ kind: i < 40 ? 'walk' : i < 48 ? 'run' : 'bathe', dir: r() > 0.5 ? 1 : -1, x: i < 48 ? r() * 38 - 19 : 1.5 + (r() - 0.5) * 17, d: i < 48 ? 1.38 + r() * 0.3 : 0.35 + r() * 0.55, v: 0.16 + r() * 0.14, need: r(), size: 0, hop: 0, seed: r() * 9 }));

  // Beach parasols, in candy stripes.
  const nPar = 13;
  const parGeo = join(tint(at(new CylinderGeometry(0.02, 0.02, 0.62, 5), 0, 0.31, 0), '#efe6d6'), tint(at(new ConeGeometry(0.46, 0.22, 10, 1, true), 0, 0.68, 0), (i) => (Math.floor(i / 2) % 2 ? '#fff6e8' : '#ffffff')));
  const parMat = lit(); parMat.side = DoubleSide;
  const parasols = add(inst(parGeo, parMat, nPar, ['#ff6b4a', '#ffc93c', '#2ec4b6', '#ff9fb2', '#4ea8de']));
  const parasol = Array.from({ length: nPar }, (_, i) => ({ x: -7.2 + i * 1.55 + r() * 0.5, d: 0.55 + r() * 0.5, spin: 0, need: r() * 0.7 })).filter((p) => Math.abs(p.x - WHEEL.x) > 1.6);

  // The big wheel on its own small pier.
  const wheel = add(new Group()); wheel.position.copy(WHEEL);
  const rotor = add(new Group(), wheel);
  const spokes = Array.from({ length: 5 }, (_, i) => tint(new BoxGeometry(RIM * 2, 0.045, 0.05).rotateZ((i * Math.PI) / 5), '#f4ead9'));
  add(new Mesh(join(tint(new TorusGeometry(RIM, 0.05, 6, 44), '#f7efe2'), tint(new TorusGeometry(RIM * 0.62, 0.025, 5, 36), '#f7efe2'), tint(new CylinderGeometry(0.16, 0.16, 0.34, 12).rotateX(Math.PI / 2), '#d9492f'), ...spokes), lit()), rotor);
  const leg = (s: number) => tint(at(new CylinderGeometry(0.05, 0.07, 2.6, 6).translate(0, -1.3, 0).rotateZ(s * 0.42), 0, 0, -0.24), '#c9573f');
  add(new Mesh(join(leg(1), leg(-1), tint(at(new BoxGeometry(3, 0.16, 1.5), 0, -2.3, 0), '#a5886a')), lit()), wheel);
  const nCab = 10;
  const cabins = add(inst(join(tint(at(new BoxGeometry(0.34, 0.2, 0.28), 0, -0.3, 0), '#ffffff'), tint(at(new ConeGeometry(0.25, 0.13, 6), 0, -0.08, 0), '#fff4e2'), tint(at(new BoxGeometry(0.02, 0.12, 0.02), 0, -0.16, 0.1), '#666666')), lit(), nCab, ['#ff6b4a', '#ffc93c', '#2ec4b6', '#4ea8de', '#ff9fb2']), wheel);
  const bulbs = add(inst(new SphereGeometry(0.055, 6, 5), lampMat('#fff2dc', '1., .78, .4'), 30), rotor);
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; put(bulbs, i, Math.cos(a) * RIM, Math.sin(a) * RIM, 0.07); }

  // Hot-air balloon.
  const prof = [[0.001, 1.75], [0.42, 1.68], [0.8, 1.42], [1, 1.02], [0.98, 0.62], [0.76, 0.2], [0.42, -0.2], [0.24, -0.4]].map(([x, y]) => new Vector2(x!, y!));
  const stripes = ['#ff6b4a', '#fff2dc', '#ffc93c', '#fff2dc'];
  const envMat = lit(); envMat.side = DoubleSide;
  const balloon = add(new Group());
  add(new Mesh(join(tint(new LatheGeometry(prof, 16), (t) => stripes[Math.floor(t / 14) % 4]!), tint(at(new BoxGeometry(0.3, 0.2, 0.3), 0, -0.82, 0), '#8a5f3c')), envMat), balloon);
  const flame = add(new Mesh(at(new ConeGeometry(0.1, 0.42, 7), 0, -0.38, 0), new ShaderMaterial({ vertexShader: 'varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(mix(vec3(1., .45, .1), vec3(1., .95, .6), smoothstep(-.2, -.6, vY)), 1.); }' })), balloon);
  const basket = { x: 3, z: -4, lift: 0 };

  // Clouds solid enough to squeeze.
  const puff = new ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vN, vW; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${HEAD} varying vec3 vN, vW; void main() { int i = gl_FragCoord.x > uSplit ? 1 : 0; vec3 n = normalize(vN); float up = n.y * .5 + .5, sun = max(0., dot(n, uLight[i]));
      vec3 c = mix(mix(uCloudC[i], uTop[i], .42), uCloudC[i], smoothstep(.15, .85, up)); c = mix(c, mix(uSunC[i], vec3(1.), .55), (sun * .5 + .08) * (1. - uNight[i]) * (1. - uWet[i] * .7)); c = mix(c, uTop[i], uWet[i] * .22);
      gl_FragColor = vec4(mix(c, mistOf(i), clamp(uHaze[i] * .6, 0., .8)), 1.); }`,
  });
  const cloudGeo = (k: number) => join(...Array.from({ length: 6 }, (_, i) => at(new IcosahedronGeometry(0.62 + 0.42 * Math.sin((i + 0.6) * 0.62 + k), 3).scale(1.12, 0.9, 1), (i - 2.5) * 0.72, 0.28 * Math.sin(i * 1.9 + k * 2), 0.35 * Math.cos(i * 2.3 + k)).deleteAttribute('uv')));
  const clouds = [[-6, 12.6, -6, 0.95], [5.5, 14.2, -8, 1.15], [13, 11.4, -5, 0.9], [-15, 13.4, -9, 1.2]].map(([x, y, z, s], i) => { const m = add(new Mesh(cloudGeo(i), puff)); m.scale.setScalar(0); return { m, x: x!, y: y!, z: z!, s: s!, squeeze: 0, size: 0, drip: 0 }; });
  const nDrop = 90;
  const dropPos = new Float32Array(nDrop * 6).fill(-50), dropGeo = new BufferGeometry();
  dropGeo.setAttribute('position', new BufferAttribute(dropPos, 3).setUsage(DynamicDrawUsage));
  const drops = add(new LineSegments(dropGeo, new LineBasicMaterial({ color: '#dff4fb', transparent: true, opacity: 0.85 }))); drops.frustumCulled = false;
  const drop = Array.from({ length: nDrop }, () => ({ x: 0, y: -50, z: 0, v: 0 }));

  // Gulls: two folding wings, flapped on the graphics card.
  const wing = new BufferGeometry();
  wing.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.08, 0.34, 0.05, -0.03, 0, 0, 0.12, 0.34, 0.05, -0.03, 0.72, 0, 0.1, 0, 0, 0.12, 0, 0, -0.08, 0, 0, 0.12, -0.34, 0.05, -0.03, -0.34, 0.05, -0.03, 0, 0, 0.12, -0.72, 0, 0.1]), 3));
  const nGull = 11;
  const gulls = add(inst(wing, new ShaderMaterial({
    uniforms: U, side: DoubleSide,
    vertexShader: `${HEAD} varying float vT; void main() { vec3 p = position; float s = instanceMatrix[3].x * .3 + instanceMatrix[3].z; p.y += abs(p.x) * (.55 * sin(uT * 7. + float(gl_InstanceID) * 1.7) * (.35 + .65 * step(.2, sin(uT * .7 + float(gl_InstanceID)))) + .15); vT = abs(p.x); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.); }`,
    fragmentShader: `${HEAD} varying float vT; void main() { int i = gl_FragCoord.x > uSplit ? 1 : 0; gl_FragColor = vec4(mix(mix(vec3(1.), uHor[i], .12), uTop[i] * .45, smoothstep(.5, .62, vT)), 1.); }`,
  }), nGull));
  const gull = Array.from({ length: nGull }, (_, i) => ({ a: r() * 6.28, rad: 2.2 + r() * 3.2, y: 3.4 + r() * 3.2, v: 0.35 + r() * 0.3, flock: i % 2, size: 0, p: new V() }));

  // Kites and their lines.
  const nKite = 6;
  const kiteGeo = new BufferGeometry();
  kiteGeo.setAttribute('position', new BufferAttribute(new Float32Array([0, 0.5, 0, -0.34, 0.1, 0.06, 0, 0, 0.1, 0, 0.5, 0, 0, 0, 0.1, 0.34, 0.1, 0.06, -0.34, 0.1, 0.06, 0, -0.55, 0, 0, 0, 0.1, 0.34, 0.1, 0.06, 0, 0, 0.1, 0, -0.55, 0, 0, -0.55, 0, 0.09, -0.95, 0, -0.09, -0.95, 0]), 3));
  kiteGeo.computeVertexNormals();
  const kiteTint = tint(kiteGeo, (i) => ['#ffffff', '#ffe9c9', '#ffe9c9', '#ffffff', '#fff6e8'][i]!);
  const kiteMat = lit(); kiteMat.side = DoubleSide;
  const kites = add(inst(kiteTint, kiteMat, nKite, ['#ff5f3f', '#ffc22e', '#1fb5a7', '#f77fa5', '#3f8fd6', '#9a6ad6']));
  const kite = Array.from({ length: nKite }, (_, i) => ({ x: [-1.2, 1.4, 3.9, 6.4, -7.4, 9.6][i]!, h: 3 + r() * 2.6, loop: 0, size: 0, p: new V() }));
  const linePos = new Float32Array(nKite * 6), lineGeo = new BufferGeometry();
  lineGeo.setAttribute('position', new BufferAttribute(linePos, 3).setUsage(DynamicDrawUsage));
  const lines = add(new LineSegments(lineGeo, new LineBasicMaterial({ color: '#fff8ec', transparent: true, opacity: 0.6 }))); lines.frustumCulled = false;

  // Fireflies over the parks and the promenade.
  const nFly = 110, flyPos = new Float32Array(nFly * 3), flySeed = new Float32Array(nFly);
  for (let i = 0; i < nFly; i++) { const t = city.trees[Math.floor(r() * city.trees.length)]!; flyPos.set([t.x + (r() - 0.5) * 1.6, 0.4 + r() * 1.3, t.z + 0.4 + r() * 0.9], i * 3); flySeed[i] = r(); }
  const flyGeo = new BufferGeometry(); flyGeo.setAttribute('position', new BufferAttribute(flyPos, 3)); flyGeo.setAttribute('seed', new BufferAttribute(flySeed, 1));
  const flyOn = { value: 0 };
  const flies = add(new Points(flyGeo, new ShaderMaterial({
    uniforms: { ...U, uOn: flyOn }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `${HEAD} attribute float seed; uniform float uOn; varying float vA; void main() { vec3 p = position + vec3(sin(uT * .6 + seed * 40.), sin(uT * .9 + seed * 70.) * .5, cos(uT * .5 + seed * 20.)) * .45; vA = uOn * smoothstep(.1, 1., sin(uT * 1.8 + seed * 90.)); vec4 m = modelViewMatrix * vec4(p, 1.); gl_PointSize = uRes.y * .34 / -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.95, 1., .45) * (smoothstep(1., 0., d) * .5 + smoothstep(.35, .1, d)) * vA, 1.); }',
  }))); flies.frustumCulled = false;

  // Paper lanterns.
  const nLan = 48;
  const lanterns = add(inst(new CylinderGeometry(0.17, 0.12, 0.32, 8, 1), new ShaderMaterial({ vertexShader: 'varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(mix(vec3(1., .86, .5), vec3(.96, .42, .16), smoothstep(-.12, .16, vY)), 1.); }' }), nLan));
  const lantern = Array.from({ length: nLan }, () => ({ x: 0, y: -50, z: 0, v: 0, s: 0, seed: r() * 9 }));

  // Fireworks: six shells of ninety sparks.
  const SH = 6, SP = 110, fp = new Float32Array(SH * SP * 3), fi = new Float32Array(SH * SP);
  for (let s = 0; s < SH; s++) for (let i = 0; i < SP; i++) { const y = 1 - (2 * (i + 0.5)) / SP, a = i * 2.39996, q = Math.sqrt(1 - y * y), k = i % 3 === 0 ? 0.55 : 1; fp.set([Math.cos(a) * q * k, y * k, Math.sin(a) * q * k], (s * SP + i) * 3); fi[s * SP + i] = s; }
  const fwGeo = new BufferGeometry(); fwGeo.setAttribute('position', new BufferAttribute(fp, 3)); fwGeo.setAttribute('shell', new BufferAttribute(fi, 1));
  const shells = Array.from({ length: SH }, () => ({ x: 0, y: 0, z: 0, age: 99 }));
  const uFw = { value: new Float32Array(SH * 4).fill(99) }, uFc = { value: new Float32Array(SH * 3).fill(1) };
  const works = add(new Points(fwGeo, new ShaderMaterial({
    uniforms: { ...U, uFw, uFc }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `${HEAD} attribute float shell; uniform vec4 uFw[${SH}]; uniform vec3 uFc[${SH}]; varying vec3 vC; void main() { int s = int(shell + .5); vec4 f = uFw[s]; float t = f.w; float rise = smoothstep(0., .8, t), b = max(0., t - .8);
      vec3 c = vec3(f.x, mix(.5, f.y, 1. - pow(1. - min(1., t / .8), 2.)), f.z); float open = 1. - exp(-b * 2.6); vec3 p = c + position * open * 3.1; p.y -= b * b * .75;
      float a = t < .8 ? .9 : smoothstep(2.4, .5, b) * (.6 + .4 * sin(uT * 30. + shell * 9. + position.x * 90.)); vC = mix(vec3(1., .95, .8), uFc[s], smoothstep(0., .35, b)) * a * step(t, 3.4);
      vec4 m = modelViewMatrix * vec4(p, 1.); gl_PointSize = uRes.y * (t < .8 ? .2 : .32) / -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * (smoothstep(1., 0., d) * .55 + smoothstep(.5, .1, d)), 1.); }',
  }))); works.frustumCulled = false; works.visible = false;

  // Dolphins, nose towards +x.
  const body = [[0.001, 0.62], [0.05, 0.5], [0.13, 0.36], [0.17, 0.1], [0.15, -0.16], [0.07, -0.46], [0.02, -0.62]].map(([x, y]) => new Vector2(x!, y!));
  const dolGeo = join(tint(new LatheGeometry(body, 9).rotateZ(-Math.PI / 2), '#5f8798'), tint(at(new ConeGeometry(0.07, 0.2, 4).rotateZ(0.5), -0.05, 0.2, 0), '#4f7484'), tint(at(new BoxGeometry(0.14, 0.03, 0.42), -0.62, 0, 0), '#4f7484'));
  const pod = add(inst(dolGeo, lit(), 2));
  const leap = { x: 0, z: 0, t: 9 };

  // Whoever visits at three.
  const saucer = add(new Group());
  const ufo = [[0.001, 0.2], [0.35, 0.18], [0.95, 0.02], [0.95, -0.03], [0.4, -0.16], [0.001, -0.18]].map(([x, y]) => new Vector2(x!, y!));
  add(new Mesh(join(tint(new LatheGeometry(ufo, 24), '#b9c7cf'), tint(at(new SphereGeometry(0.34, 14, 8, 0, 6.29, 0, 1.6), 0, 0.14, 0), '#8ff0d2')), lampMatVertex()), saucer);
  const ray = add(new Mesh(at(new ConeGeometry(1.1, 5, 24, 1, true), 0, -2.6, 0), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: 'varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vec3(.4, 1., .75) * smoothstep(-5.1, 0., vY) * .28, 1.); }' })), saucer);

  hideAll();
  function hideAll() { for (const m of [cars, lights, glow, tram, panes, bodies, heads, brolly, parasols, gulls, kites, lanterns, pod]) for (let i = 0; i < m.count; i++) hide(m, i); }
  return { root, cars, lights, glow, car, tram, panes, trolley, bodies, heads, brolly, person, parasols, parasol, wheel, rotor, cabins, balloon, flame, basket, clouds, dropGeo, dropPos, drop, gulls, gull, kites, kite, lineGeo, linePos, flies, flyOn, flyPos, lanterns, lantern, shells, uFw, uFc, works, pod, leap, saucer, ray, seen: null as Hours | null, spin: 0 };
}

/** Vertex colours that never go fully dark: the visitor lights itself. */
function lampMatVertex() {
  return new ShaderMaterial({ vertexColors: true, vertexShader: 'varying vec3 vC, vN; void main() { vC = color; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vC, vN; void main() { gl_FragColor = vec4(vC * (.55 + .45 * vN.y), 1.); }' });
}
type Built2 = ReturnType<typeof build>;

const FW = ['#ff7a4d', '#ffd35c', '#6ff0d0', '#ff8fc0', '#8fc4ff', '#fff3c4'];
let nextShell = 0, nextLantern = 0;
/** Everything below is started by a person, never by the clock. */
function firework(L: Built2, x: number, y: number, z: number): void {
  const i = nextShell++ % L.shells.length, c = new Color(FW[nextShell % FW.length]!);
  Object.assign(L.shells[i]!, { x, y, z, age: 0 });
  L.uFc.value.set([c.r, c.g, c.b], i * 3);
  wake(3600);
}
function release(L: Built2, n: number): void {
  for (let k = 0; k < n; k++) { const l = L.lantern[nextLantern++ % L.lantern.length]!; Object.assign(l, { x: 1.5 + (Math.random() - 0.5) * 15, y: 0.3 - Math.random() * 2.2, z: 5 + Math.random() * 3.5, v: 0.75 + Math.random() * 0.5, s: 0.8 + Math.random() * 0.5 }); }
  wake(9000);
}

function step(L: Built2, dt: number, real: number): void {
  const e = env.a, h = lifeAt({ h: clock.h, altitude: e.altitude, rain: e.rain, wind: e.wind, feels: e.feels, cloud: e.cloud * 100 });
  const s = (L.seen ??= { ...h });
  const k = isCalm() ? 1 : 1 - Math.exp(-real * 2.4);
  for (const n of Object.keys(h) as (keyof Hours)[]) s[n] += (h[n] - s[n]) * k;
  const busy = { quiet: 0.45, usual: 1, busy: 1.7 }[useStore.getState().bustle];
  const wind = U.uWindV.value[0], gale = wind.length(), t = U.uT.value;
  const fade = (v: number, rate: number) => (v < 0.002 ? 0 : v * Math.exp(-real * rate));
  for (const n of ['sun', 'lighthouse', 'turbine', 'wheel', 'tram', 'balloon', 'gull', 'visitor', 'moon'] as const) kick[n] = fade(kick[n], n === 'sun' ? 2.6 : 0.9);
  kick.boats = kick.boats.map((v) => fade(v, 1.1));
  for (const p of U.uPulse.value) p.z += real;

  L.car.forEach((c, i) => {
    c.size += ((s.traffic * busy > c.need ? 1 : 0) - c.size) * Math.min(1, real * 3); c.hop = fade(c.hop, 1.7);
    if (c.size < 0.02) { hide(L.cars, i); hide(L.lights, i); hide(L.glow, i); return; }
    c.x += c.dir * c.v * dt * (1 - 0.35 * Math.min(1, e.wet + e.haze)) * (1 + c.hop * 3);
    if (Math.abs(c.x) > 20.6) c.x = -c.dir * 20.5;
    const edge = Math.min(1, (20.6 - Math.abs(c.x)) * 1.6), size = c.size * Math.max(0.01, edge);
    const z = c.coast ? shoreZ(c.x) - 2.35 + c.dir * 0.12 : c.z + c.dir * 0.1, ry = (c.coast ? bend(c.x) : 0) + (c.dir < 0 ? Math.PI : 0);
    const y = Math.abs(Math.sin(c.hop * 9)) * c.hop * 0.7;
    put(L.cars, i, c.x, y, z, size, ry); put(L.lights, i, c.x, y, z, size, ry); put(L.glow, i, c.x, 0, z, size, ry);
  });

  // The tram slows for its stops.
  const T = L.trolley; T.hop = fade(T.hop, 1.6);
  T.x += dt * (0.9 + 0.75 * Math.sin(t * 0.45)) * 1.15 + kick.tram * real * 6;
  if (T.x > 24) T.x = -22;
  for (let i = 0; i < 3; i++) {
    const x = T.x - i * 1.31, size = Math.max(0.01, Math.min(1, (20.7 - Math.abs(x)) * 1.2)), y = Math.abs(Math.sin(kick.tram * 10 - i)) * kick.tram * 0.3;
    put(L.tram, i, x, y, shoreZ(x) - 2.74, size, bend(x)); put(L.panes, i, x, y, shoreZ(x) - 2.74, size, bend(x));
  }

  L.person.forEach((p, i) => {
    const want = p.kind === 'walk' ? s.walkers * busy : p.kind === 'run' ? s.runners * 1.1 : s.bathers;
    p.size += ((want > p.need ? 1 : 0) - p.size) * Math.min(1, real * 3); p.hop = fade(p.hop, 1.5);
    if (p.size < 0.02) { hide(L.bodies, i); hide(L.heads, i); hide(L.brolly, i); return; }
    const pace = p.kind === 'run' ? 1.05 : p.kind === 'bathe' ? 0 : p.v * (1 + 0.8 * s.umbrellas);
    p.x += p.dir * pace * dt; if (Math.abs(p.x) > 19.5) p.dir *= -1;
    const step2 = Math.abs(Math.sin(t * (p.kind === 'run' ? 9 : 5) + p.seed)) * (p.kind === 'run' ? 0.09 : p.kind === 'bathe' ? 0 : 0.03) + Math.abs(Math.sin(p.hop * 11)) * p.hop * 0.8;
    const z = shoreZ(p.x) - p.d, lean = p.kind === 'run' ? -p.dir * 0.2 : 0, size = p.size * 1.15;
    put(L.bodies, i, p.x, step2, z, size, 0, lean); put(L.heads, i, p.x, step2, z, size, 0, lean);
    if (p.kind !== 'bathe' && s.umbrellas * p.size > 0.05) put(L.brolly, i, p.x, step2, z, size * s.umbrellas, p.hop * 14, wind.x * -0.18); else hide(L.brolly, i);
  });
  L.parasol.forEach((p, i) => { p.spin = fade(p.spin, 1.2); const v = Math.max(0.001, Math.min(1, s.parasols * 2.4 - p.need)); put(L.parasols, i, p.x, v < 0.02 ? -9 : 0, shoreZ(p.x) - p.d, 0.25 + 0.75 * v, p.spin * 12 + i, 0.1 * Math.sin(i * 7) + Math.sin(t * 1.6 + i) * gale * 0.05, v); });

  L.spin += dt * 0.16 * s.wheel + kick.wheel * real * 2.4;
  L.rotor.rotation.z = L.spin;
  for (let i = 0; i < L.cabins.count; i++) { const a = L.spin + (i / L.cabins.count) * Math.PI * 2; put(L.cabins, i, Math.cos(a) * RIM, Math.sin(a) * RIM, 0, 1, 0, Math.sin(t * 1.3 + i) * (0.04 + gale * 0.1 + kick.wheel * 0.5)); }

  // Balloon: drifts with the real wind and comes round again.
  const b = L.basket; b.x = wrap(b.x + wind.x * dt * 0.5 + dt * 0.06 + 17, 34) - 17;
  b.lift += ((kick.balloon > 0.03 ? 3.2 : 0) - b.lift) * Math.min(1, real * 0.9);
  const bs = Math.max(0.001, s.balloon * Math.min(1, (17 - Math.abs(b.x)) * 0.6));
  L.balloon.visible = bs > 0.02; L.balloon.scale.setScalar(bs * 0.92);
  L.balloon.position.set(b.x, 11.2 + Math.sin(t * 0.25) * 0.6 + b.lift, 2.5); L.balloon.rotation.set(0, t * 0.12, Math.sin(t * 0.7) * 0.04);
  L.flame.visible = kick.balloon > 0.12 || Math.sin(t * 0.9) > 0.86; L.flame.scale.setScalar(1 + kick.balloon * 0.9 + 0.2 * Math.sin(t * 40));

  // Clouds: one in clear weather, four when it is closing in. They squash, then drip.
  L.clouds.forEach((c, i) => {
    const want = i < 1 + e.cloud * 4 ? 1 : 0;
    c.size += (want - c.size) * Math.min(1, real * 1.6); c.squeeze = fade(c.squeeze, 2); c.drip = Math.max(0, c.drip - real);
    c.x = wrap(c.x + (wind.x * 0.4 + 0.05) * dt + 21, 42) - 21;
    const edge = Math.min(1, (21 - Math.abs(c.x)) * 0.35), q = Math.sin(c.squeeze * 11) * c.squeeze * 0.4, v = Math.max(0.0001, c.size * edge * c.s);
    c.m.visible = v > 0.02; c.m.position.set(c.x, c.y + Math.sin(t * 0.3 + i) * 0.2, c.z); c.m.scale.set(v * (1 + q), v * (1 - q), v * (1 + q));
  });
  const wet = L.clouds.filter((c) => c.drip > 0);
  L.drop.forEach((d, i) => {
    if (d.y > 0) d.y -= d.v * real; else { const c = wet[i % Math.max(1, wet.length)]; if (c && Math.random() < real * 7) Object.assign(d, { x: c.x + (Math.random() - 0.5) * 4 * c.s, y: c.y - 0.7, z: c.z + (Math.random() - 0.5) * 1.6, v: 9 + Math.random() * 3 }); else d.y = -50; }
    L.dropPos.set([d.x, d.y, d.z, d.x, d.y + (d.y > 0 ? 0.6 : 0), d.z], i * 6);
  });
  L.dropGeo.attributes.position!.needsUpdate = true;

  L.gull.forEach((g, i) => {
    g.size += (s.gulls - g.size) * Math.min(1, real * 2); g.a += dt * g.v * (1 + gale * 0.4) + real * kick.gull * 3.4;
    const rad = g.rad * (1 + kick.gull * 1.3), cx = g.flock ? 8 : -2.5, cz = g.flock ? 6 : 9.5;
    g.p.set(cx + Math.cos(g.a) * rad * 1.5, g.y + Math.sin(g.a * 1.7 + i) * 0.7 + kick.gull * 3, cz + Math.sin(g.a) * rad * 0.7);
    if (g.size < 0.02) hide(L.gulls, i); else put(L.gulls, i, g.p.x, g.p.y, g.p.z, g.size * 0.72, -g.a + Math.PI, 0.35, g.size * 0.72);
  });

  L.kite.forEach((q, i) => {
    q.size += (s.kites - q.size) * Math.min(1, real * 2); q.loop = fade(q.loop, 0.8);
    const z0 = shoreZ(q.x) - 1, a = (1 - q.loop) * Math.PI * 2 * 2, o = q.loop > 0.01 ? q.loop * 1.7 : 0;
    q.p.set(q.x + Math.sign(wind.x || 1) * (1.6 + gale) + Math.sin(t * 0.8 + i * 2) * 0.5 + Math.sin(a) * o, q.h + Math.sin(t * 1.1 + i) * 0.35 + (Math.cos(a) - 1) * o * 0.6, z0 + 0.6);
    if (q.size < 0.03) { hide(L.kites, i); L.linePos.fill(-50, i * 6, i * 6 + 6); return; }
    put(L.kites, i, q.p.x, q.p.y, q.p.z, q.size * 1.05, 0, -Math.sign(wind.x || 1) * 0.5 + Math.sin(t * 2 + i) * 0.2 + (o ? a : 0));
    L.linePos.set([q.x, 0.45, z0, q.p.x, q.p.y, q.p.z], i * 6);
  });
  L.lineGeo.attributes.position!.needsUpdate = true;

  L.flyOn.value = s.fireflies; L.flies.visible = s.fireflies > 0.02;
  L.lantern.forEach((l, i) => {
    if (l.y < -40 || l.y > 25) { hide(L.lanterns, i); l.y = l.y > 25 ? -50 : l.y; return; }
    l.y += l.v * real; l.x += (Math.sin(t * 0.5 + l.seed) * 0.12 + wind.x * 0.5) * real;
    put(L.lanterns, i, l.x, l.y, l.z, l.s * Math.min(1, (25 - l.y) * 0.25), l.seed, Math.sin(l.y + l.seed) * 0.1);
  });
  let alive = false;
  L.shells.forEach((q, i) => { q.age += real; alive ||= q.age < 3.4; L.uFw.value.set([q.x, q.y, q.z, q.age], i * 4); });
  L.works.visible = alive;

  const D = L.leap; D.t += real;
  for (let i = 0; i < 2; i++) { const q = (D.t - 0.35 - i * 0.28) / 1.25; if (q < 0 || q > 1) { hide(L.pod, i); continue; } const a = Math.PI * q; put(L.pod, i, D.x - 1.4 + q * 2.9 - i * 0.4, -0.45 + Math.sin(a) * 1.55, D.z + i * 0.55, 1.05, 0, Math.cos(a) * 1.05); }

  L.saucer.visible = s.visitor > 0.05;
  L.saucer.scale.setScalar(Math.max(0.01, s.visitor) * 1.25);
  L.saucer.position.set(2.5 + Math.sin(t * 0.4) * 2.4, 13 + Math.sin(t * 1.3) * 0.3 + kick.visitor * 7, 0); L.saucer.rotation.set(0.12, t * 1.5, Math.sin(t) * 0.1); L.ray.visible = kick.visitor < 0.2;

  for (const m of [L.cars, L.lights, L.glow, L.tram, L.panes, L.bodies, L.heads, L.brolly, L.parasols, L.cabins, L.gulls, L.kites, L.lanterns, L.pod]) m.instanceMatrix.needsUpdate = true;
}

/** Things worth tapping, small ones first. `p` is where it is; `r` is its size in world units. */
interface Thing { id: FindId; p: Vector3; r: number; go: () => void }
function things(L: Built2, city: Built): Thing[] {
  const out: Thing[] = [];
  const s = L.seen, add = (id: FindId, x: number, y: number, z: number, r: number, go: () => void) => out.push({ id, p: new V(x, y, z), r, go });
  if (!s) return out;
  if (s.visitor > 0.4) add('visitor', L.saucer.position.x, L.saucer.position.y, L.saucer.position.z, 1.3, () => { kick.visitor = 1; });
  if (L.balloon.visible && s.balloon > 0.4) add('balloon', L.balloon.position.x, L.balloon.position.y + 0.4, L.balloon.position.z, 1.3, () => { kick.balloon = 1; });
  L.kite.forEach((k) => { if (k.size > 0.4) add('kite', k.p.x, k.p.y, k.p.z, 0.6, () => { k.loop = 1; }); });
  L.gull.forEach((g) => { if (g.size > 0.4) add('gull', g.p.x, g.p.y, g.p.z, 0.4, () => { kick.gull = 1; }); });
  L.person.forEach((p) => { if (p.size > 0.5) add(s.umbrellas > 0.5 && p.kind !== 'bathe' ? 'umbrella' : 'walker', p.x, 0.35, shoreZ(p.x) - p.d, 0.25, () => { p.hop = 1; }); });
  L.parasol.forEach((p) => { if (s.parasols * 2.4 - p.need > 0.5) add('parasol', p.x, 0.6, shoreZ(p.x) - p.d, 0.45, () => { p.spin = 1; }); });
  L.car.forEach((c) => { if (c.size > 0.5 && Math.abs(c.x) < 20) add('car', c.x, 0.2, c.coast ? shoreZ(c.x) - 2.35 : c.z, 0.35, () => { c.hop = 1; }); });
  for (let i = 0; i < 3; i++) { const x = L.trolley.x - i * 1.31; if (Math.abs(x) < 19.5) add('tram', x, 0.35, shoreZ(x) - 2.74, 0.7, () => { kick.tram = 1; }); }
  BOATS.forEach(([x, y, z], i) => add('boat', x, y, z, 0.8, () => { kick.boats[i] = 1; pulse(x, z, 0.7); }));
  TURBINES.forEach(([x, y, z]) => add('turbine', x, y, z, 1.4, () => { kick.turbine = 1; }));
  add('lighthouse', LIGHTHOUSE.x, LIGHTHOUSE.y, LIGHTHOUSE.z, 1.5, () => { kick.lighthouse = 1; pulse(LIGHTHOUSE.x, LIGHTHOUSE.z, 0.9); });
  if (s.fireflies > 0.4) for (let i = 0; i < 24; i++) { const k = i * 4 * 3; add('firefly', L.flyPos[k]!, L.flyPos[k + 1]!, L.flyPos[k + 2]!, 0.3, () => pulse(L.flyPos[k]!, L.flyPos[k + 2]!, 0.5)); }
  L.lantern.forEach((l) => { if (l.y > 0 && l.y < 25) add('lantern', l.x, l.y, l.z, 0.35, () => release(L, 3)); });
  add('wheel', WHEEL.x, WHEEL.y, WHEEL.z, 2, () => { kick.wheel = 1; pulse(WHEEL.x, WHEEL.z, 0.6); });
  L.clouds.forEach((c) => { if (c.m.visible && c.size > 0.5) add('cloud', c.x, c.y, c.z, 2.1 * c.s, () => { c.squeeze = 1; c.drip = 2.2; }); });
  city.trees.forEach((t) => add('tree', t.x, 0.8 * t.s, t.z, 0.4, () => { pulse(t.x, t.z, 1.1); U.uGust.value.x += 0.8; kick.gull = 0.6; }));
  return out;
}

const A = new V(), B = new V(), DIR = new V();
export function pick(L: Built2, city: Built, camera: Camera, gl: WebGLRenderer, px: number, py: number, touch: boolean): FindId | null {
  const w = gl.domElement.clientWidth, h = gl.domElement.clientHeight;
  const project = (p: Vector3) => { A.copy(p).project(camera); return { x: (A.x * 0.5 + 0.5) * w, y: (0.5 - A.y * 0.5) * h, z: A.z }; };
  const unit = (p: Vector3) => { const q = project(p); B.copy(p); B.y += 1; const u = project(B); return { ...q, u: Math.hypot(u.x - q.x, u.y - q.y) }; };
  let best: Thing | null = null, near = 1;
  for (const t of things(L, city)) {
    const q = unit(t.p);
    if (q.z > 1) continue;
    // Small things get a fingertip of forgiveness. Trees come last and get none.
    const reach = Math.max(t.id === 'tree' ? 9 : 17, t.r * q.u * 1.05), d = Math.hypot(q.x - px, q.y - py) / reach;
    if (d < near) { near = d; best = t; }
  }
  if (best && !(best.id === 'tree' && near > 0.9)) { if (touch) best.go(); return best.id; }

  // Tall buildings: a straight ray against each block.
  camera.getWorldPosition(A); const eye = A.clone();
  DIR.set((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(camera).sub(eye).normalize();
  let hit = Infinity, spot: { x: number; z: number } | null = null;
  for (const b of city.boxes) {
    let lo = 0, hi = Infinity;
    for (const [o, d, a, z] of [[eye.x, DIR.x, b.x - b.w / 2, b.x + b.w / 2], [eye.y, DIR.y, 0, b.h], [eye.z, DIR.z, b.z - b.d / 2, b.z + b.d / 2]] as const) { const p = (a - o) / d, q = (z - o) / d; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }
    if (lo < hi && lo < hit) { hit = lo; spot = b; }
  }
  if (spot) { if (touch) pulse(spot.x, spot.z, 1); return 'tower'; }

  // Sun and moon live in the sky picture, so they are measured there.
  const sx = px / h, sy = 1 - py / h, asp = w / h;
  const sun = U.uSunP.value[0]!, moon = U.uMoon.value, night = U.uNight.value[0]!;
  if (U.uSunOn.value[0]! > 0.5 && Math.hypot(sx - sun.x * asp, sy - sun.y) < 0.055) { if (touch) { kick.sun = 1; wake(2000); } return 'sun'; }
  if (night > 0.6 && Math.hypot(sx - moon.x * asp, sy - moon.y) < 0.05) { if (touch) { kick.moon = 1; pulse(1, 9, 1); } return 'moon'; }
  if (U.uRainbow.value > 0.5) { const rr = (Math.hypot(sx - (1 - sun.x) * asp, sy - (U.uHorizon.value - 0.16)) - 0.44) / 0.055; if (rr > -0.5 && rr < 1.5 && sy > U.uHorizon.value) return 'rainbow'; }

  // Open water.
  if (DIR.y < -0.001) { const k = (-0.2 - eye.y) / DIR.y, x = eye.x + DIR.x * k, z = eye.z + DIR.z * k; if (Math.abs(x) < 21.5 && z < 14.8 && z > shoreZ(x) + 0.5) { if (touch) { pulse(x, z, 1); if (env.a.altitude > -2) Object.assign(L.leap, { x, z: Math.max(z, shoreZ(x) + 1.4), t: 0 }); } return env.a.altitude > -2 ? 'dolphin' : null; } }
  return null;
}

export function Life({ city }: { city: Built }) {
  const L = useMemo(() => build(city), [city]);
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    toybox.pick = (x, y, touch) => pick(L, city, camera, gl, x, y, touch);
    toys.firework = () => firework(L, (Math.random() - 0.4) * (toybox.filming ? 9 : 15), (toybox.filming ? 9.5 : 11) + Math.random() * 4, -2 - Math.random() * 5);
    toys.lanterns = () => release(L, 12);
    toybox.photo = () => { gl.render(scene, camera); const c = document.createElement('canvas'); c.width = gl.domElement.width; c.height = gl.domElement.height; c.getContext('2d')!.drawImage(gl.domElement, 0, 0); return c; };
    toybox.show = (id) => {
      const w = gl.domElement.clientWidth, h = gl.domElement.clientHeight, free = stage.scene === 'explore';
      if (id === 'firework') { toys.firework!(); setTimeout(() => toys.firework?.(), 350); return { x: w * 0.5, y: h * 0.34 }; }
      if (id === 'lantern') { toys.lanterns!(); return { x: w * 0.5, y: h * 0.5 }; }
      if (id === 'sun') { kick.sun = 1; const p = U.uSunP.value[0]!; return { x: p.x * w, y: (1 - p.y) * h }; }
      if (id === 'moon') { const p = U.uMoon.value; return { x: p.x * w, y: (1 - p.y) * h }; }
      if (id === 'rainbow' || id === 'star') return { x: w * 0.5, y: h * 0.32 };
      if (id === 'dolphin') { if (free) lookAt(1, 1, 10, 24); pulse(1, 10.5, 1); Object.assign(L.leap, { x: 1, z: 10.5, t: 0 }); return { x: w * 0.5, y: h * 0.5 }; }
      if (id === 'tower') { const b = city.boxes.reduce((a, c) => (c.h > a.h ? c : a)); if (free && !toybox.filming) lookAt(b.x, 4.5, b.z, 34); pulse(b.x, b.z, 1); return { x: w * 0.5, y: h * 0.45 }; }
      const all = things(L, city).filter((t) => t.id === id && Math.abs(t.p.x) < 19), t = all.sort((a, b) => Math.abs(a.p.x - 1.5) - Math.abs(b.p.x - 1.5))[0];
      if (!t) return { x: w * 0.5, y: h * 0.4 };
      if (free) { toybox.orbit.az = 0.18; lookAt(t.p.x, t.p.y, t.p.z, { lighthouse: 20, wheel: 17, turbine: 20, cloud: 26, balloon: 22, visitor: 26, kite: 15, umbrella: 9, walker: 9, car: 9, parasol: 10 }[id as string] ?? 12); }
      setTimeout(t.go, isCalm() ? 0 : free ? 650 : 0);
      A.copy(t.p).project(camera);
      const at = t.p.clone(), now = () => {
        const q = things(L, city).filter((o) => o.id === id).sort((a, b) => a.p.distanceToSquared(at) - b.p.distanceToSquared(at))[0] ?? t;
        const edge = (k: number) => { A.copy(q.p); A.y += q.r * k; A.project(camera); return { x: (A.x * 0.5 + 0.5) * w, y: (0.5 - A.y * 0.5) * h }; };
        // Beside the thing, never on top of it.
        const top = edge(1.15), below = top.y < 210;
        return { ...(below ? edge(-1.15) : top), below };
      };
      return free ? { x: w * 0.5, y: h * 0.42, now } : { x: (A.x * 0.5 + 0.5) * w, y: (0.5 - A.y * 0.5) * h };
    };
    return () => {
      toybox.pick = toybox.show = toybox.photo = null; toys.firework = toys.lanterns = null;
      L.root.traverse((o) => { const m = o as Mesh; if (m.geometry) { m.geometry.dispose(); [m.material].flat().forEach((x) => x.dispose()); if (o instanceof InstancedMesh) o.dispose(); } });
    };
  }, [L, city, camera, gl, scene]);
  const last = useMemo(() => ({ t: U.uT.value }), []);
  useFrame((_, dt) => {
    const t = U.uT.value, d = Math.min(0.1, Math.max(0, t - last.t)); last.t = t;
    // On the globe the city is a dot, so its people can wait.
    if (stage.scene === 'globe' && U.uSpace.value > 0.9) return;
    step(L, d, Math.min(dt, 0.25));
  });
  return <primitive object={L.root} />;
}
