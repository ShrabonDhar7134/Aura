import { useState } from 'react';
import { fetchWorld, type Now } from '../data/around';
import type { City } from '../data/types';
import { deg, speed } from '../engine';
import { useLoad } from '../places/usePlaces';
import { tapeDay } from '../data/tape';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import css from './World.module.css';

/** Live weather for cities across the world, extremes first. Tap one to fly there. */
export function World({ onPick }: { onPick: (c: City) => void }) {
  const units = useStore((s) => s.units), got = useLoad('world', fetchWorld), [all, setAll] = useState(false), w = got.data;
  if (got.state === 'failed') return <section className={css.world}><h2>Right now on Earth</h2><p>Live world weather did not arrive. <button className="link" onClick={got.again}>Try again</button></p></section>;
  if (!w) return <section className={css.world}><h2>Right now on Earth</h2><p role="status">Asking the world for its weather.</p></section>;
  const top = (f: (x: Now) => number) => w.list.reduce((a, b) => (f(b) > f(a) ? b : a)), wet = top((x) => x.rain);
  const rows: [string, Now, string][] = [['Hottest', top((x) => x.temp), ''], ['Coldest', top((x) => -x.temp), ''], ['Windiest', top((x) => x.wind), 'w'], ...(wet.rain >= 0.1 ? [['Wettest', wet, 'r'] as [string, Now, string]] : [])];
  const show = (x: Now, k: string) => (k === 'w' ? speed(x.wind, units) : k === 'r' ? `${Math.round(x.rain * 10) / 10} mm` : deg(x.temp, units));
  return (
    <section className={css.world}>
      <h2>Right now on Earth</h2>
      <ul>{rows.map(([n, x, k]) => <li key={n}><button onClick={() => onPick(x.city)}><span>{n}</span><b>{x.city.name}</b><em>{show(x, k)}</em></button></li>)}</ul>
      {all && <ul>{[...w.list].sort((a, b) => b.temp - a.temp).map((x) => <li key={x.city.id}><button onClick={() => onPick(x.city)}><span>{x.city.region.split(', ').at(-1)}</span><b>{x.city.name}</b><em>{deg(x.temp, units)}</em></button></li>)}</ul>}
      <button className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `All ${w.list.length} places`}</button>
      <p className={css.note}>Of these {w.list.length} places only. {SHOWCASE_BUILD ? `Recorded on ${tapeDay.text}` : 'Live'} from {w.source === 'open-meteo' ? 'Open-Meteo' : 'MET Norway'}.</p>
    </section>
  );
}
