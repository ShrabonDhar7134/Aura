import { useEffect, useMemo, useState } from 'react';
import { clockHour, clockMinute, compass, dayName, duration, lightSpells, sunAt } from '../engine';
import { useStore } from '../store/store';
import { jumpTo } from '../store/time';
import css from './LightChaser.module.css';

type Orient = DeviceOrientationEvent & { webkitCompassHeading?: number };
type Ask = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Turns the compass with the phone, only after a tap. */
function useHeading(): { heading: number | null; ask: (() => void) | null; denied: boolean } {
  const [on, setOn] = useState(false), [heading, setHeading] = useState<number | null>(null), [denied, setDenied] = useState(false);
  const able = typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  useEffect(() => {
    if (!on) return;
    const f = (e: Event) => { const o = e as Orient; const h = o.webkitCompassHeading ?? (o.absolute && o.alpha !== null ? 360 - o.alpha : null); if (h !== null) setHeading(h); };
    const name = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    addEventListener(name, f);
    return () => removeEventListener(name, f);
  }, [on]);
  const ask = () => { const req = (DeviceOrientationEvent as Ask).requestPermission; if (!req) return setOn(true); void req.call(DeviceOrientationEvent).then((r) => (r === 'granted' ? setOn(true) : setDenied(true))).catch(() => setDenied(true)); };
  return { heading, ask: able && !on && !denied ? ask : null, denied };
}

export function LightChaser() {
  const { weather: w, now, hour } = useStore();
  const { heading, ask, denied } = useHeading();
  const spells = useMemo(() => lightSpells(w!), [w]);
  const next = (name: 'golden' | 'blue') => spells.find((s) => s.name === name && s.to > now);
  const sun = sunAt(w!, hour + 0.5);
  const day = spells.filter((s) => Math.floor(s.from / 24) === Math.floor(hour / 24));
  const up = -(heading ?? 0);
  const xy = (az: number, r: number): [number, number] => { const a = ((az - 90) * Math.PI) / 180; return [150 + Math.cos(a) * r, 150 + Math.sin(a) * r]; };
  const arc = (from: number, to: number, r: number) => { const [a, b] = [sunAt(w!, from).azimuth, sunAt(w!, to).azimuth]; const [x, y] = xy(a, r), [x2, y2] = xy(b, r); const d = ((b - a + 540) % 360) - 180; return `M${x} ${y}A${r} ${r} 0 0 ${d > 0 ? 1 : 0} ${x2} ${y2}`; };
  const [sx, sy] = xy(sun.azimuth, sun.altitude > 0 ? 108 * Math.cos((sun.altitude * Math.PI) / 180) : 108);
  return (
    <div className={css.chaser}>
      <div>
        <h2>Light Chaser</h2>
        <div className={css.counts}>
          {(['golden', 'blue'] as const).map((n) => {
            const s = next(n);
            return (
              <div key={n} data-k={n}>
                <p>{n === 'golden' ? 'Golden hour' : 'Blue hour'}</p>
                <p className={`num ${css.count}`}>{!s ? 'None' : s.from <= now ? `${duration(s.to - now)} left` : duration(s.from - now)}</p>
                <p className={css.small}>{!s ? 'Not in these three days' : `${s.from <= now ? 'Now, until' : 'Starts'} ${clockMinute(s.from <= now ? s.to : s.from)} ${dayName(s.from, now)}`}</p>
                {s && <button className="link" onClick={() => jumpTo(s.from + (s.to - s.from) / 2)}>See that light</button>}
              </div>
            );
          })}
        </div>
      </div>
      <div className={css.compass}>
        <svg viewBox="0 0 300 300" role="img" aria-label={`Sun compass. At ${clockHour(hour)} the sun is in the ${compass(sun.azimuth)}${sun.altitude > 0 ? '' : ', below the horizon'}.`}>
          <g style={{ transform: `rotate(${up}deg)`, transformOrigin: '150px 150px' }}>
            <circle cx="150" cy="150" r="108" fill="none" stroke="var(--line)" strokeWidth="2" />
            {Array.from({ length: 72 }, (_, i) => { const [a, b] = xy(i * 5, 116), [c, d] = xy(i * 5, i % 6 ? 121 : 127); return <path key={i} d={`M${a} ${b}L${c} ${d}`} stroke="var(--ink)" strokeWidth={i % 18 ? 1 : 2.5} />; })}
            {(['N', 'E', 'S', 'W'] as const).map((n, i) => { const [x, y] = xy(i * 90, 141); return <text key={n} x={x} y={y + 6} textAnchor="middle" style={{ transform: `rotate(${-up}deg)`, transformOrigin: `${x}px ${y}px` }}>{n}</text>; })}
            {day.map((s) => <path key={s.from} d={arc(s.from, s.to, s.name === 'golden' ? 108 : 100)} fill="none" stroke={s.name === 'golden' ? '#e6803a' : '#5d7f95'} strokeWidth="11" strokeLinecap="round" />)}
            <path d={`M150 150L${sx} ${sy}`} stroke="var(--ink)" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
            <circle cx={sx} cy={sy} r="13" fill={sun.altitude > 0 ? 'var(--sun)' : 'none'} stroke="var(--ink)" strokeWidth="3" />
          </g>
          {heading !== null && <path d="M150 2l8 14h-16z" fill="var(--accent)" />}
        </svg>
        <p className={css.small}>At {clockHour(hour)} the sun is in the {compass(sun.azimuth)}{sun.altitude > 0 ? `, ${Math.round(sun.altitude)}° up` : ', below the horizon'}.</p>
        {ask && <button className="link" onClick={ask}>Turn with my phone</button>}
        {denied && <p className={css.small}>Compass access is off. North stays at the top.</p>}
      </div>
    </div>
  );
}
