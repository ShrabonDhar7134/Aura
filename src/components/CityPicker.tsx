import { useId, useState, type ReactNode } from 'react';
import { SAMPLES } from '../data/demos';
import { locate } from '../data/locate';
import type { City } from '../data/types';
import { SHOWCASE_BUILD } from '../store/store';
import { useCitySearch } from './CommandMenu';
import css from './CityPicker.module.css';
import { Icon } from './Icon';

/** Search, location by tap, and a plain list. Used by the globe, City Duel and the first visit. */
export function CityPicker({ label, list, onPick, action, here = true }: { label: string; list: City[]; onPick: (c: City) => void; action?: (c: City) => ReactNode; here?: boolean }) {
  const id = useId();
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const { cities, state } = useCitySearch(q);
  const shown = q.trim() ? (SHOWCASE_BUILD ? cities.filter((c) => SAMPLES.some((s) => s.city!.id === c.id) || c.id === 'chennai') : cities) : list;
  const find = () => { setNote('Finding you'); locate().then((c) => { setNote(''); onPick(c); }).catch((e: Error) => setNote(e.message === 'denied' ? 'Location is off for this site. Search for your city instead.' : 'This browser cannot share a location. Search for your city instead.')); };
  return (
    <div>
      <label htmlFor={id} className={css.label}>{label}</label>
      <div className={css.field}><Icon name="search" /><input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="City name" autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter' && q.trim() && shown[0]) onPick(shown[0]); }} /></div>
      {here && !SHOWCASE_BUILD && <button className="link" onClick={find}>Use my location</button>}
      <ul className={css.list}>
        {shown.map((c) => <li key={c.id}><button className={css.city} onClick={() => onPick(c)}><b>{c.name}</b><span>{c.region}</span></button>{action?.(c)}</li>)}
      </ul>
      <p role="status" className={css.note}>{note || (state === 'searching' && !shown.length ? 'Searching' : q.trim() && !shown.length ? (SHOWCASE_BUILD ? 'This preview only has sample cities.' : state === 'offline' ? 'City search is offline. Try a large city, or try again later.' : `No place called "${q.trim()}". Check the spelling or try a larger town nearby.`) : '')}</p>
    </div>
  );
}
