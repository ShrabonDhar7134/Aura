import { useMemo, useState } from 'react';
import { ask, ASKS, clockHour, dayName, QUESTIONS, type AskId, type ProfileId } from '../engine';
import { useStore } from '../store/store';
import { jumpTo } from '../store/time';
import css from './Ask.module.css';

/** What each person is likely to wonder first. An assumption about people, not research. */
const FIRST: Record<ProfileId, AskId[]> = {
  runner: ['laundry', 'jacket', 'sleep', 'stars', 'icecream', 'sunset'], asthma: ['windows', 'picnic', 'sleep', 'laundry', 'umbrella', 'jacket'], parent: ['picnic', 'kite', 'icecream', 'laundry', 'umbrella', 'stars'], commuter: ['umbrella', 'jacket', 'laundry', 'sunset', 'car', 'sleep'],
  rider: ['umbrella', 'car', 'jacket', 'sunset', 'laundry', 'icecream'], worker: ['umbrella', 'sleep', 'laundry', 'icecream', 'jacket', 'car'], gardener: ['plants', 'laundry', 'picnic', 'windows', 'umbrella', 'stars'], photographer: ['sunset', 'stars', 'umbrella', 'jacket', 'picnic', 'kite'],
};

export function Ask() {
  const { weather, profile, units, live, hour } = useStore();
  const now = useStore((s) => Math.floor(s.now * 4) / 4), at = live ? now : hour;
  const [all, setAll] = useState(false), [open, setOpen] = useState<AskId | null>(null);
  const ids = all ? [...FIRST[profile], ...ASKS.filter((a) => !FIRST[profile].includes(a))] : FIRST[profile];
  const answers = useMemo(() => (weather ? Object.fromEntries(ASKS.map((id) => [id, ask(id, weather, at, units)])) : null), [weather, at, units]);
  if (!answers) return null;
  return (
    <section id="ask" tabIndex={-1} className={css.ask} aria-label="Everyday questions">
      <ul>
        {ids.map((id) => {
          const a = answers[id]!, on = open === id;
          return (
            <li key={id} data-say={a.say}>
              <button className={css.q} aria-expanded={on} aria-controls={`why-${id}`} onClick={() => setOpen(on ? null : id)}><span>{QUESTIONS[id]}</span><b>{a.say === 'Unknown' ? 'Can’t say' : a.say}</b></button>
              <div id={`why-${id}`} hidden={!on} className={css.why}><p>{a.why}</p>{a.at !== null && Math.floor(a.at) !== hour && <button className="link" onClick={() => { jumpTo(a.at! + 0.02); scrollTo({ top: 0, behavior: 'smooth' }); }}>See {clockHour(Math.floor(a.at))} {dayName(a.at, now)}</button>}</div>
            </li>
          );
        })}
      </ul>
      <p className={css.foot}><button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Fewer questions' : 'Ask all twelve'}</button><span>Rules of thumb from the forecast, from {live ? 'now' : clockHour(at)}.</span></p>
    </section>
  );
}
