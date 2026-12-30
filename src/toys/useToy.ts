import { useEffect, useRef } from 'react';
import { useCalm } from '../store/hooks';
import { useStore } from '../store/store';

export interface Hand { x: number; y: number; dx: number; dy: number; down: boolean; in: boolean }
export interface Frame { g: CanvasRenderingContext2D; w: number; h: number; t: number; dt: number; hand: Hand; ink: string; accent: string; bg: string }

/**
 * One small stage per toy. It runs only while on screen, stops for the pause button,
 * and in calm mode draws a single settled picture that still answers to touch.
 */
export function useToy(draw: (f: Frame) => void, still: unknown[] = []): { ref: React.RefObject<HTMLCanvasElement | null>; poke: () => void } {
  const ref = useRef<HTMLCanvasElement>(null), fn = useRef(draw), run = useRef(() => {}), rest = useRef(() => {});
  fn.current = draw;
  const calm = useCalm(), paused = useStore((s) => s.paused);
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d');
    if (!g) return;
    let raf = 0, last = 0, t = 3, seen = false, until = 0, lifted = false, touch = false;
    const hand: Hand = { x: -1e3, y: -1e3, dx: 0, dy: 0, down: false, in: false };
    const loop = (now: number) => {
      const pr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight;
      if (!w) { raf = 0; return; }
      if (c.width !== Math.round(w * pr) || c.height !== Math.round(h * pr)) { c.width = Math.round(w * pr); c.height = Math.round(h * pr); }
      const dt = last ? Math.min(0.04, (now - last) / 1000) : 0.016;
      last = now; t += dt;
      g.setTransform(pr, 0, 0, pr, 0, 0); g.clearRect(0, 0, w, h);
      const s = getComputedStyle(c);
      fn.current({ g, w, h, t, dt, hand, ink: s.color, accent: s.getPropertyValue('--accent'), bg: s.getPropertyValue('--bg') });
      hand.dx *= 0.7; hand.dy *= 0.7;
      // A quick tap can end between two frames, so a press lasts until it has been drawn once.
      if (lifted) { lifted = false; hand.down = false; if (touch) { hand.in = false; hand.x = hand.y = -1e3; } }
      const idle = (calm || paused) && now > until;
      raf = seen && !idle ? requestAnimationFrame(loop) : 0;
    };
    // Nobody touched it: in calm mode, work out the settled picture unseen and draw only that.
    const settle = () => { if (!calm && !paused) { go(); return; } if (!seen || raf) return; last = 0; const held = until; until = 0; for (let i = 0; i < 24; i++) { last = performance.now() - 40; loop(performance.now()); cancelAnimationFrame(raf); raf = 0; } until = held; };
    const go = () => { until = performance.now() + 2600; if (!raf && seen) { last = 0; raf = requestAnimationFrame(loop); } };
    run.current = go; rest.current = settle;
    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (hand.in) { hand.dx = x - hand.x; hand.dy = y - hand.y; } hand.x = x; hand.y = y; hand.in = true; go(); };
    const out = () => { if (hand.down) { lifted = touch = true; return; } hand.in = false; hand.x = hand.y = -1e3; };
    const press = (e: PointerEvent) => { hand.in = false; at(e); hand.down = true; lifted = false; }, lift = (e: PointerEvent) => { lifted = true; touch = e.pointerType !== 'mouse'; };
    const io = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; if (seen) settle(); else { cancelAnimationFrame(raf); raf = 0; } }, { rootMargin: '60px' });
    io.observe(c);
    const ro = new ResizeObserver(settle); ro.observe(c);
    c.addEventListener('pointermove', at); c.addEventListener('pointerdown', press); c.addEventListener('pointerup', lift); c.addEventListener('pointerleave', out); c.addEventListener('pointercancel', out);
    return () => { cancelAnimationFrame(raf); raf = 0; io.disconnect(); ro.disconnect(); c.removeEventListener('pointermove', at); c.removeEventListener('pointerdown', press); c.removeEventListener('pointerup', lift); c.removeEventListener('pointerleave', out); c.removeEventListener('pointercancel', out); };
  }, [calm, paused]);
  useEffect(() => rest.current(), still); // eslint-disable-line react-hooks/exhaustive-deps
  return { ref, poke: () => run.current() };
}
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const random = (seed: number) => { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; };
