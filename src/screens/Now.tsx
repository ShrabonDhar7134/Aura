import { AnimatePresence, m } from 'motion/react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { agreement } from '../data/forecast';
import { Headline } from '../components/Headline';
import { Icon } from '../components/Icon';
import { Module } from '../components/modules/Modules';
import { SunArc } from '../components/SunArc';
import { DEMOS } from '../data/demos';
import { dayLight, PROFILES, reasonFor, type FactorId } from '../engine';
import { Ask } from '../features/Ask';
import { FieldScene } from '../features/FieldScene';
import { useAdvice, useCalm } from '../store/hooks';
import { layoutFor, useStore } from '../store/store';
import { goLive, jumpTo, pausePlay, play, playFromStart } from '../store/time';
import { stage, wake } from '../world/stage';
import css from './Now.module.css';

const WhereTo = lazy(() => import('../features/WhereTo').then((x) => ({ default: x.WhereTo })));

export default function Now({ onHero }: { onHero: (visible: boolean) => void }) {
  const store = useStore();
  const { weather, status, profile, units, hour, welcomed, live, now } = store;

  const advice = useAdvice();
  const calm = useCalm();
  const sky = useRef<HTMLElement>(null);
  const slots = layoutFor(store, profile);

  useEffect(() => {
    const el = sky.current!;
    const read = () => {
      const h = el.offsetHeight;
      stage.scroll = Math.min(1, Math.max(0, scrollY / h));
      onHero(scrollY < h * 0.5);
      wake(400);
    };
    read();
    addEventListener('scroll', read, { passive: true });
    return () => { removeEventListener('scroll', read); stage.scroll = 0; };
  }, [onHero, status]);

  const text = advice?.text ?? (status === 'loading' ? 'Reading the sky.' : 'No forecast yet. The sky is still real.');
  return (
    <>
      <section ref={sky} className={css.hero} aria-label="Today for you">
        <div className={css.say}>
          <Headline text={text} focusId="title" />
          {advice && <Because ids={advice.because} />}
          {!welcomed && advice && live && <p className={css.intro}>Answering for {profile === 'asthma' ? 'someone with asthma' : `a ${PROFILES[profile].name.toLowerCase()}`} in {weather!.city.name}. <button className="link" onClick={() => store.set({ panel: 'welcome' })}>Change</button></p>}
          {!weather && status === 'error' && <Trouble />}
        </div>
        <div className={css.arc}><SunArc /></div>
      </section>
      <div className={css.earth} data-solid>
        <Controls />
        {weather && (
          <>
            <FieldScene />
            <Suspense fallback={<div style={{ minHeight: 320 }} />}><WhereTo /></Suspense>
            <ol className={css.strata} aria-label="Your weather, most important first">
              <AnimatePresence mode="popLayout" initial={false}>
                {slots.map((s, i) => (
                  <m.li
                    key={s.id} id={`m-${s.id}`} layout={!calm} className={css.stratum} data-size={s.size} data-tone={s.id} style={{ zIndex: 20 - i }}
                    initial={calm ? false : { opacity: 0, x: -60 }} animate={{ opacity: 1, x: 0 }} exit={calm ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: 90, transition: { duration: 0.28 } }}
                    transition={{ duration: 0.62, delay: calm ? 0 : i * 0.045, ease: [0.2, 0.8, 0.2, 1] }}
                  >
                    <Module id={s.id} w={weather} h={hour} at={live ? now : undefined} u={units} size={s.size} />
                  </m.li>
                ))}
              </AnimatePresence>
            </ol>
            <Ask />
          </>
        )}
        <Credits />
      </div>
    </>
  );
}

/** Each layer has its own hand-cut top edge. */
export function Edge({ seed = 5 }: { seed?: number }) {
  const d = useMemo(() => {
    let r = seed * 7919; const n = () => (r = (r * 16807) % 2147483647) / 2147483647;
    let s = 'M0 24V12', y = 12;
    for (let x = 0; x < 1200; x += 100) { const to = 3 + n() * 15; s += `C${x + 40} ${y} ${x + 60} ${to} ${x + 100} ${to}`; y = to; }
    return `${s}V24Z`;
  }, [seed]);
  return <svg className={css.edge} viewBox="0 0 1200 24" preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>;
}

function Because({ ids }: { ids: FactorId[] }) {
  const { weather, hour, units, live, now } = useStore();
  const [open, setOpen] = useState<FactorId | null>(null);
  const at = live ? now : hour;
  const list = ids.map((id) => reasonFor(id, weather!, at, units));
  const shown = list.find((r) => r.id === open);
  return (
    <div className={css.because}>
      <ul aria-label="Because">
        {list.map((r) => <li key={r.id}><button className={css.chip} aria-expanded={open === r.id} aria-controls="why" onClick={() => setOpen(open === r.id ? null : r.id)}>{r.label}</button></li>)}
      </ul>
      <div id="why" className={css.why} data-open={shown ? '' : undefined} data-solid aria-live="polite">{shown && <><p>{shown.explain}</p><button onClick={() => setOpen(null)} aria-label="Close explanation"><Icon name="close" size={18} /></button></>}</div>
    </div>
  );
}

function Controls() {
  const { live, playing, weather, city, hour } = useStore();
  const day = Math.floor(hour / 24);
  const L = dayLight(weather ?? { city, utcOffsetSec: 0, dayStart: new Date().setHours(0, 0, 0, 0) }, day);
  const stops = ([['Sunrise', L.sunrise], ['Golden hour', L.goldenPmStart], ['Sunset', L.sunset]] as const).filter((s): s is readonly [typeof s[0], number] => s[1] !== null);
  return (
    <div className={css.controls}>
      <Edge seed={3} />
      <button className={css.play} onClick={() => (playing ? pausePlay() : live ? playFromStart() : play())}><Icon name={playing ? 'pause' : 'play'} size={20} />{playing ? 'Pause' : 'Play my day'}</button>
      <Link className={css.city} to="/explore"><Icon name="city" size={20} />Explore</Link>
      <div className={css.stops} role="group" aria-label="Jump to">
        {!live && !playing && <button onClick={goLive}>Now</button>}
        {stops.map(([n, h]) => <button key={n} onClick={() => jumpTo(h + 0.02)}>{n}</button>)}
        {weather && weather.hours.length > 24 && <button onClick={() => jumpTo(day === 0 ? 24 + (hour % 24) : hour % 24)}>{day === 0 ? 'Tomorrow' : 'Today'}</button>}
      </div>
    </div>
  );
}

export function Trouble() {
  const { error, loadCity, loadDemo, city } = useStore();
  return (
    <div className={css.trouble} data-solid role="status">
      <p>{error === 'offline' ? `AURA could not reach the forecast for ${city.name}, and there is no saved copy. The sun position is still exact.` : `The forecast service did not answer for ${city.name}. This is usually brief.`}</p>
      <div>
        <button className="btn" onClick={() => void loadCity(city)}>Try again</button>
        {DEMOS.slice(0, 1).map((d) => <button key={d.id} className="btn quiet" onClick={() => loadDemo(d.id)}>Explore a demo day</button>)}
      </div>
    </div>
  );
}

/** Where the numbers on screen came from, in one line. */
function Origin() {
  const w = useStore((s) => s.base);
  if (!w || w.source === 'demo') return null;
  return <p><b>{w.provider === 'met-norway' ? 'This forecast is from MET Norway. It has no gusts or visibility for this area.' : 'This forecast is from Open-Meteo.'}</b>{w.check && ` ${agreement(w.check)}`}</p>;
}

export function Credits() {
  return (
    <footer className={css.credits}>
      <Origin />
      <p>Forecasts by <a href="https://open-meteo.com/">Open-Meteo</a> and <a href="https://api.met.no/">MET Norway</a>. Air quality estimates from <a href="https://atmosphere.copernicus.eu/">CAMS</a>. Places and maps from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. Earth from <a href="https://earthdata.nasa.gov/gibs">NASA</a>. AURA uses the US AQI, not India's national AQI.</p>
      <p>AURA is an independent student concept. It gives general information, not medical or safety advice. For official forecasts and warnings, visit <a href="https://mausam.imd.gov.in">mausam.imd.gov.in</a>.</p>
    </footer>
  );
}
