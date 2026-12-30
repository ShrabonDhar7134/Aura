import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { Stage } from '../cast/Stage';
import type { ProfileId } from '../engine';
import { useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { env, onEnv } from '../world/env';
import css from './FieldScene.module.css';

export interface FilmHandle { act: () => void }

/** Plays a small 3D set. It runs only while on screen, stops for the pause button, and settles in calm mode. */
export default function Film({ who, onFail, ref }: { who: ProfileId; onFail: () => void; ref?: Ref<FilmHandle> }) {
  const box = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), run = useRef<(ms: number) => void>(() => {});
  const calm = useCalm(), paused = useStore((s) => s.paused), quality = useStore((s) => s.quality);
  const still = calm || paused;
  const quiet = useRef(still); quiet.current = still;
  const fail = useRef(onFail); fail.current = onFail;
  useImperativeHandle(ref, () => ({ act: () => { stage.current?.act(); run.current(3200); } }), []);

  useEffect(() => {
    // A disposed WebGL canvas cannot be used again, so every set gets a new one.
    const c = document.createElement('canvas'); c.className = css.canvas!; c.dataset.film = ''; box.current!.append(c);
    const low = quality === 'low' || (quality === 'auto' && (navigator.hardwareConcurrency || 4) <= 4 && innerWidth < 700);
    let film: Stage;
    try { film = new Stage(c, who, low); } catch { c.remove(); fail.current(); return; }
    stage.current = film;
    let raf = 0, last = 0, near = false, seen = false, until = 0, up = false, over = false;
    // Watches the time between frames. A slow device gets fewer pixels, then rests between frames so the page
    // always answers first, and after ten seconds holds still until it is touched.
    let ms = 16, count = 0, slow: 0 | 1 | 2 = 0, rest = 0, tired = 0;
    const size = () => { if (c.clientWidth) film.resize(c.clientWidth, c.clientHeight, slow ? 0.6 : 1); };
    const loop = (now: number) => {
      const gap = last ? now - last : 16, dt = Math.min(slow === 2 ? 0.16 : 0.05, gap / 1000); last = now;
      if (slow < 2 && gap < 2000) { ms += (gap - ms) * 0.12; if (++count > 14 && ms > (slow ? 70 : 42)) { slow = slow ? 2 : 1; c.dataset.slow = String(slow); count = 0; ms = 16; tired = now + 10_000; size(); } }
      const from = performance.now();
      film.frame(dt, env.a);
      const on = !document.hidden && near && (now < until || (seen && !quiet.current && (slow < 2 || now < tired)));
      if (on && slow === 2) { raf = -1; rest = window.setTimeout(() => { raf = over ? 0 : requestAnimationFrame(loop); }, Math.min(500, 60 + (performance.now() - from) * 2)); } else raf = on ? requestAnimationFrame(loop) : 0;
    };
    /** Only a sliver showing gets one fresh frame, not a running film. */
    const go = (ms = 0) => { if (seen) until = Math.max(until, performance.now() + ms); if (up && near && !raf) { last = 0; raf = requestAnimationFrame(loop); } };
    run.current = go;
    film.ready.then(() => { if (over) return; up = true; size(); for (let i = 0; i < 12; i++) film.step(0.05, env.a); film.frame(0.016, env.a); c.dataset.shown = ''; go(900); }).catch(() => { if (!over) fail.current(); });
    const io = new IntersectionObserver(([e]) => { near = !!e?.isIntersecting; seen = near && e!.intersectionRatio >= 0.25; if (near) go(300); }, { threshold: [0, 0.25] }); io.observe(c);
    const ro = new ResizeObserver(() => { size(); go(200); }); ro.observe(c);
    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2] as const; };
    const move = (e: PointerEvent) => { film.gaze(...at(e)); go(1200); }, leave = () => { film.gaze(0, 0); go(900); };
    const tap = (e: MouseEvent) => { if (!film.poke(...at(e as PointerEvent))) film.act(); navigator.vibrate?.(8); go(3200); };
    const lost = (e: Event) => { e.preventDefault(); if (!over) fail.current(); }, vis = () => { if (!document.hidden) go(300); };
    const off = onEnv(() => go(400));
    c.addEventListener('pointermove', move); c.addEventListener('pointerleave', leave); c.addEventListener('click', tap); c.addEventListener('webglcontextlost', lost); document.addEventListener('visibilitychange', vis);
    return () => { over = true; cancelAnimationFrame(raf); clearTimeout(rest); io.disconnect(); ro.disconnect(); off(); c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); c.removeEventListener('click', tap); c.removeEventListener('webglcontextlost', lost); document.removeEventListener('visibilitychange', vis); film.dispose(); stage.current = null; c.remove(); };
  }, [who, quality]);
  useEffect(() => run.current(still ? 200 : 0), [still]);
  return <div ref={box} className={css.fill} aria-hidden="true" />;
}
