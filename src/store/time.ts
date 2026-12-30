import { clamp } from '../design/palette';
import { useStore } from './store';

/**
 * The one shared clock. It changes on every frame of a drag, so it lives outside React:
 * the sky and the sun handle read it directly, and React hears about whole hours only.
 */
export const clock = { h: 0 };
type Fn = (h: number) => void;
const subs = new Set<Fn>();
export const onClock = (f: Fn): (() => void) => { subs.add(f); return () => void subs.delete(f); };

let raf = 0;
const stop = () => { cancelAnimationFrame(raf); raf = 0; };

export const maxHour = () => (useStore.getState().weather?.hours.length ?? 24) - 0.01;

function write(h: number) {
  clock.h = clamp(h, 0, maxHour());
  const hour = Math.floor(clock.h);
  if (useStore.getState().hour !== hour) useStore.setState({ hour });
  subs.forEach((f) => f(clock.h));
}

/** The city's current hour, or the demo's frozen one. */
export function cityNow(): number {
  const { base: w } = useStore.getState();
  if (!w) return new Date().getHours() + new Date().getMinutes() / 60;
  return w.frozenNow ?? clamp((Date.now() - w.dayStart) / 3_600_000, 0, w.hours.length - 0.01);
}

export function setTime(h: number): void {
  stop();
  if (useStore.getState().live || useStore.getState().playing) useStore.setState({ live: false, playing: false });
  write(h);
}

export const isCalm = () => {
  const { motion } = useStore.getState();
  return motion === 'calm' || (motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
};

/** Travels to a time so the sky passes through the hours between. */
export function travelTo(h: number, then?: () => void): void {
  stop();
  const from = clock.h;
  const to = clamp(h, 0, maxHour());
  useStore.setState({ playing: false });
  if (isCalm() || Math.abs(to - from) < 0.02) { write(to); then?.(); return; }
  const ms = clamp(500 + Math.abs(to - from) * 70, 600, 1500);
  const t0 = performance.now();
  const step = (t: number) => {
    const k = clamp((t - t0) / ms);
    write(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) raf = requestAnimationFrame(step);
    else { raf = 0; then?.(); }
  };
  raf = requestAnimationFrame(step);
}

export function jumpTo(h: number): void {
  useStore.setState({ live: false });
  travelTo(h);
}
export function goLive(): void {
  useStore.setState({ now: cityNow() });
  travelTo(cityNow(), () => useStore.setState({ live: true }));
}

export const DAY_MS = 20_000;
/** Play My Day: the whole shown day in 20 seconds. Pausing keeps the place. */
export function play(ms = DAY_MS, from = clock.h): void {
  stop();
  const day = Math.floor(clock.h / 24) * 24;
  if (from !== clock.h) write(from);
  const end = Math.min(day + 23.99, maxHour());
  if (clock.h >= end - 0.1) write(day);
  useStore.setState({ playing: true, live: false });
  let last = performance.now();
  const step = (t: number) => {
    write(clock.h + (Math.min(t - last, 100) / ms) * 24);
    last = t;
    if (clock.h < end) raf = requestAnimationFrame(step);
    else { raf = 0; useStore.setState({ playing: false }); }
  };
  raf = requestAnimationFrame(step);
}
export function playFromStart(): void { setTime(Math.floor(clock.h / 24) * 24); play(); }
export function pausePlay(): void { stop(); useStore.setState({ playing: false }); }

/** Starts following the clock. Call once. */
export function startClock(): () => void {
  const tick = () => {
    const now = cityNow();
    if (Math.abs(useStore.getState().now - now) > 0.001) useStore.setState({ now });
    if (useStore.getState().live && !raf) write(now);
  };
  tick();
  const id = setInterval(tick, 30_000);
  const un = useStore.subscribe((s, p) => {
    if (s.base === p.base) return;
    if (s.base && (s.base.city.id !== p.base?.city.id || s.base.demoId !== p.base?.demoId)) {
      stop();
      const now = cityNow();
      useStore.setState({ now, hour: Math.floor(now) });
      travelTo(now);
    } else tick();
  });
  return () => { clearInterval(id); un(); stop(); };
}
