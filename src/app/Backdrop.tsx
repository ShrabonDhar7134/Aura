import { lazy, Suspense, useEffect, useState } from 'react';
import { useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { shootingStar, stage, stir, wake } from '../world/stage';
import { blip } from '../features/blip';
import { toybox } from '../world/toybox';
import css from './Backdrop.module.css';

const World = lazy(() => import('../world/World'));

const canWebgl = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
};

/** The CSS sky is always underneath: it is the first paint, and the whole picture when WebGL is missing. */
export function Backdrop() {
  const quality = useStore((s) => s.quality);
  const calm = useCalm();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const on = ready && !failed && quality !== 'off';

  useEffect(() => {
    // Let the headline paint before the 3D code is even requested.
    const go = () => (canWebgl() ? setReady(true) : setFailed(true));
    const id = 'requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 1200 }) : setTimeout(go, 300);
    return () => ('cancelIdleCallback' in window ? cancelIdleCallback(id as number) : clearTimeout(id));
  }, []);
  useEffect(() => {
    if (on) document.documentElement.dataset.world = ''; else delete document.documentElement.dataset.world;
  }, [on]);

  useEffect(() => {
    let lx = 0, ly = 0, tap = 0, peek = 0, from: { x: number; y: number; t: number } | null = null;
    // Anything marked data-solid (panels, buttons, the dock) is not sky.
    const sky = (e: PointerEvent) => e.target instanceof Element && !e.target.closest('[data-solid], button, a, input, [role=slider]');
    const move = (e: PointerEvent) => {
      stage.px = (e.clientX / innerWidth) * 2 - 1; stage.py = (e.clientY / innerHeight) * 2 - 1;
      wake(1200);
      const [dx, dy] = [(e.clientX - lx) / innerHeight, (ly - e.clientY) / innerHeight];
      lx = e.clientX; ly = e.clientY;
      // With a mouse, things that can be touched say so.
      if (e.pointerType === 'mouse' && !e.buttons && e.timeStamp - peek > 90) { peek = e.timeStamp; document.documentElement.toggleAttribute('data-touchable', sky(e) && stage.scene !== 'globe' && !!toybox.pick?.(e.clientX, e.clientY, false)); }
      if (Math.abs(dx) + Math.abs(dy) > 0.3 || !sky(e)) return;
      if (stage.scene === 'explore' && (e.buttons || e.pointerType === 'touch')) return;
      if (stage.scene === 'globe') { if (e.buttons || e.pointerType === 'touch') { stage.spin.vy = dx * 1.9; stage.spin.vx = -dy * 1.9; wake(900); } return; }
      const push = e.pointerType === 'mouse' && !e.buttons ? 0.35 : 1.3;
      stir(e.clientX / innerWidth, 1 - e.clientY / innerHeight, dx * push, dy * push);
      if (stage.scene === 'breathe' && (e.buttons || e.pointerType === 'touch')) stage.thrust = Math.min(16, stage.thrust + (Math.abs(dx) + Math.abs(dy)) * 46);
    };
    const press = (e: PointerEvent) => {
      lx = e.clientX; ly = e.clientY;
      if (!sky(e)) return;
      // A small surprise: double-tap the night.
      if (e.timeStamp - tap < 350 && Number(getComputedStyle(document.documentElement).getPropertyValue('--night')) > 0.6) { shootingStar(e.clientX / innerWidth, 1 - e.clientY / innerHeight); useStore.getState().touch('star', e.clientX, e.clientY); tap = 0; from = null; return; }
      tap = e.timeStamp;
      from = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const lift = (e: PointerEvent) => {
      const f = from; from = null;
      if (!f || !sky(e) || Math.hypot(e.clientX - f.x, e.clientY - f.y) > 9 || e.timeStamp - f.t > 500 || stage.scene === 'globe' || stage.scene === 'duel') return;
      const id = toybox.pick?.(e.clientX, e.clientY, true);
      if (id) { blip(id); useStore.getState().touch(id, e.clientX, e.clientY); } else useStore.getState().set({ touched: null });
    };
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerdown', press, { passive: true });
    addEventListener('pointerup', lift, { passive: true });
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', press); removeEventListener('pointerup', lift); };
  }, []);

  const tilt = useStore((s) => s.tilt);
  useEffect(() => {
    if (!tilt || calm) return;
    const f = (e: DeviceOrientationEvent) => {
      stage.px = Math.max(-1, Math.min(1, (e.gamma ?? 0) / 25)); stage.py = Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 25));
      wake(400);
    };
    addEventListener('deviceorientation', f);
    return () => removeEventListener('deviceorientation', f);
  }, [tilt, calm]);

  return (
    <div className={css.back} aria-hidden="true">
      <div className={css.sky} />
      {!on && <Skyline />}
      {on && <Suspense fallback={null}><World onFail={() => setFailed(true)} /></Suspense>}
      <div className={css.veil} />
    </div>
  );
}

/** A flat paper city for browsers without WebGL. Same palette, same horizon. */
function Skyline() {
  let r = 11;
  const n = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const row = (k: number) => {
    let x = -10, d = '';
    while (x < 1010) { const w = 15 + n() * 20, mid = Math.exp(-(((x - 640) / 170) ** 2)), h = 16 + n() * 32 + mid * (40 + n() * 90) * k; d += `M${x} 300v${-h}h${w}v${h}z`; x += w + 2; }
    return d;
  };
  const [far, near] = [row(1), row(0.6)];
  return (
    <svg className={css.skyline} viewBox="0 0 1000 360" preserveAspectRatio="xMidYMax slice">
      <path d={far} fill="var(--ink)" opacity="0.22" /><path d={near} fill="var(--ink)" opacity="0.5" />
      <rect y="299" width="1000" height="70" fill="var(--top)" /><path d="M0 308h1000M120 322h260M560 326h320M300 342h400" stroke="var(--horizon)" strokeWidth="2" />
    </svg>
  );
}
