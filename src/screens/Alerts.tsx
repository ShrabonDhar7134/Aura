import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Layer, Sky } from '../components/Ground';
import { Headline } from '../components/Headline';
import { alerts, clockHour, span, type Alert } from '../engine';
import { useStore } from '../store/store';
import { jumpTo } from '../store/time';
import { NoWeather } from './NoWeather';
import css from './Alerts.module.css';

const GROUPS = [['now', 'Now'], ['today', 'Later today'], ['tomorrow', 'Tomorrow']] as const;
const LEVEL = { 1: 'Notice', 2: 'Strong', 3: 'Severe' } as const;

export default function Alerts() {
  const { weather, now, units } = useStore();
  const list = useMemo(() => (weather ? alerts(weather, now, units) : []), [weather, now, units]);
  if (!weather) return <NoWeather title="Alerts" />;
  const top = list.find((a) => a.when === 'now') ?? list.find((a) => a.when === 'today');
  const text = !list.length ? 'Nothing to flag through tomorrow.' : !top ? 'Calm today. Tomorrow needs a look.' : top.when === 'now' ? `${top.title === 'Thunderstorms' ? 'Storms' : top.title} until ${clockHour(top.to)}.` : `Calm for now. Watch ${clockHour(top.from)}.`;
  return (
    <>
      <Sky><Headline text={text} focusId="title" size="mid" lines={2} /></Sky>
      <Layer n={0} label="Notices">
        <p className={css.what}><b>AURA notices, not official warnings.</b> They are worked out from the forecast on this page. For official warnings in India, use <a href="https://mausam.imd.gov.in">mausam.imd.gov.in</a>.</p>
        {GROUPS.map(([id, name]) => {
          const own = list.filter((a) => a.when === id);
          return (
            <section key={id} className={css.group} aria-labelledby={`g-${id}`}>
              <h2 id={`g-${id}`}>{name}</h2>
              {own.length ? <ul>{own.map((a) => <Notice key={a.id} a={a} now={now} />)}</ul> : <p className={css.none}>Nothing to flag.</p>}
            </section>
          );
        })}
      </Layer>
    </>
  );
}

/** The bar is the notice's own day: the solid part is when it applies, the notch is its worst hour. */
function Notice({ a, now }: { a: Alert; now: number }) {
  const go = useNavigate();
  const day = Math.floor(a.from / 24) * 24, pct = (h: number) => `${((h - day) / 24) * 100}%`;
  const here = Math.floor(now / 24) * 24 === day;
  return (
    <li className={css.notice} data-level={a.level}>
      <div className={css.head}>
        <h3>{a.title}</h3>
        <span className={css.level}><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />{LEVEL[a.level]}</span>
      </div>
      <p>{a.body}</p>
      <div className={css.fuse} aria-hidden="true">
        <span style={{ left: pct(a.from), right: `calc(100% - ${pct(a.to)})` }} /><b style={{ left: pct(a.peakAt + 0.5) }} />{here && <em style={{ left: pct(now) }} />}
      </div>
      <div className={css.foot}><span>{span(a.from, a.to)}</span><button className="link" onClick={() => { jumpTo(a.peakAt + 0.5); void go('/'); }} aria-label={`See ${a.title.toLowerCase()} at ${clockHour(a.peakAt)}`}>See {clockHour(a.peakAt)}</button></div>
    </li>
  );
}
