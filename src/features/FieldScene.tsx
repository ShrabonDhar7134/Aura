import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { clockHour, deg, km, speed, type ProfileId } from '../engine';
import { useStore } from '../store/store';
import css from './FieldScene.module.css';
import type { FilmHandle } from './Film';

const Film = lazy(() => import('./Film')), Flat = lazy(() => import('./Flat'));
/** What the 3D sets call themselves, where they differ from the flat drawings. */
const SETS: Record<ProfileId, { title: string; act: string }> = {
  runner: { title: 'On the shore path', act: 'Sprint' }, asthma: { title: 'Under the big tree', act: 'Clear some room' }, parent: { title: 'At the swings', act: 'Push higher' }, commuter: { title: 'At the stop', act: 'Call the bus' },
  rider: { title: 'Out on the road', act: 'Wheelie' }, worker: { title: 'On site', act: 'Lay a row' }, gardener: { title: 'In the garden', act: 'Water them' }, photographer: { title: 'Waiting for light', act: 'Take the shot' },
};
/** The flat drawings that differ from their 3D set. */
const FLAT: Partial<Record<ProfileId, { title?: string; act: string }>> = { commuter: { title: 'Window seat', act: 'Next stop' }, worker: { act: 'Drop a block' } };

class Catch extends Component<{ onFail: () => void; children: ReactNode }, { bad: boolean }> {
  override state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  override componentDidCatch() { this.props.onFail(); }
  override render() { return this.state.bad ? null : this.props.children; }
}

/** A live picture of your own field in this hour's light and weather. */
export function FieldScene() {
  const { profile, weather, hour, units, quality } = useStore(), x = weather?.hours[hour];
  const [failed, setFailed] = useState(false), [near, setNear] = useState(false);
  const handle = useRef<FilmHandle>(null), box = useRef<HTMLElement>(null);
  const flat = failed || quality === 'off', { title, act } = { ...SETS[profile], ...(flat && FLAT[profile]) };
  // The 3D set is fetched only when you are about to see it, and never while the answer is still loading.
  useEffect(() => {
    let wait = 0;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { io.disconnect(); wait = window.setTimeout(() => setNear(true), Math.max(0, 3500 - performance.now())); } }, { rootMargin: '140px' });
    io.observe(box.current!);
    return () => { io.disconnect(); clearTimeout(wait); };
  }, []);
  const facts = x && [x.feels !== null && `feels like ${deg(x.feels, units)}`, (x.rain ?? 0) >= 0.2 ? `${x.rain} mm of rain` : x.rain !== null && 'dry', x.wind !== null && `wind ${speed(x.wind, units)}`, x.visibility !== null && x.visibility < 4000 && `view ${km(x.visibility)}`].filter(Boolean).slice(0, 3).join(', ');
  return (
    <section ref={box} className={css.field} aria-label={`${title}, a live picture`}>
      <div className={css.set}>
        {flat ? <Suspense fallback={null}><Flat handle={handle} /></Suspense> : near && <Catch onFail={() => setFailed(true)}><Suspense fallback={null}><Film ref={handle} who={profile} onFail={() => setFailed(true)} /></Suspense></Catch>}
      </div>
      <div className={css.bar}>
        <div><h2>{title}</h2>{facts && <p>{clockHour(hour).replace(/^\w/, (c) => c.toUpperCase())}: {facts}.</p>}</div>
        <button className="btn" onClick={() => { handle.current?.act(); navigator.vibrate?.(8); }}>{act}</button>
        <Link className="btn quiet" to="/explore">Touch the city</Link>
      </div>
    </section>
  );
}
