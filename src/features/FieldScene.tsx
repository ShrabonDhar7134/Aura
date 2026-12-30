import { useRef } from 'react';
import { Link } from 'react-router';
import { toHex } from '../design/palette';
import { clockHour, deg, km, speed } from '../engine';
import { useStore } from '../store/store';
import { SCENES } from '../toys/scenes';
import { useToy } from '../toys/useToy';
import { env } from '../world/env';
import css from './FieldScene.module.css';

/** A live picture of your own field in this hour's light and weather. */
export function FieldScene() {
  const { profile, weather, hour, units } = useStore();
  const sc = SCENES[profile], x = weather?.hours[hour];
  const s = useRef({ kick: 0, clicks: 0, run: 0, down: false, mem: {} as Record<string, number>, who: profile });
  if (s.current.who !== profile) s.current = { kick: 0, clicks: 0, run: 0, down: false, mem: {}, who: profile };
  const act = () => { s.current.kick = 1; s.current.clicks++; navigator.vibrate?.(8); poke(); };
  const { ref, poke } = useToy((f) => {
    const k = s.current, e = env.a;
    if (f.hand.down && !k.down) { k.kick = 1; k.clicks++; }
    k.down = f.hand.down; k.kick = Math.max(0, k.kick - f.dt * (profile === 'photographer' ? 0.42 : 0.62)); k.run += f.dt * sc.pace * (1 + k.kick * 1.4);
    sc.draw({ f, night: Math.min(1, Math.max(0, (2 - e.altitude) / 8)), rain: e.rain, wind: e.wind, feels: e.feels, pm: e.pm25, cloud: e.cloud, visibility: e.visibility, top: toHex(e.theme.top), hor: toHex(e.theme.horizon), sun: toHex(e.theme.sun), kick: k.kick, clicks: k.clicks, run: k.run, mem: k.mem });
    if (e.visibility < 6000) { f.g.fillStyle = toHex(e.theme.horizon); f.g.globalAlpha = Math.min(0.62, (6000 - e.visibility) / 7600); f.g.fillRect(0, 0, f.w, f.h * 0.78); f.g.globalAlpha = 1; }
  }, [profile, hour, weather]);
  const facts = x && [x.feels !== null && `feels like ${deg(x.feels, units)}`, (x.rain ?? 0) >= 0.2 ? `${x.rain} mm of rain` : x.rain !== null && 'dry', x.wind !== null && `wind ${speed(x.wind, units)}`, x.visibility !== null && x.visibility < 4000 && `view ${km(x.visibility)}`].filter(Boolean).slice(0, 3).join(', ');
  return (
    <section className={css.field} aria-label={`${sc.title}, a live picture`}>
      <canvas ref={ref} className={css.canvas} aria-hidden="true" />
      <div className={css.bar}>
        <div><h2>{sc.title}</h2>{facts && <p>{clockHour(hour).replace(/^\w/, (c) => c.toUpperCase())}: {facts}.</p>}</div>
        <button className="btn" onClick={act}>{sc.act}</button>
        <Link className="btn quiet" to="/explore">Touch the city</Link>
      </div>
    </section>
  );
}
