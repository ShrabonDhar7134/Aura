import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CityPicker } from '../components/CityPicker';
import { Headline } from '../components/Headline';
import { Icon } from '../components/Icon';
import { SAMPLES } from '../data/demos';
import type { City } from '../data/types';
import { openCity } from '../store/openCity';
import { useCalm } from '../store/hooks';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import { stage, wake } from '../world/stage';
import { World } from '../features/World';
import { photo } from '../world/photo';
import css from './Globe.module.css';

export default function Globe() {
  const { city, weather, saved, toggleSaved } = useStore();
  const calm = useCalm();
  const go = useNavigate();
  const [flying, setFlying] = useState<City | null>(null);
  const timer = useRef(0), [seen, setSeen] = useState(photo.day);
  useEffect(() => { const f = () => setSeen(photo.day); f(); photo.on.add(f); return () => void photo.on.delete(f); }, []);
  const here = weather?.city ?? city;
  const list = SHOWCASE_BUILD ? [city, ...SAMPLES.map((s) => s.city!)] : saved;

  useEffect(() => {
    stage.pins = list.concat(list.some((c) => c.id === here.id) ? [] : [here]).map((c) => ({ lat: c.lat, lon: c.lon, on: c.id === (flying ?? here).id }));
    wake(3000);
    return () => { stage.pins = []; };
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const fly = (c: City) => {
    clearTimeout(timer.current);
    Object.assign(stage.spin, { x: 0, y: 0, vx: 0, vy: 0 });
    setFlying(c);
    openCity(c);
    // The Earth turns first, then the camera falls into that city's sky.
    timer.current = window.setTimeout(() => void go('/'), calm ? 250 : 2300);
  };
  return (
    <div className={css.globe}>
      <div className={css.say}><Headline text={flying ? `Flying to ${flying.name}.` : `You are in ${here.name}.`} focusId="title" size="mid" lines={2} /><p className={css.hint}>Drag the Earth to spin it. The bright half has daylight at this hour.{seen && ` The clouds are real: NASA photographed them on ${new Date(`${seen}T12:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`}</p></div>
      <div className={css.panel} data-solid>
        <CityPicker label="Go to a city" list={list} onPick={fly} action={SHOWCASE_BUILD ? undefined : (c) => { const on = saved.some((x) => x.id === c.id); return <button className={css.pin} aria-pressed={on} onClick={() => toggleSaved(c)} aria-label={on ? `Remove ${c.name} from saved cities` : `Save ${c.name}`}><Icon name={on ? 'close' : 'plus'} size={20} /></button>; }} />
        {!saved.length && !SHOWCASE_BUILD && <p className={css.none}>No saved cities. Search, then press plus to keep one here.</p>}
        {!SHOWCASE_BUILD && <World onPick={fly} />}
        <Link to="/globe/duel" className={css.duel}><b>City Duel</b><span>Two skies side by side, one verdict for you</span></Link>
      </div>
    </div>
  );
}
