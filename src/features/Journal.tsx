import { useState } from 'react';
import { addEntry, FEELINGS, readJournal, removeEntry, type Entry, type Feeling } from '../data/journal';
import { toHex } from '../design/palette';
import { useAdvice } from '../store/hooks';
import { useStore } from '../store/store';
import { env } from '../world/env';
import { dateOf } from './Postcard';
import css from './Keepsakes.module.css';

const LABEL: Record<Feeling, string> = { lovely: 'Lovely', fine: 'Fine', hard: 'Hard', 'stayed in': 'Stayed in' };

/** Each kept day is a tile. The sky gives the colour, the feeling gives the shape. */
export function Journal() {
  const { weather, hour } = useStore();
  const advice = useAdvice();
  const [list, setList] = useState(readJournal);
  const [open, setOpen] = useState<string | null>(null);
  if (!weather || !advice) return null;
  const day = dateOf(weather, hour), demo = weather.source === 'demo';
  const id = `${demo ? 'demo-' : ''}${day}-${weather.city.id}`;
  const mine = list.find((e) => e.id === id), shown = list.find((e) => e.id === open);
  const keep = (feel: Feeling) => {
    const { theme: t } = env.a;
    navigator.vibrate?.(8);
    setList(addEntry(list, { id, day, city: weather.city.name, words: advice.text, top: toHex(t.top), horizon: toHex(t.horizon), sun: toHex(t.sun), feel, demo }));
  };
  return (
    <div className={css.journal}>
      <div>
        <h2>Sky Journal</h2>
        <p>How did today's sky feel? One tap keeps it. Skip any day you like.</p>
        <div className={css.feel} role="group" aria-label="How did it feel?">{FEELINGS.map((f) => <button key={f} aria-pressed={mine?.feel === f} onClick={() => keep(f)}><Shape feel={f} top="var(--accent)" horizon="var(--s5)" sun="var(--ink)" />{LABEL[f]}</button>)}</div>
      </div>
      {list.length > 0 ? (
        <>
          <ul className={css.quilt} aria-label="Kept skies, newest first">
            {list.map((e) => <li key={e.id} data-feel={e.feel}><button onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id} aria-label={`${e.day}, ${e.city}, ${LABEL[e.feel]}${e.demo ? ', demo' : ''}`}><Shape {...e} /></button></li>)}
          </ul>
          <div aria-live="polite">{shown && <div className={css.open}><p><b>{shown.day}, {shown.city}{shown.demo && ' (demo data)'}</b><br />{shown.words} Felt {LABEL[shown.feel].toLowerCase()}.</p><button className="link" onClick={() => { setList(removeEntry(list, shown.id)); setOpen(null); }}>Remove</button></div>}</div>
        </>
      ) : <p className={css.note}>Your skies will gather here as a patchwork. They stay in this browser.</p>}
    </div>
  );
}

function Shape({ feel, top, horizon, sun }: Pick<Entry, 'feel' | 'top' | 'horizon' | 'sun'>) {
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <rect width="80" height="80" fill={top} />
      {feel === 'lovely' && <><path d="M0 80V40a40 40 0 0 1 80 0v40z" fill={horizon} /><circle cx="40" cy="42" r="17" fill={sun} /></>}
      {feel === 'fine' && <><path d="M0 46q20-12 40 0t40 0v34H0z" fill={horizon} /><circle cx="56" cy="24" r="10" fill={sun} /></>}
      {feel === 'hard' && <><path d="M0 80 20 22l16 34 18-46 26 70z" fill={horizon} /><circle cx="18" cy="16" r="7" fill={sun} /></>}
      {feel === 'stayed in' && <><path d="M14 80V38l26-22 26 22v42z" fill={horizon} /><path d="M33 80V56h14v24z" fill={sun} /></>}
    </svg>
  );
}
