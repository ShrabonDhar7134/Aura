import { useEffect, useRef } from 'react';
import { toHex } from '../design/palette';
import { useStore } from '../store/store';
import { SCENES } from '../toys/scenes';
import { useToy } from '../toys/useToy';
import { env } from '../world/env';
import css from './FieldScene.module.css';
import type { FilmHandle } from './Film';

/** The flat drawing: used when 3D is switched off or not possible. */
export default function Flat({ handle }: { handle: React.RefObject<FilmHandle | null> }) {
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
