import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { CityWeather, Hour, Maybe } from '../../data/types';
import { SAMPLE_POLLEN } from '../../data/pollen';
import {
  AQI_BANDS, aqiBand, clockHour, clockMinute, compass, deg, HEAT, km, lightSpells, MODULE_NAMES, pack, scoreHour, rulesFor, span, speed, sunAt, tempOf, verdictOf,
  type ModuleId, type Size, type Units,
} from '../../engine';
import { useCalm } from '../../store/hooks';
import { useStore } from '../../store/store';
import css from './Modules.module.css';
import { PackArt } from './PackArt';

export interface Ctx { w: CityWeather; h: number; /** The exact moment while live; light changes within an hour. */ at?: number | undefined; u: Units; size: Size }
interface Part { value: ReactNode; note: string; art: ReactNode }

const dayOf = (w: CityWeather, h: number) => w.hours.slice(Math.floor(h / 24) * 24, Math.floor(h / 24) * 24 + 24);
const gone: Part = { value: 'No data', note: 'This is missing from the forecast, so AURA leaves it out of the advice.', art: null };
const pt = (n: number) => n.toFixed(1);

/** Smooth path through points (Catmull-Rom), without the stair-steps of simple easing. */
function curvePath(p: [number, number][]): string {
  return p.map(([x, y], i) => {
    if (!i) return `M${pt(x)} ${pt(y)}`;
    const a = p[i - 1]!, z = p[Math.max(0, i - 2)]!, n = p[Math.min(p.length - 1, i + 1)]!;
    return `C${pt(a[0] + (x - z[0]) / 6)} ${pt(a[1] + (y - z[1]) / 6)} ${pt(x - (n[0] - a[0]) / 6)} ${pt(y - (n[1] - a[1]) / 6)} ${pt(x)} ${pt(y)}`;
  }).join('');
}

function heat({ w, h, u, size }: Ctx, x: Hour): Part {
  if (x.feels === null) return gone;
  const d = dayOf(w, h).filter((y): y is Hour & { feels: number } => y.feels !== null);
  const lo = Math.min(...d.map((y) => y.feels)), hi = Math.max(...d.map((y) => y.feels));
  const top = d.find((y) => y.feels === hi)!;
  const H = size === 'l' ? 150 : 84, Y = (v: number) => H - 14 - ((v - lo) / Math.max(1, hi - lo)) * (H - 40);
  const pts = d.map((y): [number, number] => [((y.h % 24) / 23) * 400, Y(y.feels)]);
  const line = curvePath(pts), cx = ((h % 24) / 23) * 400;
  const note = x.feels >= HEAT.danger ? 'Dangerous for long effort' : x.feels >= HEAT.extreme ? 'Heavy going' : x.feels >= HEAT.caution ? 'Warm' : x.feels >= 12 ? 'Comfortable' : 'Cool';
  return {
    value: deg(x.feels, u), note: `Feels like, at ${clockHour(h)}. ${note}. Peaks at ${deg(hi, u)} by ${clockHour(top.h)}.`,
    art: (
      <svg viewBox={`0 0 400 ${H}`} className={css.wide} preserveAspectRatio="none" aria-hidden="true">
        <path d={`${line}V${H}H0Z`} fill="var(--accent)" opacity="0.16" />
        {/* Isotherms: the hotter it gets, the more lines you cross. */}
        {[0.25, 0.5, 0.75].map((k) => <path key={k} d={curvePath(pts.map(([a, b]) => [a, b + (H - b) * k]))} fill="none" stroke="var(--accent)" strokeOpacity={0.5 - k * 0.45} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        <path d={`M${cx} 0V${H}`} stroke="var(--ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
    ),
  };
}

/** Dots on rings: more particles, more dots. An artistic scale, stated in words beside it. */
function AirRing({ aqi, big }: { aqi: number; big: boolean }) {
  const dots = useMemo(() => {
    let r = 7; const n = () => (r = (r * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: 260 }, () => { const a = n() * Math.PI * 2, d = 40 + 38 * Math.sqrt(n()); return [100 + Math.cos(a) * d, 100 + Math.sin(a) * d, 1.2 + n() * 2.4] as const; });
  }, []);
  const share = Math.min(1, aqi / 300);
  return (
    <svg viewBox="0 0 200 200" className={big ? css.ringBig : css.ring} aria-hidden="true">
      <circle cx="100" cy="100" r="92" fill="none" stroke="var(--line)" strokeWidth="2" />
      {AQI_BANDS.slice(0, 5).map((b) => { const a = (Math.min(300, b.max) / 300) * Math.PI * 1.5 - Math.PI * 1.25; return <path key={b.max} d={`M${100 + Math.cos(a) * 86} ${100 + Math.sin(a) * 86}L${100 + Math.cos(a) * 98} ${100 + Math.sin(a) * 98}`} stroke="var(--ink)" strokeWidth="2" />; })}
      <circle cx="100" cy="100" r="92" fill="none" stroke="var(--accent)" strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray={`${share * 75} 100`} transform="rotate(-225 100 100)" className={css.sweep} />
      {dots.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="var(--ink)" className={css.dot} opacity={i / 260 < share ? 0.75 : 0} />)}
    </svg>
  );
}

function air({ size }: Ctx, x: Hour): Part {
  if (x.aqi === null) return gone;
  const b = aqiBand(x.aqi);
  const bar = (name: string, v: Maybe, max: number) => (
    <li><b>{name}</b><span>{v === null ? 'No data' : `${Math.round(v)} µg/m³`}</span><i style={{ '--v': v === null ? 0 : Math.min(1, v / max) } as React.CSSProperties} /></li>
  );
  return {
    value: Math.round(x.aqi), note: `US AQI, ${b.name.toLowerCase()}. A modelled estimate, not a local station.`, 
    art: <div className={css.air}><AirRing aqi={x.aqi} big={size === 'l'} />{size !== 's' && <ul className={css.bars}>{bar('PM2.5', x.pm25, 150)}{bar('PM10', x.pm10, 250)}{bar('Ozone', x.o3, 240)}{bar('NO₂', x.no2, 200)}</ul>}</div>,
  };
}

function uv({ w, h, size }: Ctx, x: Hour): Part {
  if (x.uv === null) return gone;
  const d = dayOf(w, h);
  const strong = d.filter((y) => (y.uv ?? 0) >= 3);
  const [a, b] = [strong[0], strong.at(-1)];
  const max = Math.max(...d.map((y) => y.uv ?? 0));
  // A fan of rays, one per daylight hour. Length is strength.
  const rays = d.filter((y) => y.h % 24 >= 5 && y.h % 24 <= 19);
  return {
    value: Math.round(x.uv), note: a && b ? `UV now. Cover up from ${span(a.h, b.h + 1)}. Peak ${Math.round(max)}.` : 'UV now. It stays below 3 all day.',
    art: (
      <svg viewBox="0 0 300 150" className={size === 'l' ? css.fanBig : css.fan} aria-hidden="true">
        {rays.map((y) => {
          const t = Math.PI * (1 - (y.h % 24 - 5) / 14), len = 34 + ((y.uv ?? 0) / Math.max(6, max)) * 104, on = y.h === h;
          return <path key={y.h} d={`M${150 + Math.cos(t) * 26} ${146 - Math.sin(t) * 26}L${150 + Math.cos(t) * len} ${146 - Math.sin(t) * len}`} stroke={on ? 'var(--ink)' : (y.uv ?? 0) >= 3 ? 'var(--accent)' : 'var(--line)'} strokeWidth={on ? 9 : 6} strokeLinecap="round" className={css.sweep} />;
        })}
        <path d="M132 146a18 18 0 0 1 36 0z" fill="var(--ink)" />
      </svg>
    ),
  };
}

/** A field of threads that lean and run with the wind. */
function WindField({ dir, kmh }: { dir: number; kmh: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calm = useCalm();
  const paused = useStore((s) => s.paused);
  const live = useRef({ dir, kmh });
  live.current = { dir, kmh };
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d');
    if (!g) return;
    let raf = 0, t = 0, last = 0, seen = true;
    const seeds = Array.from({ length: 46 }, (_, i) => [((i * 0.6180339) % 1), ((i * 0.7548776) % 1), 0.5 + ((i * 0.5698402) % 1)] as const);
    const draw = (now: number) => {
      const pr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight;
      if (c.width !== w * pr) { c.width = w * pr; c.height = h * pr; }
      const { dir: d, kmh: k } = live.current;
      t += Math.min(0.05, (now - last) / 1000) * (0.12 + k / 32); last = now;
      const s = getComputedStyle(c);
      g.setTransform(pr, 0, 0, pr, 0, 0); g.clearRect(0, 0, w, h); g.strokeStyle = s.color; g.lineCap = 'round';
      // North is up, so threads run towards where the wind is going.
      const a = ((d + 90) * Math.PI) / 180, [cx, cy] = [Math.cos(a), Math.sin(a)], R = Math.hypot(w, h);
      for (const [p, q, z] of seeds) {
        const u = ((p + t * z * 0.5) % 1) * R - R / 2, v = (q - 0.5) * R, len = 10 + k * 1.7 * z;
        g.globalAlpha = 0.25 + 0.6 * (z - 0.5); g.lineWidth = 1 + z * 1.3; g.beginPath();
        for (let i = 0; i <= 8; i++) { const e = u + (i / 8) * len, f = v + Math.sin(e * 0.03 + q * 9) * (3 + k * 0.12); const [x, y] = [w / 2 + cx * e - cy * f, h / 2 + cy * e + cx * f]; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
      }
      if (!calm && !paused && seen) raf = requestAnimationFrame(draw);
    };
    const io = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; cancelAnimationFrame(raf); if (seen) { last = performance.now(); raf = requestAnimationFrame(draw); } });
    io.observe(c);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [calm, paused, calm ? dir : 0, calm ? kmh : 0]);
  return <canvas ref={ref} className={css.field} aria-hidden="true" />;
}

function wind({ u }: Ctx, x: Hour): Part {
  if (x.wind === null) return gone;
  return { value: speed(x.wind, u), note: `From the ${compass(x.windDir ?? 0)}${x.gust === null ? '' : `, gusts to ${speed(x.gust, u)}`}.`, art: <WindField dir={x.windDir ?? 0} kmh={x.wind} /> };
}

function rain({ w, h }: Ctx, x: Hour): Part {
  if (x.rain === null && x.rainChance === null) return gone;
  const next = w.hours.slice(h, h + 24);
  const wet = next.filter((y) => (y.rain ?? 0) >= 0.2);
  return {
    value: `${Math.round(x.rainChance ?? 0)}%`, note: wet.length ? `Chance of rain at ${clockHour(h)}. ${Math.round(wet.reduce((s, y) => s + (y.rain ?? 0), 0) * 10) / 10} mm over the next day.` : `Chance of rain at ${clockHour(h)}. Dry for the next day.`,
    // Each hour is a string; rain gives it a drop.
    art: (
      <svg viewBox="0 0 240 90" className={css.wide} preserveAspectRatio="none" aria-hidden="true">
        {next.map((y, i) => { const v = Math.min(1, Math.sqrt((y.rain ?? 0) / 10)), L = 6 + v * 76; return <g key={i} stroke={i ? 'var(--accent)' : 'var(--ink)'} strokeWidth={i ? 3 : 5} strokeLinecap="round"><path d={`M${i * 10 + 5} 2v${pt(L)}`} opacity={v > 0 ? 1 : 0.35} className={css.sweep} vectorEffect="non-scaling-stroke" /></g>; })}
      </svg>
    ),
  };
}

function humidity(_: Ctx, x: Hour): Part {
  if (x.humidity === null) return gone;
  return { value: `${Math.round(x.humidity)}%`, note: x.humidity > 75 ? 'Damp air. Sweat dries slowly.' : x.humidity < 35 ? 'Dry air.' : 'Easy humidity.', art: (
    <svg viewBox="0 0 200 80" className={css.wide} preserveAspectRatio="none" aria-hidden="true">
      {[0, 1, 2].map((i) => { const y = 78 - (x.humidity! / 100) * 66 + i * 9; return <path key={i} d={`M0 ${y}q12 -7 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V80H0Z`} transform={`translate(${-i * 9} 0) scale(1.12 1)`} fill="var(--accent)" opacity={0.28 + i * 0.16} className={css.sweep} />; })}
    </svg>
  ) };
}

function pollen(): Part {
  return {
    value: <>{SAMPLE_POLLEN[0].word}<em className="tag">Sample</em></>, note: 'Example only. Pollen forecasts do not cover India yet, and this never affects your advice.',
    art: <ul className={css.pollen}>{SAMPLE_POLLEN.map((p) => <li key={p.name}><span aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} data-on={i < p.level || undefined} />)}</span>{p.name}, {p.word.toLowerCase()}</li>)}</ul>,
  };
}

function light({ w, h, at }: Ctx, x: Hour): Part {
  const t = at ?? h, all = lightSpells(w), next = all.find((s) => s.to > t);
  if (!next) return { value: 'None', note: 'The sun does not rise or set here in these days.', art: null };
  const day = Math.floor(next.from / 24), today = all.filter((s) => Math.floor(s.from / 24) === day);
  const sky = sunAt(w, at ?? h + 0.5).altitude;
  return {
    value: clockMinute(next.from), note: `${next.name === 'golden' ? 'Golden' : 'Blue'} hour${next.from <= t ? ' now' : ''}, until ${clockMinute(next.to)}. Cloud ${x.cloud === null ? 'unknown' : `${Math.round(x.cloud)}%`}. Sun ${sky > 0 ? `${Math.round(sky)}° up` : 'below the horizon'}.`,
    art: (
      <div className={css.lights}>
        {today.map((s) => <div key={s.from} data-k={s.name}><i style={{ flexGrow: 1 }} /><b>{clockMinute(s.from)}</b><span>{s.name === 'golden' ? 'Golden' : 'Blue'}, {Math.round((s.to - s.from) * 60)} min</span></div>)}
      </div>
    ),
  };
}

/** Five ridgelines. The ones you could not see today are the ones that fade. */
function sight(_: Ctx, x: Hour): Part {
  if (x.visibility === null) return gone;
  const reach = [500, 1500, 4000, 8000, 14000];
  const v = x.visibility;
  return {
    value: km(v), note: v < 1000 ? 'Fog or thick haze. Leave extra time.' : v < 4000 ? 'Murky. Distant things fade.' : 'Clear enough to see far.',
    art: (
      <svg viewBox="0 0 400 110" className={css.wide} preserveAspectRatio="none" aria-hidden="true">
        {reach.map((r, i) => { const b = 100 - i * 19; return { r, i, d: `M0 110V${b}${Array.from({ length: 9 }, (_, k) => `Q${k * 50 + 12} ${b - 22 + ((k * 37 + i * 53) % 29)} ${(k + 1) * 50} ${b - ((k * 23 + i * 31) % 17)}`).join('')}V110Z` }; }).reverse().map(({ r, i, d }) => (
          <path key={r} d={d} fill="var(--ink)" opacity={Math.max(0.05, Math.min(1, v / r) ** 1.4 * (0.72 - i * 0.13))} className={css.sweep} />
        ))}
      </svg>
    ),
  };
}

function Trip({ w, h, u }: Ctx) {
  const { trip, now, sens } = useStore();
  const base = Math.floor(h / 24) * 24;
  const late = Math.floor(now / 24) * 24 === base && now > base + trip[1] + 0.5 ? 24 : 0;
  return (
    <div className={css.trip}>
      {trip.map((t, i) => {
        const at = Math.min(w.hours.length - 1, base + late + t), x = w.hours[at]!, s = scoreHour(w, x, rulesFor('commuter', sens));
        const wet = (x.rain ?? 0) >= 0.2;
        return (
          <div key={i}>
            <span>{i ? 'Home' : 'Out'}{late ? ', tomorrow' : ''}</span><b className="num">{clockHour(at)}</b>
            <p>{s.verdict === null ? 'No data' : { good: 'Easy', fair: 'Fine', hard: 'Hard going', avoid: 'Rough' }[verdictOf(s.score!)]}</p>
            <p>{x.feels === null ? '' : `Feels ${tempOf(x.feels, u)}°`}{wet ? `, ${x.rain} mm rain` : ', dry'}{x.visibility !== null && x.visibility < 4000 ? `, see ${km(x.visibility)}` : ''}</p>
          </div>
        );
      })}
    </div>
  );
}

function packing({ w, h, u }: Ctx): Part {
  const items = pack(w, h, u), take = items.filter((i) => i.need);
  return {
    value: take.length ? take.map((i) => i.name).join(', ') : 'Nothing special', note: take.length ? 'For the 12 hours from the time shown.' : 'The next 12 hours ask for no extras.',
    art: <ul className={css.pack} tabIndex={0} aria-label="Things to carry">{items.map((i) => <li key={i.id} data-need={i.need || undefined}><PackArt id={i.id} /><b>{i.name}</b><span>{i.why}</span></li>)}</ul>,
  };
}

const PARTS: Record<Exclude<ModuleId, 'trip'>, (c: Ctx, x: Hour) => Part> = { heat, air, uv, wind, rain, humidity, pollen, light, sight, pack: packing };
const WORDY: ModuleId[] = ['pack', 'pollen', 'light'];

export function Module({ id, ...c }: Ctx & { id: ModuleId }) {
  const x = c.w.hours[c.h];
  if (!x) return null;
  if (id === 'trip') return <div className={css.module} data-size={c.size}><h2>{MODULE_NAMES.trip}</h2><Trip {...c} /></div>;
  const p = PARTS[id](c, x);
  return (
    <div className={css.module} data-size={c.size} data-id={id}>
      <div className={css.words}>
        <h2>{MODULE_NAMES[id]}</h2>
        <p className={`num ${css.value}`} data-words={WORDY.includes(id) || typeof p.value === 'string' && p.value.length > 8 || undefined}>{p.value}</p>
        <p className={css.note}>{p.note}</p>
      </div>
      {p.art && <div className={css.art}>{p.art}</div>}
    </div>
  );
}
