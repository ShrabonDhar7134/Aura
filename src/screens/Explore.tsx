import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Segmented } from '../components/Segmented';
import { Sheet } from '../components/Sheet';
import { FIND_IDS, FINDS, type FindGroup, type FindId } from '../data/finds';
import { clockHour, dayLight, sunAt } from '../engine';
import { blip } from '../features/blip';
import { canFilm, drawFrame, FILM, film, save } from '../features/film';
import { useAdvice, useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { jumpTo, pausePlay, play } from '../store/time';
import { shootingStar, wake } from '../world/stage';
import { orbitBy, resetOrbit, setToys, toybox, toys, type Toys } from '../world/toybox';
import css from './Explore.module.css';

const WEATHER: { id: string; name: string; icon: IconName; set: Toys }[] = [
  { id: 'rain', name: 'Rain', icon: 'rain', set: { rain: 9, cloud: 0.95, wind: 18 } },
  { id: 'wind', name: 'Wind', icon: 'breathe', set: { wind: 44 } },
  { id: 'fog', name: 'Fog', icon: 'fog', set: { visibility: 700, cloud: 0.8 } },
  { id: 'clear', name: 'Clear', icon: 'now', set: { rain: 0, cloud: 0.05, wind: 7, visibility: 20_000 } },
];
const GROUPS: FindGroup[] = ['Any time', 'By day', 'In the weather', 'After dark'];

export default function Explore() {
  const s = useStore();
  const { weather, hour, finds, set, touch, bustle, paint } = s;
  const calm = useCalm(), advice = useAdvice();
  const [toy, setToy] = useState<string | null>(null), [guide, setGuide] = useState(false), [left, setLeft] = useState<number | null>(null), [note, setNote] = useState('');
  const ctl = useRef<AbortController | null>(null), pad = useRef<HTMLDivElement>(null), timers = useRef<number[]>([]);
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)); };
  // Up close, the title would only be in the way.
  const [close, setClose] = useState(false), seen = () => setClose(toybox.orbit.far < 40);
  const night = !!weather && sunAt(weather, hour + 0.5).altitude < -4;
  const live = useRef({ advice, hour, weather }); live.current = { advice, hour, weather };

  useEffect(() => { resetOrbit(); const t = timers.current; return () => { setToys({}); ctl.current?.abort(); t.forEach(clearTimeout); }; }, []);
  const weatherToy = useCallback((id: string | null) => { setToy(id); setToys(WEATHER.find((w) => w.id === id)?.set ?? {}); }, []);

  // Drag to turn, pinch or scroll to come closer. Every one of these also has a button.
  useEffect(() => {
    const el = pad.current!, on = new Map<number, { x: number; y: number }>();
    let gap = 0;
    const down = (e: PointerEvent) => { on.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0; };
    const move = (e: PointerEvent) => {
      const was = on.get(e.pointerId); if (!was) return;
      if (on.size === 1) orbitBy(-(e.clientX - was.x) * 0.0055, (e.clientY - was.y) * 0.004);
      on.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (on.size === 2) { const [a, b] = [...on.values()] as [{ x: number; y: number }, { x: number; y: number }], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) { orbitBy(0, 0, gap / d); seen(); } gap = d; }
    };
    const up = (e: PointerEvent) => { on.delete(e.pointerId); gap = 0; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); orbitBy(0, 0, Math.exp(e.deltaY * 0.0012)); seen(); };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); };
  }, []);

  /** Sets the hour and weather a find needs, then goes there. */
  const show = (id: FindId) => {
    setGuide(false);
    const need = FINDS[id].show;
    let wait = 250;
    if (weather && need) {
      const day = Math.floor(hour / 24) * 24, L = dayLight(weather, day / 24), alt = sunAt(weather, hour + 0.5).altitude, set0 = L.sunset ?? day + 18;
      const to = need.at === 'day' ? (alt > 22 ? null : day + 11) : need.at === 'low' ? set0 - 1.3 : need.at === 'night' ? (alt < -8 && hour % 24 > 4 ? null : Math.min(day + 23, set0 + 2)) : need.at === 'three' ? day + 3.4 : null;
      if (to !== null) { jumpTo(to); wait = calm ? 300 : 1700; }
      setToy('find');
      setToys({ ...(need.clear && { rain: 0, cloud: 0.1, visibility: 18_000 }), ...(need.rain !== undefined && { rain: need.rain, cloud: 0.6 }), ...(need.wind !== undefined && { wind: need.wind }) });
      wait += 900;
    } else if (toy) weatherToy(null);
    later(() => {
      if (id === 'star') shootingStar(0.5, 0.75);
      const p = toybox.show?.(id) ?? { x: innerWidth / 2, y: innerHeight * 0.4 };
      seen(); later(() => { const q = p.now?.(); touch(id, q?.x ?? p.x, q?.y ?? p.y, q?.below); blip(id); }, calm ? 60 : 1100);
    }, wait);
  };
  const spark = () => { toys.firework?.(); later(() => toys.firework?.(), 260); later(() => toys.firework?.(), 620); touch('firework', innerWidth / 2, innerHeight * 0.4); blip('firework'); };
  const lanterns = () => { toys.lanterns?.(); touch('lantern', innerWidth / 2, innerHeight * 0.5); blip('lantern'); };

  const words = () => { const v = live.current; return { headline: v.advice?.text ?? 'The sky, tuned to you.', clock: clockHour(v.hour), place: v.weather?.city.name ?? s.city.name, label: toybox.weather && Object.keys(toybox.weather).length ? 'Play weather' : v.weather?.source === 'demo' ? 'Demo data' : 'Data: Open-Meteo, CAMS' }; };
  const photo = () => {
    const shot = toybox.photo?.(); if (!shot) { setNote('Photos need the 3D city, which is off on this device.'); return; }
    const c = document.createElement('canvas'); c.width = FILM.w; c.height = FILM.h; drawFrame(c.getContext('2d')!, shot, words());
    c.toBlob((b) => { if (b) { save(new File([b], 'aura-photo.png', { type: 'image/png' })); setNote('Photo saved.'); } }, 'image/png');
  };
  const roll = () => {
    if (left !== null) { ctl.current?.abort(); pausePlay(); return; }
    if (!toybox.photo || !canFilm()) { setNote('This browser cannot record the city. The photo button still works.'); return; }
    ctl.current = new AbortController();
    setNote(''); setLeft(12); resetOrbit(); seen(); set({ touched: null });
    const day = Math.floor(hour / 24) * 24; useStore.setState({ hour: day }); jumpTo(day); play(12_000, day);
    film(words, setLeft, ctl.current.signal).then((f) => { save(f); setNote('Film saved. It was made on this device and sent nowhere.'); }).catch((e: unknown) => setNote(e instanceof DOMException && e.name === 'AbortError' ? 'Film stopped.' : 'The recording did not finish.')).finally(() => { setLeft(null); pausePlay(); });
  };
  const n = Object.keys(finds).length;
  const cam = (name: string, icon: IconName, f: () => void) => <button key={name} onClick={() => { f(); seen(); }} aria-label={name} title={name}><Icon name={icon} /></button>;
  return (
    <div className={css.screen} data-filming={left !== null || undefined} data-close={close || undefined}>
      <div ref={pad} className={css.pad} />
      <h1 id="title" tabIndex={-1} className={css.title}>Touch the city.</h1>
      <p className={css.lead}>{toy ? <span className="tag">Play weather, not the forecast</span> : 'Tap things. Drag to look around.'}</p>
      <div className={css.cam} role="group" aria-label="Camera" data-solid>
        {cam('Turn left', 'left', () => orbitBy(-0.45, 0))}{cam('Turn right', 'right', () => orbitBy(0.45, 0))}{cam('Look from higher', 'up', () => orbitBy(0, 0.2))}{cam('Look from lower', 'down', () => orbitBy(0, -0.2))}{cam('Closer', 'plus', () => orbitBy(0, 0, 0.72))}{cam('Further', 'minus', () => orbitBy(0, 0, 1.4))}
        <button className={css.reset} onClick={() => { resetOrbit(); seen(); }}>Reset</button>
      </div>
      <div className={css.tray} data-solid>
        <p role="status" className={css.note}>{left !== null ? `Filming your day, ${left} seconds left` : note}</p>
        <div className={css.toys} role="group" aria-label="Play with the city">
          {WEATHER.map((w) => <button key={w.id} aria-pressed={toy === w.id} onClick={() => weatherToy(toy === w.id ? null : w.id)}><Icon name={w.icon} size={26} />{w.name}</button>)}
          <button onClick={() => jumpTo(night ? Math.floor(hour / 24) * 24 + 11 : Math.floor(hour / 24) * 24 + 21)}><Icon name={night ? 'now' : 'star'} size={26} />{night ? 'Day' : 'Night'}</button>
          <button onClick={spark}><Icon name="spark" size={26} />Fireworks</button>
          <button onClick={lanterns}><Icon name="lantern" size={26} />Lanterns</button>
        </div>
        <div className={css.acts}>
          <button className="btn" onClick={roll}>{left !== null ? 'Stop filming' : 'Film my day'}</button>
          <button className="btn quiet" onClick={photo}><Icon name="camera" size={20} />Photo</button>
          <button className="btn quiet" onClick={() => setGuide(true)}><Icon name="book" size={20} />Field guide {n}/{FIND_IDS.length}</button>
        </div>
      </div>
      <Sheet open={guide} onClose={() => setGuide(false)} label="Field guide">
        <div className={css.guide}>
          <h2>Field guide</h2>
          <p>{n === FIND_IDS.length ? 'You have met everyone. They remember you.' : `${n} of ${FIND_IDS.length} found. Go looking, or ask to be taken there.`}</p>
          {GROUPS.map((g) => (
            <section key={g} aria-label={g}>
              <h3>{g}</h3>
              <ul>{FIND_IDS.filter((id) => FINDS[id].group === g).map((id) => <li key={id} data-found={finds[id] ? '' : undefined}><div><b>{FINDS[id].name}</b><span>{finds[id] ? 'Found.' : FINDS[id].hint}</span></div><button onClick={() => show(id)} aria-label={`Show me: ${FINDS[id].name}`}>Show me</button></li>)}</ul>
            </section>
          ))}
          <div className={css.options}>
            <Segmented label="Paint" value={paint} options={[['paper', 'Paper'], ['candy', 'Candy'], ['brick', 'Brick'], ['ink', 'Ink']] as const} onChange={(v) => { set({ paint: v }); wake(600); }} />
            <Segmented label="Streets" hint="How crowded the toy city is. It is imagined, not measured." value={bustle} options={[['quiet', 'Quiet'], ['usual', 'Usual'], ['busy', 'Busy']] as const} onChange={(v) => { set({ bustle: v }); wake(3000); }} />
          </div>
        </div>
      </Sheet>
    </div>
  );
}
