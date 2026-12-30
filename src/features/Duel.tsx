import { useEffect, useMemo, useRef, useState } from 'react';
import { CityPicker } from '../components/CityPicker';
import { Headline } from '../components/Headline';
import { Sheet } from '../components/Sheet';
import { DEMOS, demoWeather, SAMPLES } from '../data/demos';
import { readCache, writeCache } from '../data/cache';
import { KNOWN_CITIES, TAPED } from '../data/cities';
import { fetchCity } from '../data/forecast';
import type { City, CityWeather } from '../data/types';
import { clockHour, deg, PROFILES, rank, rulesFor, scoreAll, speed, windows } from '../engine';
import { useCalm } from '../store/hooks';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import { clock, setTime } from '../store/time';
import { duel, refreshEnv } from '../world/env';
import { stage, wake } from '../world/stage';
import { NoWeather } from '../screens/NoWeather';
import css from './Duel.module.css';

const sampleOf = (c: City) => SAMPLES.find((s) => s.city!.id === c.id);

/** Two forecasts, one sky. Hours are compared by local clock: 7 AM there against 7 AM here. */
export default function Duel() {
  const { weather, profile, sens, units, hour, saved } = useStore();
  const calm = useCalm();
  const demo = weather?.source === 'demo';
  const [other, setOther] = useState<CityWeather | null>(null);
  const [want, setWant] = useState<City>(() => { const here = useStore.getState().weather?.city.id; return KNOWN_CITIES.find((c) => c.id === (here === 'delhi' ? 'london' : 'delhi'))!; });
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pick, setPick] = useState(false);
  const [split, setSplit] = useState(50);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (demo) { setOther(demoWeather((sampleOf(want) ?? DEMOS[2]!).id)); setState('ready'); return; }
    const ctl = new AbortController(), hit = readCache(want.id);
    if (hit) { setOther(hit.weather); setState('ready'); if (hit.fresh) return; } else setState('loading');
    fetchCity(want, ctl.signal).then((w) => { writeCache(w); setOther(w); setState('ready'); }).catch(() => { if (!ctl.signal.aborted && !hit) setState('error'); });
    return () => ctl.abort();
  }, [want, demo]);

  useEffect(() => {
    duel.weather = state === 'ready' ? other : null;
    duel.h = () => Math.min((other?.hours.length ?? 24) - 0.01, clock.h);
    refreshEnv(); wake(2500);
    return () => { duel.weather = null; refreshEnv(); };
  }, [other, state]);
  useEffect(() => { stage.split = split / 100; wake(600); }, [split]);
  useEffect(() => () => { stage.split = null; }, []);
  // The divider opens once by itself, to show that it moves.
  useEffect(() => {
    if (calm || state !== 'ready') return;
    const t0 = performance.now(); let raf = 0;
    const f = (t: number) => { const k = Math.min(1, (t - t0) / 1100); setSplit(50 + 30 * Math.sin(k * Math.PI) * (1 - k)); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [state, calm]);

  const day = Math.floor(hour / 24), base = useStore((s) => s.now);
  const sides = useMemo(() => [weather, state === 'ready' ? other : null].map((w) => {
    if (!w) return null;
    const p = PROFILES[profile];
    // Each city looks ahead from its own present hour.
    const from = Math.floor(w === weather ? base : (w.frozenNow ?? Math.max(0, (Date.now() - w.dayStart) / 3_600_000)));
    const scored = scoreAll(w, rulesFor(profile, sens));
    const best = rank(windows(scored, p.duration, from, from + 24, p.range))[0] ?? null;
    return { w, best, x: w.hours[Math.min(hour, w.hours.length - 1)]!, now: scored[Math.min(hour, scored.length - 1)]!.score };
  }), [weather, other, state, profile, sens, base, hour]);
  if (!weather) return <NoWeather title="City Duel" />;
  const [a, b] = sides;
  const p = PROFILES[profile];
  const gap = (a?.best?.score ?? 0) - (b?.best?.score ?? 0);
  const win = gap >= 0 ? a : b;
  const text = state === 'loading' ? `Fetching ${want.name}.` : state === 'error' ? `${want.name} did not answer.` : Math.abs(gap) < 4 ? `Too close to call for ${p.noun}.` : `${win?.w.city.name} wins for ${p.noun}.`;
  const move = (x: number) => setSplit(Math.min(94, Math.max(6, (x / innerWidth) * 100)));
  const row = (name: string, f: (s: NonNullable<typeof a>) => string) => <tr><td>{a ? f(a) : ''}</td><th scope="row">{name}</th><td>{b ? f(b) : ''}</td></tr>;
  const nil = (v: number | null, f: (n: number) => string) => (v === null ? 'No data' : f(v));
  return (
    <div className={css.duel}>
      <div className={css.names}>
        <span data-solid>{weather.city.name}</span>
        <button data-solid onClick={() => setPick(true)} aria-label={`Rival city: ${want.name}. Change`}>{want.name}</button>
      </div>
      <div
        ref={bar} className={css.bar} style={{ left: `${split}%` }} data-solid
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.clientX); }}
      >
        <div role="slider" tabIndex={0} aria-label="Sky divider" aria-valuemin={6} aria-valuemax={94} aria-valuenow={Math.round(split)} aria-valuetext={`${Math.round(split)}% ${weather.city.name}`} onKeyDown={(e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { e.preventDefault(); setSplit((s) => Math.min(94, Math.max(6, s + d))); } }} />
      </div>
      <div className={css.panel} data-solid>
        <Headline text={text} focusId="title" size="mid" lines={2} />
        {state === 'error' && <button className="btn" onClick={() => setPick(true)}>Choose another city</button>}
        {a && b && (
          <table>
            <caption className="sr">{a.w.city.name} against {b.w.city.name} at {clockHour(hour)} local time</caption>
            <thead className="sr"><tr><th scope="col">{a.w.city.name}</th><td /><th scope="col">{b.w.city.name}</th></tr></thead>
            <tbody>
              {row('Best ahead', (s) => (s.best ? clockHour(s.best.start) : 'None'))}
              {row('Its score', (s) => (s.best ? `${s.best.score}` : 'None'))}
              {row('Feels like', (s) => nil(s.x.feels, (v) => deg(v, units)))}
              {row('US AQI', (s) => nil(s.x.aqi, (v) => `${Math.round(v)}`))}
              {row('Rain', (s) => nil(s.x.rain, (v) => `${v} mm`))}
              {row('Wind', (s) => nil(s.x.wind, (v) => speed(v, units)))}
            </tbody>
          </table>
        )}
        <label className={css.time}><span>Local time, both cities</span><output>{clockHour(hour)}</output><input type="range" min={0} max={23} value={hour % 24} aria-valuetext={clockHour(hour)} onChange={(e) => setTime(day * 24 + Number(e.target.value) + 0.5)} /></label>
        <p className={css.note}>{b?.w.source === 'demo' ? 'Demo scenario: both skies are invented for this demonstration.' : `Judged for ${p.noun}, on the best ${p.duration} minutes of the next 24 hours.`}</p>
      </div>
      <Sheet open={pick} onClose={() => setPick(false)} label="Choose a rival city">
        <h2>Who are we up against?</h2>
        <div className={css.pick}><CityPicker here={false} label="Rival city" list={demo ? SAMPLES.map((s) => s.city!).filter((c) => c.id !== weather.city.id) : [...(SHOWCASE_BUILD ? TAPED : [...saved, ...KNOWN_CITIES])].filter((c, i, all) => c.id !== weather.city.id && all.findIndex((x) => x.id === c.id) === i).slice(0, 8)} onPick={(c) => { setWant(c); setPick(false); }} /></div>
      </Sheet>
    </div>
  );
}
