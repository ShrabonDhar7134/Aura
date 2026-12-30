import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clockHour, clockMinute, dayLight, PROFILES, sunAt, verdictOf } from '../engine';
import { useAdvice } from '../store/hooks';
import { useStore } from '../store/store';
import { clock, onClock, setTime } from '../store/time';
import { stage, wake } from '../world/stage';
import { blip } from '../features/blip';
import { toybox } from '../world/toybox';
import css from './SunArc.module.css';
import { describeHour, timeKeys } from './timeControl';

/** Share of the box height where the ground is, and room kept at the sides. */
const GROUND = 0.8, PAD = 0.075;

/** The sun on its true altitude curve. Below the ground line it is night, and the handle becomes a hollow ring. */
export function SunArc() {
  const box = useRef<HTMLDivElement>(null), handle = useRef<HTMLDivElement>(null), bubble = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { weather, city, profile, units, hour, live } = useStore();
  const advice = useAdvice();
  const day = Math.floor(hour / 24);
  const place = useMemo(() => weather ?? { city, utcOffsetSec: 0, dayStart: new Date().setHours(0, 0, 0, 0) }, [weather, city]);

  const curve = useMemo(() => {
    const alt = Array.from({ length: 49 }, (_, i) => sunAt(place, day * 24 + i / 2).altitude);
    // Leaves room for the time label when the sun is overhead.
    const top = Math.min(0.45, 92 / Math.max(1, size.h));
    const y = (a: number) => (a >= 0 ? GROUND - (GROUND - top) * Math.sin((a * Math.PI) / 180) : GROUND + 0.16 * Math.sin((-a * Math.PI) / 180));
    const at = (h: number) => { const x = Math.min(47.999, Math.max(0, h * 2)), i = Math.floor(x); return y(alt[i]! + (alt[i + 1]! - alt[i]!) * (x - i)); };
    return { at, x: (h: number) => PAD + (1 - 2 * PAD) * (h / 24) };
  }, [place, day, size.h]);

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = box.current!, dot = handle.current!;
    let rect = el.getBoundingClientRect();
    const place2 = () => {
      const h = clock.h % 24;
      const x = curve.x(h), y = curve.at(h);
      dot.style.transform = `translate(${x * el.clientWidth}px, ${y * el.clientHeight}px)`;
      if (bubble.current) bubble.current.style.transform = `translateX(${x < 0.16 ? 30 : x > 0.84 ? -30 : 0}%)`;
      stage.sun = { x: (rect.left + x * rect.width) / innerWidth, y: (rect.top + y * rect.height) / innerHeight };
    };
    const move = () => { rect = el.getBoundingClientRect(); place2(); wake(300); };
    place2();
    const off = onClock(place2);
    addEventListener('scroll', move, { passive: true });
    addEventListener('resize', move);
    return () => { off(); removeEventListener('scroll', move); removeEventListener('resize', move); stage.sun = null; };
  }, [curve, size]);

  const drag = useRef(false), from = useRef(0);
  const toHour = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return day * 24 + Math.min(23.98, Math.max(0, (((clientX - r.left) / r.width - PAD) / (1 - 2 * PAD)) * 24));
  };
  const L = dayLight(place, day);
  const path = useMemo(() => Array.from({ length: 97 }, (_, i) => `${i ? 'L' : 'M'}${(curve.x(i / 4) * size.w).toFixed(1)} ${(curve.at(i / 4) * size.h).toFixed(1)}`).join(''), [curve, size]);
  const marks = [L.sunrise, L.sunset].filter((x): x is number => x !== null);

  // Suitability along the arc: the thicker the line, the better the hour.
  const good = advice?.scored.slice(day * 24, day * 24 + 24) ?? [];
  const label = weather ? describeHour(weather, hour, units, PROFILES[profile].noun, advice?.scored[hour]?.score ?? null) : clockHour(hour);

  return (
    <div ref={box} className={css.box}>
      <svg className={css.svg} width={size.w} height={size.h} aria-hidden="true">
        <path d={path} className={css.path} />
        {size.w > 0 && good.map((s, i) => s.score !== null && i >= PROFILES[profile].range[0] && i < PROFILES[profile].range[1] && verdictOf(s.score) === 'good' && (
          <path key={i} className={css.good} d={[0, 0.25, 0.5, 0.75, 1].map((d, k) => `${k ? 'L' : 'M'}${curve.x(i + d) * size.w} ${curve.at(i + d) * size.h}`).join('')} />
        ))}
        {marks.map((h) => <line key={h} className={css.mark} x1={curve.x(h % 24) * size.w} x2={curve.x(h % 24) * size.w} y1={GROUND * size.h - 7} y2={GROUND * size.h + 7} />)}
      </svg>
      <div ref={handle} className={css.handle}>
        <div
          className={css.grip} role="slider" tabIndex={0} aria-label="Time of day. Drag the sun." aria-valuemin={0} aria-valuemax={23} aria-valuenow={hour % 24} aria-valuetext={label}
          onKeyDown={timeKeys}
          onPointerDown={(e) => { drag.current = true; from.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.dataset.held = ''; wake(); }}
          onPointerMove={(e) => { if (!drag.current || (Math.abs(e.clientX - from.current) < 4 && live)) return; const h = toHour(e.clientX); if (Math.floor(h) !== hour) navigator.vibrate?.(4); setTime(h); }}
          onPointerUp={(e) => { if (Math.abs(e.clientX - from.current) < 4 && sunAt(place, clock.h).altitude > 0) { toybox.show?.('sun'); wake(1500); blip('sun'); useStore.getState().touch('sun', e.clientX, e.clientY); } drag.current = false; delete e.currentTarget.dataset.held; }}
          onPointerCancel={(e) => { drag.current = false; delete e.currentTarget.dataset.held; }}
        >
          <span ref={bubble} className={css.bubble}><Bubble /></span>
        </div>
      </div>
    </div>
  );
}

function Bubble() {
  const { hour, live, now, weather } = useStore();
  const L = weather ? dayLight(weather, Math.floor(hour / 24)) : null;
  const near = L && !live && ([['sunrise', L.sunrise], ['sunset', L.sunset]] as const).find(([, h]) => h !== null && Math.floor(h) === hour);
  return <>{live ? clockMinute(now) : clockHour(hour)}{near && <small>{near[0]} {clockMinute(near[1]!)}</small>}</>;
}
