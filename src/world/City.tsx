import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry,
  InstancedMesh, Mesh, MeshLambertMaterial, Object3D, ShaderMaterial, Shape,
} from 'three';
import { HEAD, U } from './uniforms';

const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const shoreZ = (x: number) => 5.2 + 2.3 * Math.sin(x * 0.16 + 0.5) + 0.07 * x;
const W = 22, D = 15;

/** Adds the shared sky lighting, mist, lit windows, wet surfaces and the duel split to a standard material. */
function skyLit(kind: 'building' | 'ground' | 'tree' | 'plain'): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xffffff });
  m.defines = { [`K_${kind.toUpperCase()}`]: '' };
  m.customProgramCacheKey = () => kind;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD}\nvarying vec3 vW, vN; varying float vR;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = position;
        #ifdef USE_INSTANCING
          vec4 base = instanceMatrix * vec4(0., 0., 0., 1.); vR = hash(base.xz * .37 + 1.7);
          #ifdef K_TREE
            float bend = position.y * position.y * .05 * (.4 + length(uWindV[0]) * .5);
            transformed.xz += (normalize(uWindV[0] + 1e-4) * (1. + .5 * sin(uT * (1.4 + vR) + vR * 9.)) + uGust * 2.) * bend;
          #endif
        #else
          vR = 0.;
        #endif`)
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * (wn / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
        #endif
        vW = wp.xyz; vN = normalize(wn);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\nuniform vec3 uLightC[2], uAmbC[2], uGndC[2]; varying vec3 vW, vN; varying float vR;
        vec3 toLin(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        int si = gl_FragCoord.x > uSplit ? 1 : 0;
        #ifdef K_GROUND
          float d = shoreZ(vW.x) - vW.z;
          vec3 sand = vec3(.78, .66, .48), soil = vec3(.42, .45, .38), road = vec3(.2, .22, .24);
          vec3 g = mix(sand, soil, smoothstep(1.5, 1.9, d));
          g = mix(g, road, smoothstep(.03, 0., abs(d - 2.35) - .22));
          if (d > 2.9) { vec2 r = abs(fract(vec2(vW.x, vW.z) / 2.4 + .5) - .5) * 2.4; g = mix(g, road, smoothstep(.02, 0., min(r.x, r.y) - .2)); }
          if (vN.y < .5) { float y = vW.y + .22 * sin(vW.x * .55 + vW.z * .8) + .1 * sin(vW.x * 1.7); float b = floor((y + 6.) * 1.15);
            g = mix(vec3(.60, .47, .36), vec3(.24, .23, .25), fract(b * .37)); g *= .9 + .2 * hash(floor(vW.xy * vec2(9., 14.))); }
          diffuseColor.rgb = g;
        #endif
        diffuseColor.rgb *= 1. - .42 * uWet[si];`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if (si == 1) { float nl = max(0., dot(vN, uLight[1])); outgoingLight = diffuseColor.rgb * (uLightC[1] * nl + mix(uGndC[1], uAmbC[1], vN.y * .5 + .5)); }
        #ifdef K_BUILDING
          if (abs(vN.y) < .5) {
            vec2 f = vec2(abs(vN.x) > .5 ? vW.z : vW.x, vW.y) * vec2(3.4, 3.);
            vec2 c = floor(f), e = fract(f); float r = hash(c + floor(vR * 97.));
            float pane = step(.24, e.x) * step(e.x, .76) * step(.28, e.y) * step(e.y, .78);
            float on = step(1. - (.5 * uNight[si] + .12 * uWet[si]), r);
            vec3 glow = mix(vec3(1., .62, .26), vec3(1., .82, .55), hash(c.yx));
            outgoingLight = mix(outgoingLight, outgoingLight * .72, pane * (1. - uNight[si]) * .6);
            outgoingLight += pane * on * glow * (.95 * uNight[si] + .2 * uWet[si]);
          }
        #endif
        float dist = length(vW - cameraPosition);
        float mist = 1. - exp(-max(0., dist - uFogBase) * uFogD[si] * mix(1.25, .55, smoothstep(0., 9., vW.y)));
        outgoingLight = mix(outgoingLight, toLin(mistOf(si)), clamp(mist, 0., .96) * (1. - uSpace));
        #include <opaque_fragment>`);
  };
  return m;
}

const water = () => new ShaderMaterial({
  uniforms: U, toneMapped: false,
  vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */ `
    ${HEAD} varying vec3 vW;
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      int i = gl_FragCoord.x > uSplit ? 1 : 0;
      vec2 wind = uWindV[i]; float s = length(wind); vec2 dir = normalize(wind + 1e-4);
      vec2 p = vW.xz * 1.6 - (dir * uT * (.25 + s * .5) + uGust * 3.);
      float a = n2(p + .7 * n2(p * 1.9)), b = n2(p * 3.4 + 9.);
      float d = vW.z - shoreZ(vW.x);
      vec3 deep = mix(uTop[i] * .8, uHor[i], .22), col = mix(deep, mix(uHor[i], uTop[i], .3), smoothstep(.35, .9, a) * .75);
      col = mix(col, uHor[i], smoothstep(.62, .75, a * .6 + b * .4) * .55);
      // A path of light under the sun.
      vec2 scr = gl_FragCoord.xy / uRes; float path = exp(-abs(scr.x - uSunP[i].x) * mix(16., 6., s)) * uSunOn[i] * (1. - uCloud[i] * .7);
      col += uSunC[i] * path * smoothstep(.45, .8, b * .55 + a * .5) * .8;
      float foam = smoothstep(.5, .0, d - .18 * sin(uT * .7 + vW.x * 1.3) - .12 * a) * smoothstep(-.4, .1, d);
      col = mix(col, mix(uHor[i], vec3(1.), .5), foam * .6);
      if (uRainAmt[i] > .02) { vec2 c = floor(vW.xz * 3.), f = fract(vW.xz * 3.) - .5; float t = fract(uT * .9 + hash(c)); col += smoothstep(.05, 0., abs(length(f) - t * .45)) * (1. - t) * .22 * min(1., uRainAmt[i]); }
      float mist = 1. - exp(-max(0., length(vW - cameraPosition) - uFogBase) * uFogD[i] * 1.2);
      gl_FragColor = vec4(mix(col, mistOf(i), clamp(mist, 0., .95) * (1. - uSpace)), 1.);
    }`,
});

function rounded(w: number, d: number, r: number): Shape {
  const s = new Shape();
  s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.quadraticCurveTo(w, -d, w, -d + r); s.lineTo(w, d - r); s.quadraticCurveTo(w, d, w - r, d);
  s.lineTo(-w + r, d); s.quadraticCurveTo(-w, d, -w, d - r); s.lineTo(-w, -d + r); s.quadraticCurveTo(-w, -d, -w + r, -d);
  return s;
}

/** Shapes are drawn on x/z, so extrusion runs downwards. */
const down = (s: Shape, depth: number, y: number) => new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2).translate(0, y, 0);

function build() {
  const r = rnd(20260124);
  const o = new Object3D();
  const col = new Color();
  const boxes: { x: number; z: number; w: number; d: number; h: number; c: number }[] = [];
  const roofs: typeof boxes = [];
  const trees: { x: number; z: number; s: number }[] = [];
  for (let gx = -8; gx <= 8; gx++) for (let gz = -5; gz <= 4; gz++) {
    const x = gx * 2.4 + 1.2, z = gz * 2.4 + 1.2;
    const inland = shoreZ(x) - z;
    if (Math.abs(x) > W - 1.6 || z < -D + 1.4 || inland < 3.8) continue;
    const park = (gx === -4 && gz <= 0 && gz >= -2) || (gx === 5 && gz === 1) || (gx === -1 && gz === 1);
    if (park) { for (let i = 0; i < 9; i++) trees.push({ x: x + (r() - 0.5) * 1.8, z: z + (r() - 0.5) * 1.8, s: 0.5 + r() * 0.5 }); continue; }
    // Two clusters: a tall centre and a smaller one down the coast.
    const tall = Math.exp(-(((x - 6) / 5.5) ** 2 + ((z + 5) / 5) ** 2)) + 0.45 * Math.exp(-(((x + 13) / 3.5) ** 2 + ((z + 4) / 4) ** 2));
    const split = r() > 0.45 - tall * 0.4 ? 1 : 2;
    for (let i = 0; i < split; i++) for (let j = 0; j < split; j++) {
      const w = (1.9 / split) * (0.72 + r() * 0.25), d = (1.9 / split) * (0.72 + r() * 0.25);
      const h = 0.55 + r() * 1.3 + tall * (2 + r() * 7.5) * (split === 1 ? 1 : 0.5);
      const px = x + (split === 1 ? 0 : (i - 0.5) * 1), pz = z + (split === 1 ? 0 : (j - 0.5) * 1);
      boxes.push({ x: px, z: pz, w, d, h, c: r() });
      if (h > 3.6 && r() > 0.35) roofs.push({ x: px, z: pz, w: w * 0.62, d: d * 0.62, h: h + 0.5 + r() * 1.1, c: r() });
      else if (r() > 0.4) roofs.push({ x: px + w * 0.2, z: pz - d * 0.2, w: 0.26, d: 0.26, h: h + 0.24, c: 0.5 });
    }
  }
  for (let x = -20; x < 20; x += 0.85) if (r() > 0.3) trees.push({ x, z: shoreZ(x) - 1.75 - r() * 0.15, s: 0.4 + r() * 0.35 });

  const all = [...boxes, ...roofs];
  const buildings = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), skyLit('building'), all.length);
  const tints = ['#f1ebe2', '#e3d6c6', '#d9dcd9', '#cfb9a4', '#e9dccb', '#b9c2c3', '#d8a98a'];
  all.forEach((b, i) => {
    o.position.set(b.x, 0, b.z); o.rotation.set(0, 0, 0); o.scale.set(b.w, b.h, b.d); o.updateMatrix();
    buildings.setMatrixAt(i, o.matrix);
    buildings.setColorAt(i, col.set(tints[Math.floor(b.c * tints.length) % tints.length]!));
  });
  const crown = new InstancedMesh(new IcosahedronGeometry(0.5, 1).scale(1, 1.25, 1).translate(0, 1.05, 0), skyLit('tree'), trees.length);
  const trunk = new InstancedMesh(new CylinderGeometry(0.05, 0.07, 0.7, 5).translate(0, 0.35, 0), skyLit('plain'), trees.length);
  trees.forEach((t, i) => {
    o.position.set(t.x, 0, t.z); o.rotation.set(0, t.x * 7, 0); o.scale.setScalar(t.s); o.updateMatrix();
    crown.setMatrixAt(i, o.matrix); trunk.setMatrixAt(i, o.matrix);
    crown.setColorAt(i, col.setHSL(0.25 + 0.06 * Math.sin(i * 3.1), 0.28, 0.3 + 0.08 * Math.sin(i * 1.7)));
  });
  trunk.material.color.set('#6b5846');

  const base = new Mesh(down(rounded(W, D, 2.4), 5, -0.42), skyLit('ground'));
  const land = new Shape();
  const e = 2.4;
  land.moveTo(-W + e, -D); land.lineTo(W - e, -D); land.quadraticCurveTo(W, -D, W, -D + e); land.lineTo(W, shoreZ(W));
  for (let x = W; x >= -W; x -= 1) land.lineTo(x, shoreZ(x));
  land.lineTo(-W, -D + e); land.quadraticCurveTo(-W, -D, -W + e, -D);
  const top = new Mesh(down(land, 0.42, 0), skyLit('ground'));
  const seaShape = rounded(W - 0.02, D - 0.02, 2.4);
  const sea = new Mesh(new ExtrudeGeometry(seaShape, { depth: 0.01, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, -0.2, 0), water());

  // Pier, lighthouse, boats and turbines: small, exact landmarks.
  const plain = (c: string) => { const m = skyLit('plain'); m.color.set(c); return m; };
  const marks = new Group();
  const add = (g: BufferGeometry, m: MeshLambertMaterial, x: number, y: number, z: number, to: Object3D = marks) => { const k = new Mesh(g, m); k.position.set(x, y, z); to.add(k); return k; };
  const white = plain('#f4efe6'), red = plain('#b8452e'), wood = plain('#8a6f55'), dark = plain('#39424a');
  const lx = -11.5, lz = shoreZ(-11.5) + 5.4;
  add(new BoxGeometry(0.7, 0.14, 6.4), wood, lx, 0.02, lz - 3);
  add(new CylinderGeometry(1.15, 1.35, 0.5, 12), dark, lx, -0.05, lz);
  add(new CylinderGeometry(0.34, 0.56, 3.1, 14), white, lx, 1.7, lz);
  add(new CylinderGeometry(0.445, 0.49, 0.62, 14), red, lx, 1.55, lz);
  add(new CylinderGeometry(0.5, 0.5, 0.1, 14), dark, lx, 3.3, lz);
  add(new ConeGeometry(0.42, 0.45, 14), red, lx, 4, lz);
  const lamp = new Mesh(new CylinderGeometry(0.24, 0.24, 0.42, 10), new ShaderMaterial({ uniforms: U, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${HEAD} void main(){ int i = gl_FragCoord.x > uSplit ? 1 : 0; gl_FragColor=vec4(mix(vec3(.75,.8,.8),vec3(1.,.9,.62),uNight[i]),1.);}` }));
  lamp.position.set(lx, 3.56, lz);
  const beamGeo = new ConeGeometry(1.5, 17, 20, 1, true).translate(0, -8.5, 0).rotateZ(Math.PI / 2);
  const beam = new Mesh(beamGeo, new ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying float vX; void main(){ vX = position.x / 17.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${HEAD} varying float vX; void main(){ int i = gl_FragCoord.x > uSplit ? 1 : 0; float n = max(uNight[i], uHaze[i] * .25); gl_FragColor = vec4(vec3(1., .88, .6) * pow(1. - abs(vX), 2.2) * .2 * n * (1. - uSpace), 1.); }`,
  }));
  beam.position.copy(lamp.position);
  marks.add(lamp, beam);

  const rotors: Object3D[] = [];
  const blade = new BoxGeometry(0.09, 1.55, 0.03).translate(0, 0.85, 0);
  for (const [x, z, s] of [[13, 12.4, 1], [16.4, 11.4, 0.86], [19.3, 12.6, 0.74]] as const) {
    const g = new Group(); g.position.set(x, -0.3, z); g.scale.setScalar(s);
    add(new CylinderGeometry(0.05, 0.1, 3.8, 8), white, 0, 1.9, 0, g);
    const rotor = new Group(); rotor.position.set(0, 3.8, 0.14);
    for (let k = 0; k < 3; k++) { const b = add(blade, white, 0, 0, 0, rotor); b.rotation.z = (k * Math.PI * 2) / 3; }
    g.add(rotor); rotors.push(rotor); marks.add(g);
  }
  const hull = new Shape(); hull.moveTo(-0.62, 0.2); hull.lineTo(0.62, 0.2); hull.lineTo(0.42, -0.08); hull.lineTo(-0.46, -0.08); hull.closePath();
  const sail = new Shape(); sail.moveTo(0, 0); sail.lineTo(0, 1.35); sail.lineTo(0.62, 0.05); sail.closePath();
  const boats: Group[] = [];
  for (const [x, z, s] of [[-3.5, 11.2, 0.9], [2.8, 12.8, 0.7], [7.4, 10.4, 0.8], [-17.5, 11.5, 0.65]] as const) {
    const b = new Group(); b.position.set(x, -0.16, z); b.scale.setScalar(s);
    add(new ExtrudeGeometry(hull, { depth: 0.32, bevelEnabled: false }), x < 0 ? red : dark, 0, 0, -0.16, b);
    add(new ExtrudeGeometry(sail, { depth: 0.02, bevelEnabled: false }), white, -0.02, 0.24, 0, b);
    boats.push(b); marks.add(b);
  }
  marks.traverse((m) => { if (m instanceof Mesh && m !== beam && m !== lamp) { m.castShadow = true; m.receiveShadow = true; } });
  for (const m of [buildings, crown, base, top]) { m.castShadow = m !== base; m.receiveShadow = true; }
  for (const m of [buildings, crown, trunk]) m.frustumCulled = false;
  return { objects: [base, top, sea, buildings, crown, trunk, marks] as Object3D[], beam, rotors, boats };
}

/** Rain, wind lines and floating particles: three draw calls, all animated on the GPU. */
function buildAir() {
  const r = rnd(77);
  const N = 1500;
  const seed = new Float32Array(N * 2 * 4), pos = new Float32Array(N * 2 * 3);
  for (let i = 0; i < N; i++) { const s = [r(), r(), r(), r()]; for (let k = 0; k < 2; k++) { seed.set([s[0]!, s[1]!, s[2]!, k], (i * 2 + k) * 4); } }
  const rainGeo = new BufferGeometry();
  rainGeo.setAttribute('position', new BufferAttribute(pos, 3)); rainGeo.setAttribute('seed', new BufferAttribute(seed, 4));
  const rain = new ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `${HEAD} attribute vec4 seed; varying float vA;
      void main() { vec3 b = vec3((seed.x - .5) * 56., 0., (seed.z - .5) * 38.);
        float sp = 15. + seed.y * 6.; float y = mod(seed.y * 26. - uT * sp, 26.);
        vec2 slant = uWindV[0] * .28 + uGust * 1.6; b.y = y - 1.; b.xz += slant * (y - 8.) * -1.; float len = .55 + .5 * seed.x;
        b.y += seed.w * len; b.xz -= slant * seed.w * len; vA = seed.w;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(b, 1.); int i = (p.x / p.w * .5 + .5) * uRes.x > uSplit ? 1 : 0;
        vA = (1. - seed.w * .8) * step(fract(seed.x * 7.3 + seed.z * 3.1), clamp(uRainAmt[i] * .9 + .1, 0., 1.)) * min(1., uRainAmt[i] * 6.); gl_Position = p; }`,
    fragmentShader: `${HEAD} varying float vA; void main() { int i = gl_FragCoord.x > uSplit ? 1 : 0; gl_FragColor = vec4(mix(uHor[i], vec3(1.), .55), vA * .5 * (1. - uSpace)); }`,
  });
  const F = 22, S = 26;
  const fp: number[] = [], fs: number[] = [], idx: number[] = [];
  for (let i = 0; i < F; i++) {
    const a = [r(), r(), r()];
    for (let j = 0; j <= S; j++) for (const side of [-1, 1]) { fp.push(j / S, side, 0); fs.push(...(a as [number, number, number])); }
    for (let j = 0; j < S; j++) { const q = i * (S + 1) * 2 + j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const flowGeo = new BufferGeometry();
  flowGeo.setAttribute('position', new BufferAttribute(new Float32Array(fp), 3)); flowGeo.setAttribute('seed', new BufferAttribute(new Float32Array(fs), 3)); flowGeo.setIndex(idx);
  const flow = new ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `${HEAD} attribute vec3 seed; varying float vA;
      void main() { vec2 w = uWindV[0] + uGust * 2.; float s = length(w); vec2 d = normalize(w + 1e-4), n = vec2(-d.y, d.x);
        float run = fract(uT * (.03 + s * .07) + seed.x * 5.), len = 7. + seed.z * 9.;
        float a = (run - .5) * 58. + (position.x - .5) * len, c = (seed.y - .5) * 34.;
        c += sin(a * .22 + seed.x * 20.) * 1.2 + sin(a * .5 + uT * .4) * .3;
        vec3 p = vec3(d.x * a + n.x * c, 2.2 + seed.z * 10. + sin(a * .3 + seed.y * 9.) * .5, d.y * a + n.y * c);
        p.y += position.y * .035 * (1. + s) * sin(position.x * 3.1416);
        vA = sin(position.x * 3.1416) * sin(run * 3.1416) * smoothstep(.12, .9, s);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `${HEAD} varying float vA; void main() { int i = gl_FragCoord.x > uSplit ? 1 : 0; gl_FragColor = vec4(mix(uHor[i], vec3(1.), .7), vA * .55 * (1. - uSpace)); }`,
  });
  const M = 5200;
  const ms = new Float32Array(M * 4);
  for (let i = 0; i < M; i++) ms.set([r(), r(), r(), i / M], i * 4);
  const moteGeo = new BufferGeometry();
  moteGeo.setAttribute('position', new BufferAttribute(new Float32Array(M * 3), 3)); moteGeo.setAttribute('seed', new BufferAttribute(ms, 4));
  // Particles fill a box that travels with the camera, so there is always air ahead to fly into.
  const motes = new ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `${HEAD} attribute vec4 seed; varying float vA, vS;
      void main() { vec3 box = vec3(17., 15., 24.);
        vec3 p = seed.xyz * box; p.z += uFly; p.xy += vec2(uT * .16 * uWindV[0].x + uGust.x * 5., sin(uT * .22 + seed.x * 40.) * .35 + uGust.y * 5.);
        p = mod(p, box) - vec3(box.x * .5, box.y * .5, box.z);
        float z = -p.z; vS = seed.x; vA = smoothstep(.3, 2.2, z) * smoothstep(24., 13., z) * step(seed.w, uMotes);
        gl_PointSize = uRes.y * (.014 + .03 * seed.y * seed.y) / max(.8, z) * 2.1; gl_Position = projectionMatrix * vec4(p, 1.); }`,
    fragmentShader: /* glsl */ `${HEAD} varying float vA, vS; void main() { int i = gl_FragCoord.x > uSplit ? 1 : 0; float d = length(gl_PointCoord - .5); if (d > .5) discard;
      vec3 c = mix(mix(uTop[i] * .42, vec3(.32, .2, .12), .45), uSunC[i], step(.8, vS) * .7); gl_FragColor = vec4(c, vA * smoothstep(.5, .3, d) * .72 * (1. - uSpace)); }`,
  });
  return { rainGeo, rain, flowGeo, flow, moteGeo, motes };
}

export function City() {
  const c = useMemo(build, []);
  const a = useMemo(buildAir, []);
  const beam = useRef(0);
  useEffect(() => () => {
    c.objects.forEach((x) => x.traverse((m) => { if (m instanceof Mesh) { m.geometry.dispose(); [m.material].flat().forEach((k) => k.dispose()); if (m instanceof InstancedMesh) m.dispose(); } }));
    [a.rainGeo, a.flowGeo, a.moteGeo, a.rain, a.flow, a.motes].forEach((x) => x.dispose());
  }, [c, a]);
  const last = useRef(0);
  useFrame(() => {
    const t = U.uT.value;
    const dt = Math.min(0.1, Math.max(0, t - last.current));
    last.current = t;
    const wind = U.uWindV.value[0].length() + U.uGust.value.length() * 2;
    beam.current += dt * 0.35;
    c.beam.rotation.y = beam.current;
    c.beam.visible = U.uNight.value[0]! + U.uNight.value[1]! + U.uHaze.value[0]! > 0.02;
    c.rotors.forEach((r, i) => { r.rotation.z -= dt * (0.15 + wind * 3.4) * (1 + i * 0.12); r.parent!.rotation.y = Math.atan2(U.uWindV.value[0].x, U.uWindV.value[0].y) * 0.35; });
    c.boats.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.1 + i * 2) * (0.03 + wind * 0.09); b.position.y = -0.16 + Math.sin(t * 0.9 + i) * (0.02 + wind * 0.05); });
  });
  return (
    <group>
      {c.objects.map((x, i) => <primitive key={i} object={x} />)}
      <lineSegments geometry={a.rainGeo} material={a.rain} frustumCulled={false} renderOrder={4} />
      <mesh geometry={a.flowGeo} material={a.flow} frustumCulled={false} renderOrder={3} />
      <points geometry={a.moteGeo} material={a.motes} frustumCulled={false} renderOrder={5} />
    </group>
  );
}
