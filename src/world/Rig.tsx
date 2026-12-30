import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, Quaternion, Vector3, type Group } from 'three';
import { getMoonIllumination } from 'suncalc';
import { mix, smooth, toLab, toRgb, type Lab } from '../design/palette';
import { useStore } from '../store/store';
import { clock, isCalm } from '../store/time';
import { City } from './City';
import { duel, env, setSpace, type Env } from './env';
import { CENTRE, facing, Globe, globeMix, R } from './Globe';
import { kick } from './kit';
import { Sky } from './Sky';
import { activity, shooting, stage, stirs, wake, type Scene } from './stage';
import { toybox } from './toybox';
import { U } from './uniforms';

type V3 = [number, number, number];
interface Shot { pos: V3; look: V3; fov: number; /** Shifts the picture sideways, share of width. */ shift?: number; /** Raises the picture above a panel, share of height. */ lift?: number }
/** [phone, wide] */
const SHOTS: Record<Exclude<Scene, 'globe' | 'explore' | 'go'>, [Shot, Shot]> = {
  now: [{ pos: [-5, 7, 64], look: [1.5, 7.6, 0], fov: 32 }, { pos: [-7, 9, 60], look: [0, 7.4, 0], fov: 32, shift: -0.1 }],
  timeline: [{ pos: [57, 14, 68], look: [1, 7.6, 0], fov: 32, lift: 0.35 }, { pos: [50, 12, 30], look: [0, 7.4, 0], fov: 32, shift: -0.12, lift: 0.34 }],
  breathe: [{ pos: [4, 5.4, 21], look: [2, 7.6, -10], fov: 44 }, { pos: [4, 5.4, 21], look: [2, 7.4, -10], fov: 42 }],
  move: [{ pos: [-23, 7, 66], look: [2, 7, 0], fov: 32, lift: 0.35 }, { pos: [-20, 5, 44], look: [2, 7, 0], fov: 32, shift: -0.12, lift: 0.34 }],
  alerts: [{ pos: [38, 19, 74], look: [0, 7.6, 0], fov: 32, lift: 0.35 }, { pos: [28, 15, 52], look: [0, 7.4, 0], fov: 32, shift: -0.12, lift: 0.34 }],
  aura: [{ pos: [-33, 11, 76], look: [0, 7.6, 0], fov: 32, lift: 0.35 }, { pos: [-26, 10, 54], look: [0, 7.4, 0], fov: 32, shift: -0.12, lift: 0.34 }],
  duel: [{ pos: [0, 7, 58], look: [0.5, 7.6, 0], fov: 32, lift: 0.24 }, { pos: [0, 9, 60], look: [0, 7.4, 0], fov: 32, lift: 0.3 }],
};
const PALE = toLab('#ffffff');
const rgb = (c: Lab, out: Color, linear = false) => { const [r, g, b] = toRgb(c); return linear ? out.setRGB(r ** 2.2, g ** 2.2, b ** 2.2, 'srgb-linear') : out.setRGB(r, g, b, 'srgb-linear'); };

/** Damped copies of the environment, so weather never jumps even when the data does. */
interface Soft { cloud: number; wet: number; haze: number; rain: number; night: number; hum: number; heat: number; fog: number; wx: number; wz: number; pm: number }
const target = (e: Env): Soft => {
  const s = Math.min(2, e.wind / 30), a = (e.windDir * Math.PI) / 180;
  return {
    cloud: e.cloud, wet: e.wet, haze: e.haze, rain: smooth(0, 9, e.rain) * 0.9 + (e.rain > 0.15 ? 0.1 : 0), night: smooth(3, -7, e.altitude), hum: e.humidity / 100, heat: smooth(34, 46, e.feels),
    fog: 0.0035 + 0.075 * smooth(9000, 600, e.visibility) + 0.028 * e.haze, wx: Math.sin(a) * s, wz: -Math.cos(a) * s, pm: e.pm25,
  };
};

export function Rig() {
  const { camera, size, gl, invalidate } = useThree();
  const cam = camera as PerspectiveCamera;
  const key = useMemo(() => {
    const l = new DirectionalLight(0xffffff, 1);
    l.castShadow = true;
    Object.assign(l.shadow.camera, { left: -27, right: 27, top: 22, bottom: -20, near: 10, far: 130 });
    l.shadow.bias = -0.0006; l.shadow.normalBias = 0.05;
    return l;
  }, []);
  const hemi = useMemo(() => new HemisphereLight(0xffffff, 0xffffff, 1), []);
  const planet = useRef<Group>(null), earth = useRef<Group>(null), city = useRef<Group>(null);
  const s = useRef({ soft: [target(env.a), target(env.a)] as [Soft, Soft], pos: new Vector3(), look: new Vector3(), fov: 32, shift: 0, lift: 0, mix: 0, sun: new Vector3(), lastSun: new Vector3(9, 9, 9), t: 0, amb: 1, first: true, sx: 0.5, sy: 0.5, px: 0, py: 0, spinX: 0, spinY: 0 });

  useEffect(() => {
    return () => { key.shadow.map?.dispose(); key.dispose(); };
  }, [key]);
  useEffect(() => {
    // Cheaper sky on small budgets.
    U.uOct.value = gl.getPixelRatio() <= 1 ? 3 : 4;
    gl.shadowMap.needsUpdate = true;
  });

  const qFrom = useMemo(() => new Quaternion(), []);
  useFrame((_, rawDt) => {
    const c = s.current;
    const calm = isCalm();
    const { paused, city: chosen, weather: shown } = useStore.getState();
    const place = shown?.city ?? chosen;
    const dt = Math.min(rawDt, 0.05);
    const snap = c.first || calm;
    const ease = (rate: number) => (snap ? 1 : 1 - Math.exp(-rate * Math.min(rawDt, 0.1)));
    const now = performance.now();

    // Ambient motion: full while people interact, a slow drift when left alone, none when paused.
    const want = paused || calm ? 0 : now < activity.until() ? 1 : 0.45;
    c.amb += (want - c.amb) * (snap ? 1 : 1 - Math.exp(-dt * 2));
    const adt = dt * c.amb;
    U.uT.value = (U.uT.value + adt) % 3600;

    const portrait = size.width / size.height < 0.9;
    const isGlobe = stage.scene === 'globe';
    const w = [env.a, env.b ?? env.a];
    for (const i of [0, 1] as const) {
      const e = w[i]!, goal = target(e), k = c.soft[i];
      const r = ease(4.5);
      for (const n of Object.keys(goal) as (keyof Soft)[]) k[n] += (goal[n] - k[n]) * r;
      const { theme } = e;
      rgb(theme.top, U.uTop.value[i]); rgb(theme.horizon, U.uHor.value[i]); rgb(theme.sun, U.uSunC.value[i]);
      // Clouds move away from the text colour, never towards it.
      rgb(theme.dark ? mix(theme.top, theme.horizon, 0.42) : mix(mix(theme.top, theme.horizon, 0.3), PALE, 0.72), U.uCloudC.value[i]);
      U.uCloud.value[i] = k.cloud; U.uWet.value[i] = k.wet; U.uHaze.value[i] = k.haze; U.uNight.value[i] = k.night; U.uHum.value[i] = k.hum; U.uHeat.value[i] = calm ? 0 : k.heat;
      U.uFogD.value[i] = k.fog; U.uRainAmt.value[i] = k.rain; U.uWindV.value[i]!.set(k.wx, k.wz);

      const alt = (e.altitude * Math.PI) / 180, az = (e.azimuth * Math.PI) / 180;
      const dir = U.uLight.value[i]!;
      const moonlit = e.altitude < -1.5;
      if (moonlit) dir.set(0.45, 0.8, 0.4).normalize();
      else dir.set(-Math.sin(az) * Math.cos(alt), Math.max(0.05, Math.sin(alt)), Math.cos(az) * Math.cos(alt)).normalize();
      const day = smooth(-2, 14, e.altitude), dim = 1 - 0.72 * k.cloud * k.cloud - 0.35 * k.haze;
      const strength = moonlit ? 0.28 : (0.5 + 2.1 * smooth(-1.5, 9, e.altitude)) * Math.max(0.12, dim);
      rgb(moonlit ? toLab('#9fc4d6') : mix(theme.sun, PALE, 0.45 * day), U.uLightC.value[i]!, true).multiplyScalar(strength);
      const amb = 0.42 + 0.75 * day + 0.25 * k.cloud * day;
      rgb(mix(theme.top, PALE, 0.35 * day), U.uAmbC.value[i]!, true).multiplyScalar(amb * (1 + 0.9 * (1 - day)));
      rgb(mix(theme.horizon, theme.top, 0.35), U.uGndC.value[i]!, true).multiplyScalar(amb * 0.72 * (1 + 0.6 * (1 - day)));
    }
    // three's lights divide by PI for Lambert surfaces.
    key.color.copy(U.uLightC.value[0]!); key.intensity = Math.PI;
    hemi.color.copy(U.uAmbC.value[0]!); hemi.groundColor.copy(U.uGndC.value[0]!); hemi.intensity = Math.PI;
    c.sun.copy(U.uLight.value[0]!);
    if (c.sun.distanceToSquared(c.lastSun) > 0.00006) { c.lastSun.copy(c.sun); key.position.copy(c.sun).multiplyScalar(62); gl.shadowMap.needsUpdate = true; }

    // Touch the Sky.
    const gust = U.uGust.value;
    let gx = 0, gy = 0;
    for (let i = 0; i < 6; i++) {
      const k = stirs[i], v = U.uStir.value[i]!;
      if (!k) { v.set(0, 0, 0, 0); continue; }
      k.life = Math.max(0, k.life - dt * 0.42);
      const e = k.life * k.life;
      v.set((k.x * size.width) / size.height, k.y, k.dx * e, k.dy * e);
      gx += k.dx * e; gy += k.dy * e;
    }
    gust.x += (MathUtils.clamp(gx * 1.6, -1.4, 1.4) - gust.x) * ease(3);
    gust.y += (MathUtils.clamp(gy * 1.6, -1, 1) - gust.y) * ease(3);
    U.uDrift.value.x -= adt * (c.soft[0].wx * 0.09 + 0.004) + gust.x * dt * 0.12;
    U.uDrift.value.y += adt * 0.006;

    // Camera.
    c.mix += ((isGlobe ? 1 : 0) - c.mix) * ease(isGlobe ? 1.7 : 2.3);
    if (Math.abs(c.mix - (isGlobe ? 1 : 0)) < 0.0005) c.mix = isGlobe ? 1 : 0;
    setSpace(isGlobe);
    const free = stage.scene === 'explore', o = toybox.orbit;
    const shot: Shot = free
      ? { pos: [o.x + Math.sin(o.az) * Math.cos(o.el) * o.far, o.y + Math.sin(o.el) * o.far, o.z + Math.cos(o.az) * Math.cos(o.el) * o.far], look: [o.x, o.y, o.z], fov: portrait ? 40 : 34, lift: portrait ? 0.06 : 0.04 }
      : SHOTS[stage.scene === 'globe' || stage.scene === 'explore' ? 'now' : stage.scene === 'go' ? 'move' : stage.scene][portrait ? 0 : 1];
    const r = ease(free ? 5.5 : 3.1);
    const drop = stage.scene === 'now' ? stage.scroll : 0;
    const vx = shot.pos[0], vy = shot.pos[1] - drop * 9, vz = shot.pos[2] + drop * 6;
    c.pos.x += (vx - c.pos.x) * r; c.pos.y += (vy - c.pos.y) * r; c.pos.z += (vz - c.pos.z) * r;
    c.look.x += (shot.look[0] - c.look.x) * r; c.look.y += (shot.look[1] - drop * 6 - c.look.y) * r; c.look.z += (shot.look[2] - c.look.z) * r;
    c.fov += (shot.fov - c.fov) * r; c.shift += ((shot.shift ?? 0) - c.shift) * r; c.lift = stage.lift ?? c.lift + ((shot.lift ?? 0) - c.lift) * r;
    // Parallax stays under two degrees.
    c.px += ((calm || paused ? 0 : stage.px) - c.px) * ease(2.5); c.py += ((calm || paused ? 0 : stage.py) - c.py) * ease(2.5);
    const m = c.mix, rise = m * m * (3 - 2 * m);
    const reach = c.pos.distanceTo(c.look);
    cam.position.copy(c.pos).add({ x: c.px * reach * 0.026, y: -c.py * reach * 0.014, z: 0 } as Vector3);
    const aim = c.look.clone();
    if (rise > 0) {
      const half = Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.min(1, size.width / size.height));
      const far = (R / Math.sin(half)) * (portrait ? 1.13 : 1.28);
      const out = new Vector3(0, 0.62, 0.785).multiplyScalar(far).add(CENTRE);
      // Travel in log distance, so the first metres and the last thousand feel alike.
      const e = (Math.pow(far / 60, rise) - 1) / (far / 60 - 1);
      cam.position.lerp(out, e);
      aim.lerp(CENTRE, Math.min(1, e * 3.2));
      if (portrait) aim.y -= far * 0.02 * e;
    }
    cam.fov = c.fov; cam.near = m > 0.02 ? 1 : 0.4; cam.far = 90 + 5200 * smooth(0, 0.05, m) + 300;
    cam.aspect = size.width / size.height;
    cam.lookAt(aim);
    const shift = c.shift * (1 - rise) + (portrait ? 0 : -0.16 * rise);
    cam.setViewOffset(size.width, size.height, shift * size.width, c.lift * (1 - rise) * size.height, size.width, size.height);
    cam.updateProjectionMatrix();

    // Globe.
    globeMix.value = smooth(0.08, 0.55, m);
    U.uSpace.value = smooth(0.1, 0.7, m);
    if (earth.current && planet.current && city.current) {
      earth.current.visible = m > 0.05;
      qFrom.copy(facing(place.lat, place.lon));
      if (m < 0.06) earth.current.quaternion.copy(qFrom); else earth.current.quaternion.slerp(qFrom, ease(2.6));
      const sp = stage.spin;
      if (isGlobe) { sp.y += sp.vy; sp.x = MathUtils.clamp(sp.x + sp.vx, -1.1, 1.1); sp.vy *= 0.94; sp.vx *= 0.94; if (Math.abs(sp.vx) + Math.abs(sp.vy) > 0.0004) wake(200); }
      else { sp.x *= 1 - ease(3); sp.y *= 1 - ease(3); sp.vx = sp.vy = 0; }
      planet.current.rotation.set(sp.x + 0.5 * rise, Math.PI * rise + sp.y, 0, 'XYZ');
      city.current.scale.setScalar(1 + 0.6 * rise);
      city.current.visible = m < 0.72 && !(isGlobe && m > 0.55 && earth.current.quaternion.angleTo(qFrom) > 0.02);
    }

    // Sky uniforms that depend on the camera.
    const pr = gl.getPixelRatio();
    U.uRes.value.set(size.width * pr, size.height * pr);
    const pitch = Math.asin(MathUtils.clamp((aim.y - cam.position.y) / Math.max(0.01, aim.distanceTo(cam.position)), -1, 1));
    U.uHorizon.value = MathUtils.lerp(MathUtils.clamp(0.5 - Math.tan(pitch) / Math.tan((cam.fov * Math.PI) / 360) / 2 - 0.1, 0.04, 0.6) + c.lift, -0.4, rise);
    U.uFogBase.value = cam.position.distanceTo(c.look) - 12;
    const spl = stage.split;
    U.uSplit.value = spl === null || !env.b ? 1e6 : spl * size.width * pr;
    const up = (e: Env, i: 0 | 1) => {
      const p = U.uSunP.value[i]!;
      if (i === 0 && stage.sun) p.set(stage.sun.x, 1 - stage.sun.y);
      else { const h = (i ? duel.h() : clock.h) % 24; p.set(stage.split === null ? 0.42 + (0.5 * h) / 24 : 0.06 + i * 0.5 + (0.38 * h) / 24, Math.min(0.77, U.uHorizon.value + 0.04 + 0.3 * Math.sin(Math.max(-0.4, (e.altitude * Math.PI) / 180)))); }
      U.uSunOn.value[i] = smooth(-3, 0.5, e.altitude) * (1 - rise);
    };
    up(env.a, 0);
    if (env.b) up(env.b, 1);
    U.uSunR.value = Math.min(0.036, 17 / size.height) * (1 + kick.sun * 0.9);
    const mo = getMoonIllumination(new Date(useStore.getState().weather?.dayStart ?? Date.now()));
    U.uMoon.value.set(portrait ? 0.8 : 0.72, portrait ? 0.52 : 0.72, (mo.waxing ? -1 : 1) * mo.fraction * 0.05, mo.fraction > 0.97 ? 0 : 1);
    if (mo.fraction < 0.06) U.uMoon.value.y = -2;
    U.uRainbow.value += ((env.a.rain > 0.2 && env.a.rain < 4 && env.a.cloud <= 0.9 && env.a.altitude > 1 && env.a.altitude < 40 ? 1 : 0) - U.uRainbow.value) * ease(1.2);
    if (shooting.t > 0) { shooting.t = Math.max(0, shooting.t - dt * 1.1); U.uStar.value.set(shooting.x, shooting.y, 0, shooting.t); } else U.uStar.value.w = 0;

    const share = stage.motes ?? smooth(0, 200, c.soft[0].pm);
    const deep = stage.scene === 'breathe' ? 1 : 0.05 + 0.06 * c.soft[0].haze;
    U.uMotes.value += (Math.max(0, share * deep) - U.uMotes.value) * ease(2.6);
    stage.thrust *= Math.exp(-dt * 1.3);
    U.uFly.value = (U.uFly.value + adt * (stage.scene === 'breathe' ? 0.7 : 0.1) + stage.thrust * dt) % 24;

    if (Math.abs(c.mix - (isGlobe ? 1 : 0)) > 0.001 || c.pos.distanceToSquared({ x: vx, y: vy, z: vz } as Vector3) > 0.002) wake(200);
    c.first = false;
    if (stage.thrust > 0.05) invalidate();
  });

  return (
    <>
      <primitive object={key} /><primitive object={key.target} /><primitive object={hemi} />
      <Sky />
      <group position={CENTRE}>
        <group ref={planet}>
          <group ref={earth} visible={false}><Globe earth={earth} /></group>
          <group ref={city} position={[-CENTRE.x, -CENTRE.y, -CENTRE.z]}><City /></group>
        </group>
      </group>
    </>
  );
}
