import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, LinearFilter, Matrix4, Mesh, Points, Quaternion, RepeatWrapping, ShaderMaterial, SphereGeometry, Texture, TextureLoader, Vector3, type Group } from 'three';
import { sunAt } from '../engine/light';
import { clock } from '../store/time';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import LAND from './land.json';
import { stage, wake } from './stage';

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

const uniforms = { uSun: { value: new Vector3(1, 0, 0) }, uMix: { value: 0 }, uPx: { value: 1 }, uDay: { value: null as Texture | null }, uNight: { value: null as Texture | null }, uLive: { value: null as Texture | null }, uPhoto: { value: 0 }, uFresh: { value: 0 } };
const LIVE = (day: string) => `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg&TIME=${day}`;
/** The day whose clouds are on the Earth, once NASA has answered. */
export const photo: { day: string | null; on: Set<() => void> } = { day: null, on: new Set() };
let asked = false;
const load = (url: string) => new Promise<Texture>((ok, no) => { new TextureLoader().setCrossOrigin('anonymous').load(url, (t) => { t.generateMipmaps = false; t.minFilter = LinearFilter; t.wrapS = RepeatWrapping; ok(t); }, undefined, no); });
/** Real Earth: NASA's Blue Marble and city lights come with the app; yesterday's satellite pass is fetched, because today's is still being flown. */
function dress(live: boolean) {
  if (asked) return;
  asked = true;
  const B = import.meta.env.BASE_URL;
  Promise.all([load(`${B}earth/day.jpg`), load(`${B}earth/night.jpg`)]).then(([d, n]) => { uniforms.uDay.value = d; uniforms.uNight.value = n; uniforms.uPhoto.value = 1; wake(1500); }).catch(() => { asked = false; });
  const day = new Date(Date.now() - 26 * 3_600_000).toISOString().slice(0, 10);
  if (live) load(LIVE(day)).then((t) => { uniforms.uLive.value = t; uniforms.uFresh.value = 1; photo.day = day; photo.on.forEach((f) => f()); wake(1500); }).catch(() => {});
}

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
      fragmentShader: `${LIGHT} uniform sampler2D uDay; uniform sampler2D uNight; uniform sampler2D uLive; uniform float uPhoto; uniform float uFresh;
        void main() { vec3 c = mix(vec3(.012, .1, .12), vec3(.09, .36, .42), day());
        if (uPhoto > .5) {
          vec3 n = normalize(vN); vec2 uv = vec2(atan(n.x, n.z) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.14159265 + .5);
          vec3 land = texture2D(uDay, uv).rgb * 1.15 + .02;
          // The satellite sees nothing in the polar night, so the map shows through there.
          if (uFresh > .5) { vec3 s = texture2D(uLive, uv).rgb; land = mix(land, s * 1.04, smoothstep(.03, .10, max(s.r, max(s.g, s.b))) * smoothstep(.375, .335, abs(uv.y - .5))); }
          vec3 lit = land * (.28 + .86 * smoothstep(-.05, .55, dot(n, uSun)));
          vec3 dark = texture2D(uNight, uv).rgb; dark = dark * dark * 2.6 + vec3(.012, .02, .05) + land * .035;
          c = mix(dark, lit, smoothstep(-.14, .12, dot(n, uSun)));
        }
        float r = pow(1. - max(0., vRim), 3.);
        c += mix(vec3(.05, .2, .22), mix(vec3(.98, .62, .42), vec3(.42, .68, .98), uPhoto), day()) * r * .75; gl_FragColor = vec4(c, uMix); }`,
    }));
    const land = new Points(landGeo, dots), pins = new Points(pinGeo, dots);
    land.renderOrder = 2; pins.renderOrder = 3; pins.frustumCulled = false; sea.renderOrder = 1;
    return { land, pins, sea, dots };
  }, []);
  useEffect(() => () => { [parts.land.geometry, parts.pins.geometry, parts.sea.geometry, parts.dots, parts.sea.material].forEach((x) => (Array.isArray(x) ? x : [x]).forEach((y) => y.dispose())); }, [parts]);

  useFrame(({ gl }) => {
    const g = earth.current;
    if (!g?.visible) return;
    dress(!SHOWCASE_BUILD);
    parts.land.visible = uniforms.uPhoto.value < 0.5;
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
