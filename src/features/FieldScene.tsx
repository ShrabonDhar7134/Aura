import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toHex } from '../design/palette';
import { clockHour, deg, km, speed, type ProfileId } from '../engine';
import { useStore } from '../store/store';
import { SCENES } from '../toys/scenes';
import { useToy } from '../toys/useToy';
import { env } from '../world/env';
import css from './FieldScene.module.css';
import type { FilmHandle } from './Film';

const Film = lazy(() => import('./Film'));
/** What the 3D sets call themselves, where they differ from the flat drawings. */
const SETS: Record<ProfileId, { title: string; act: string }> = {
  runner: { title: 'On the shore path', act: 'Sprint' }, asthma: { title: 'Under the big tree', act: 'Clear some room' }, parent: { title: 'At the swings', act: 'Push higher' }, commuter: { title: 'At the stop', act: 'Call the bus' },
  rider: { title: 'Out on the road', act: 'Wheelie' }, worker: { title: 'On site', act: 'Lay a row' }, gardener: { title: 'In the garden', act: 'Water them' }, photographer: { title: 'Waiting for light', act: 'Take the shot' },
};

class Catch extends Component<{ onFail: () => void; children: ReactNode }, { bad: boolean }> {
  override state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  override componentDidCatch() { this.props.onFail(); }
  override render() { return this.state.bad ? null : this.props.children; }
}

/** The flat drawing: used when 3D is switched off or not possible. */
function Flat({ handle }: { handle: React.RefObject<FilmHandle | null> }) {
  const { profile, weather, hour } = useStore(), sc = SCENES[profile];
  const s = useRef({ kick: 0, clicks: 0, run: 0, down: false, mem: {} as Record<string, number>, who: profile });
  if (s.current.who !== profile) s.current = { kick: 0, clicks: 0, run: 0, down: false, mem: {}, who: profile };
  const { ref, poke } = useToy((f) => {
    const k = s.current, e = env.a;
    if (f.hand.down && !k.down) { k.kick = 1; k.clicks++; }
    k.down = f.hand.down; k.kick = Math.max(0, k.kick - f.dt * (profile === 'photographer' ? 0.42 : 0.62)); k.run += f.dt * sc.pace * (1 + k.kick * 1.4);
    sc.draw({ f, night: Math.min(1, Math.max(0, (2 - e.altitude) / 8)), rain: e.rain, wind: e.wind, feels: e.feels, pm: e.pm25, cloud: e.cloud, visibility: e.visibility, top: toHex(e.theme.top), hor: toHex(e.theme.horizon), sun: toHex(e.theme.sun), kick: k.kick, clicks: k.clicks, run: k.run, mem: k.mem });
    if (e.visibility < 6000) { f.g.fillStyle = toHex(e.theme.horizon); f.g.globalAlpha = Math.min(0.62, (6000 - e.visibility) / 7600); f.g.fillRect(0, 0, f.w, f.h * 0.78); f.g.globalAlpha = 1; }
  }, [profile, hour, weather]);
  useEffect(() => { handle.current = { act: () => { s.current.kick = 1; s.current.clicks++; poke(); } }; return () => { handle.current = null; }; });
  return <canvas ref={ref} className={css.canvas} aria-hidden="true" />;
}

/** A live picture of your own field in this hour's light and weather. */
export function FieldScene() {
  const { profile, weather, hour, units, quality } = useStore(), x = weather?.hours[hour];
  const [failed, setFailed] = useState(false), [near, setNear] = useState(false);
  const handle = useRef<FilmHandle>(null), box = useRef<HTMLElement>(null);
  const flat = failed || quality === 'off', { title, act } = flat ? SCENES[profile] : SETS[profile];
  // The 3D set is fetched only when you are about to see it.
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '500px' }); io.observe(box.current!); return () => io.disconnect(); }, []);
  const facts = x && [x.feels !== null && `feels like ${deg(x.feels, units)}`, (x.rain ?? 0) >= 0.2 ? `${x.rain} mm of rain` : x.rain !== null && 'dry', x.wind !== null && `wind ${speed(x.wind, units)}`, x.visibility !== null && x.visibility < 4000 && `view ${km(x.visibility)}`].filter(Boolean).slice(0, 3).join(', ');
  return (
    <section ref={box} className={css.field} aria-label={`${title}, a live picture`}>
      <div className={css.set}>
        {flat ? <Flat handle={handle} /> : near && <Catch onFail={() => setFailed(true)}><Suspense fallback={null}><Film ref={handle} who={profile} onFail={() => setFailed(true)} /></Suspense></Catch>}
      </div>
      <div className={css.bar}>
        <div><h2>{title}</h2>{facts && <p>{clockHour(hour).replace(/^\w/, (c) => c.toUpperCase())}: {facts}.</p>}</div>
        <button className="btn" onClick={() => { handle.current?.act(); navigator.vibrate?.(8); }}>{act}</button>
        <Link className="btn quiet" to="/explore">Touch the city</Link>
      </div>
    </section>
  );
}
