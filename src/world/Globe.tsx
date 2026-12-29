import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Points, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type Group } from 'three';
import { sunAt } from '../engine/light';
import { clock } from '../store/time';
import { useStore } from '../store/store';
import LAND from './land.json';
import { stage } from './stage';

export const R = 300;
/** The city sits on top of the world, so leaving it is one continuous rise. */
export const CENTRE = new Vector3(0, -R - 5.4, 0);

export const toVec = (lat: number, lon: number, out = new Vector3()) => {
  const [a, b] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
  return out.set(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b));
};

/** Turns the Earth so this place is on top, with north towards the viewer. */
export function facing(lat: number, lon: number): Quaternion {
  const up = toVec(lat, lon);
  const north = new Vector3(0, 1, 0).addScaledVector(up, -up.y).normalize();
  const west = new Vector3().crossVectors(up, north);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(west, up, north).transpose());
}

const uniforms = { uSun: { value: new Vector3(1, 0, 0) }, uMix: { value: 0 }, uPx: { value: 1 } };
const LIGHT = 'uniform vec3 uSun; uniform float uMix; varying vec3 vN; varying float vRim; float day() { return smoothstep(-.12, .16, dot(vN, uSun)); }';
const VERT = `${LIGHT} attribute float kind; uniform float uPx; varying float vK;
  void main() { vN = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * vN); vRim = dot(n, normalize(-mv.xyz));`;

export function Globe({ earth }: { earth: RefObject<Group | null> }) {
  const parts = useMemo(() => {
    const n = LAND.length / 2;
    const pos = new Float32Array(n * 3);
    const v = new Vector3();
    for (let i = 0; i < n; i++) { toVec(LAND[i * 2]! / 10, LAND[i * 2 + 1]! / 10, v).multiplyScalar(R * 1.002); v.toArray(pos, i * 3); }
    const landGeo = new BufferGeometry();
    landGeo.setAttribute('position', new BufferAttribute(pos, 3));
    landGeo.setAttribute('kind', new BufferAttribute(new Float32Array(n), 1));
    const pinGeo = new BufferGeometry();
    pinGeo.setAttribute('position', new BufferAttribute(new Float32Array(16 * 3), 3));
    pinGeo.setAttribute('kind', new BufferAttribute(new Float32Array(16), 1));
    pinGeo.setDrawRange(0, 0);
    const dots = new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `${VERT} vK = kind; gl_Position = projectionMatrix * mv; gl_PointSize = (kind > 0. ? (kind > 1.5 ? 17. : 11.) : 2.9) * uPx; }`,
      fragmentShader: `${LIGHT} varying float vK; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1. || vRim < .02) discard;
        vec3 c = mix(vec3(.2, .4, .42), vec3(.98, .8, .6), day()); float a = smoothstep(.02, .35, vRim);
        if (vK > 0.) { c = vK > 1.5 ? vec3(1., .55, .42) : vec3(1.); a *= step(.62, d) + step(d, .4); }
        gl_FragColor = vec4(c, a * uMix); }`,
    });
    const sea = new Mesh(new SphereGeometry(R, 72, 48), new ShaderMaterial({
      uniforms, transparent: true,
      vertexShader: `${LIGHT} void main() { vN = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.); vRim = dot(normalize(normalMatrix * vN), normalize(-mv.xyz)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${LIGHT} void main() { vec3 c = mix(vec3(.012, .1, .12), vec3(.09, .36, .42), day()); float r = pow(1. - max(0., vRim), 3.);
        c += mix(vec3(.05, .2, .22), vec3(.98, .62, .42), day()) * r * .75; gl_FragColor = vec4(c, uMix); }`,
    }));
    const land = new Points(landGeo, dots), pins = new Points(pinGeo, dots);
    land.renderOrder = 2; pins.renderOrder = 3; pins.frustumCulled = false; sea.renderOrder = 1;
    return { land, pins, sea, dots };
  }, []);
  useEffect(() => () => { [parts.land.geometry, parts.pins.geometry, parts.sea.geometry, parts.dots, parts.sea.material].forEach((x) => (Array.isArray(x) ? x : [x]).forEach((y) => y.dispose())); }, [parts]);

  useFrame(({ gl }) => {
    const g = earth.current;
    if (!g?.visible) return;
    const { weather } = useStore.getState();
    // The point on Earth where the sun is overhead, from solar positions at two places.
    const at = { dayStart: weather?.dayStart ?? Date.now(), utcOffsetSec: 0, city: { id: 'eq', name: '', region: '', lat: 0, lon: 0 } };
    const h = weather ? clock.h : 0;
    const s = sunAt(at, h);
    const [al, az] = [(s.altitude * Math.PI) / 180, (s.azimuth * Math.PI) / 180];
    // At 0,0: up is +z, north is +y, east is +x in the geographic frame.
    uniforms.uSun.value.set(Math.cos(al) * Math.sin(az), Math.cos(al) * Math.cos(az), Math.sin(al)).normalize();
    uniforms.uPx.value = gl.getPixelRatio();
    const p = parts.pins.geometry.getAttribute('position') as BufferAttribute, k = parts.pins.geometry.getAttribute('kind') as BufferAttribute;
    const list = stage.pins.slice(0, 16);
    list.forEach((c, i) => { const v = toVec(c.lat, c.lon).multiplyScalar(R * 1.012); p.setXYZ(i, v.x, v.y, v.z); k.setX(i, c.on ? 2 : 1); });
    parts.pins.geometry.setDrawRange(0, list.length);
    p.needsUpdate = k.needsUpdate = true;
  });
  return <>{[parts.sea, parts.land, parts.pins].map((x, i) => <primitive key={i} object={x} />)}</>;
}
export const globeMix = uniforms.uMix;
