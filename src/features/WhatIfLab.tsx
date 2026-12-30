import { useEffect, useRef } from 'react';
import { Layer } from '../components/Ground';
import { Headline } from '../components/Headline';
import { isSim, NO_SIM } from '../data/sim';
import type { Sim } from '../data/types';
import { advise, clockHour } from '../engine';
import { useAdvice } from '../store/hooks';
import { useStore } from '../store/store';
import { setTime } from '../store/time';
import { stage, wake } from '../world/stage';
import css from './WhatIfLab.module.css';

const DIALS: { k: keyof Sim; name: string; min: number; max: number; step: number; show: (v: number, f: boolean) => string }[] = [
  { k: 'heat', name: 'Heat', min: -15, max: 15, step: 1, show: (v, f) => `${v > 0 ? '+' : ''}${f ? Math.round(v * 1.8) : v}°` },
  { k: 'wind', name: 'Wind', min: 0, max: 60, step: 5, show: (v) => `+${v} km/h` },
  { k: 'rain', name: 'Rain', min: 0, max: 15, step: 0.5, show: (v) => `+${v} mm` },
  { k: 'uv', name: 'UV', min: -8, max: 8, step: 1, show: (v) => `${v > 0 ? '+' : ''}${v}` },
  { k: 'pm25', name: 'PM2.5', min: 0, max: 250, step: 10, show: (v) => `+${v} µg/m³` },
];
const MOODS: [string, Sim][] = [
  ['May heat', { ...NO_SIM, heat: 14, uv: 4 }],
  ['Cloudburst', { ...NO_SIM, rain: 12, wind: 25 }],
  ['Smoke', { ...NO_SIM, pm25: 200 }],
  ['Sun shower', { ...NO_SIM, rain: 1.5 }],
  ['Gale', { ...NO_SIM, wind: 55 }],
];

/** A window cut through the ground: the real sky shows behind while the sliders reshape it. */
export function WhatIfLab() {
  const { sim, setSim, base, profile, sens, trip, live, now, hour, units, playing } = useStore();
  const after = useAdvice();
  const on = isSim(sim);
  // Leaving the lab puts the real forecast back.
  useEffect(() => () => { if (isSim(useStore.getState().sim)) useStore.getState().setSim(NO_SIM); }, []);
  // The city rides along with this opening, so the view always sits inside it.
  const gap = useRef<HTMLElement>(null);
  useEffect(() => {
    const read = () => {
      const r = gap.current?.getBoundingClientRect();
      const seen = !!r && r.bottom > 0 && r.top < innerHeight;
      stage.lift = seen ? Math.max(-0.2, 0.76 - r.bottom / innerHeight) : null;
      if (seen) wake(300);
    };
    read();
    addEventListener('scroll', read, { passive: true });
    addEventListener('resize', read);
    return () => { removeEventListener('scroll', read); removeEventListener('resize', read); stage.lift = null; };
  }, [!base, !after]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!base || !after) return null;
  const before = on ? advise({ weather: base, profile, sens, trip, now, ...(!live && { at: hour }) }) : null;
  return (
    <>
      <section ref={gap} id="lab" tabIndex={-1} className={css.gap} aria-label="What If Lab">
        <p className={on ? 'tag' : css.tag}>{on ? 'Simulation, not the forecast' : 'What If Lab'}</p>
        <Headline as="h2" size="mid" lines={3} text={on ? after.text : 'What if the weather changed?'} />
      </section>
      <Layer n={1} label="Change the weather">
        <p className={css.was}>{before ? <><b>Forecast says</b> {before.text}</> : 'Move a slider. The sky, the city and your advice all follow.'}</p>
        <div className={css.moods}>
          {MOODS.map(([n, s]) => <button key={n} className={css.mood} aria-pressed={JSON.stringify(s) === JSON.stringify(sim)} onClick={() => setSim(s)}>{n}</button>)}
          <button className={css.mood} disabled={!on} onClick={() => setSim(NO_SIM)}>Reset</button>
        </div>
        <div className={css.dials}>
          {DIALS.map((d) => {
            const v = sim[d.k], pos = (x: number) => ((x - d.min) / (d.max - d.min)) * 100;
            const [a, b] = [pos(0), pos(v)].sort((x, y) => x - y) as [number, number];
            return (
              <label key={d.k} className={css.dial}>
                <span>{d.name}</span><output>{v === 0 ? 'As forecast' : d.show(v, d.k === 'heat' && units.temp === 'f')}</output>
                <input type="range" min={d.min} max={d.max} step={d.step} value={v} aria-valuetext={v === 0 ? 'as forecast' : d.show(v, units.temp === 'f')} onChange={(e) => setSim({ ...sim, [d.k]: Number(e.target.value) })} style={{ '--a': `${a}%`, '--b': `${b}%` } as React.CSSProperties} />
              </label>
            );
          })}
          <label className={css.dial}>
            <span>Hour</span><output>{clockHour(hour)}</output>
            <input type="range" min={0} max={23} step={1} value={hour % 24} aria-valuetext={clockHour(hour)} disabled={playing} onChange={(e) => setTime(Math.floor(hour / 24) * 24 + Number(e.target.value) + 0.5)} style={{ '--a': '0%', '--b': `${((hour % 24) / 23) * 100}%` } as React.CSSProperties} />
          </label>
        </div>
      </Layer>
    </>
  );
}
