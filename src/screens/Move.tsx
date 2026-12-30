import { useMemo, useState, type ReactNode } from 'react';
import { Layer, Sky } from '../components/Ground';
import { Headline } from '../components/Headline';
import { Icon } from '../components/Icon';
import { WhatIfLab } from '../features/WhatIfLab';
import { savePlan } from '../features/planIt';
import { ACTIVITIES, clockHour, culprit, dayName, DURATIONS, FAIR, INTENSITY, PROFILES, rank, scoreAll, span, windows, type ActivityId, type Intensity, type Scored, type Window } from '../engine';
import { useStore } from '../store/store';
import { jumpTo } from '../store/time';
import { NoWeather } from './NoWeather';
import css from './Move.module.css';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const PACE: Record<Intensity, string> = { easy: 'gently', steady: 'steadily', hard: 'hard' };
const START: Record<string, ActivityId> = { runner: 'run', asthma: 'walk', parent: 'play', commuter: 'ride', photographer: 'walk' };
const WORDS = { good: 'Good', fair: 'Fair', hard: 'Hard going', avoid: 'Best avoided' } as const;

/** Why an hour is held back, in one phrase. */
const why = (s: Scored) => s.factors.filter((f) => f.cost > 6).slice(0, 2).map((f) => f.reason.replace(/\.$/, '')).join(', ') || 'Nothing much in the way';

export default function Move() {
  const { weather, profile, sens, now } = useStore();
  const [act, setAct] = useState<ActivityId>(START[profile]!);
  const [mins, setMins] = useState<number>(40);
  const [pace, setPace] = useState<Intensity>('steady');
  const [saved, setSaved] = useState<number | null>(null);

  const found = useMemo(() => {
    if (!weather) return null;
    const a = ACTIVITIES[act], k = INTENSITY[pace];
    // Working harder means breathing more and heating up more, so those two weigh more.
    const weights = { ...a.weights, heat: a.weights.heat * k, air: a.weights.air * k };
    const scored = scoreAll(weather, { weights, airCaps: PROFILES[profile === 'photographer' || profile === 'commuter' ? 'runner' : profile].airCaps, sens });
    const from = Math.floor(now), to = Math.min(weather.hours.length, from + 24);
    const best = rank(windows(scored, mins, now, to, a.range), 3, true);
    const rough: { from: number; to: number; why: string }[] = [];
    for (let h = from; h < to; h++) {
      const s = scored[h]!, hod = h % 24;
      if (hod < a.range[0] || hod >= a.range[1] || s.score === null || s.score >= FAIR) continue;
      const w = (s.cap?.reason ?? culprit(s)?.reason ?? 'Rough.');
      const last = rough.at(-1);
      if (last && last.to === h && last.why === w) last.to = h + 1; else rough.push({ from: h, to: h + 1, why: w });
    }
    return { scored, best, rough, from, to };
  }, [weather, act, mins, pace, profile, sens, now]);

  if (!weather || !found) return <NoWeather title="Move" />;
  const { best, rough, scored, from, to } = found;
  const top = best[0];
  const least = top && top.score < FAIR;
  const day = (h: number) => (dayName(h, now) === 'today' ? '' : ` ${dayName(h, now)}`);
  const text = !top ? 'No window left in this forecast.' : least ? `No good hour. ${cap(clockHour(top.start))} is least bad.` : `${cap(act)} at ${clockHour(top.start)}${day(top.start)}.`;
  const plan = (w: Window) => { savePlan(weather, w, `${cap(act)}, ${mins} min`, `${why(w.hours[0]!)}.`); setSaved(w.start); };
  return (
    <>
      <Sky><Headline text={text} focusId="title" size="mid" lines={2} /></Sky>
      <Layer n={0} label="Find a window">
        <p className={css.sentence}>
          I want to <Pick label="Activity" value={act} onChange={(v) => setAct(v as ActivityId)} options={(Object.keys(ACTIVITIES) as ActivityId[]).map((k) => [k, ACTIVITIES[k].name])} />{' '}
          for <Pick label="Duration" value={String(mins)} onChange={(v) => setMins(Number(v))} options={DURATIONS.map((d) => [String(d), `${d} min`])} />,{' '}
          <Pick label="Intensity" value={pace} onChange={(v) => setPace(v as Intensity)} options={(Object.keys(PACE) as Intensity[]).map((k) => [k, PACE[k]])} />.
        </p>
        <Road scored={scored} from={from} to={to} best={best} />
        {least && <p className={css.least}>None of the next 24 hours is a good fit. These are the least bad.</p>}
        <ol className={css.list}>
          {best.map((w, i) => (
            <li key={w.start} data-i={i}>
              <p className={`num ${css.time}`}>{clockHour(w.start)}</p>
              <div>
                <p className={css.word}>{WORDS[w.verdict]}, {w.score} of 100{day(w.start) && `,${day(w.start)}`}</p>
                <p className={css.why}>{why(w.hours.reduce((a, b) => (b.score! < a.score! ? b : a)))}.</p>
              </div>
              <div className={css.acts}>
                <button className="btn quiet" onClick={() => { jumpTo(w.start + 0.5); scrollTo({ top: 0, behavior: 'smooth' }); }}>See it</button>
                <button className="btn quiet" onClick={() => plan(w)}><Icon name={saved === w.start ? 'check' : 'calendar'} size={18} />{saved === w.start ? 'Saved' : 'Plan it'}<span className="sr"> at {clockHour(w.start)}, calendar file</span></button>
              </div>
            </li>
          ))}
        </ol>
        <p className="sr" role="status">{saved !== null && `Calendar file for ${clockHour(saved)} downloaded.`}</p>
      </Layer>
      {rough.length > 0 && (
        <Layer n={2} label="What makes other hours worse">
          <h2>What makes the other hours worse</h2>
          <ul className={css.rough}>{rough.map((r) => <li key={r.from}><b>{span(r.from, r.to)}</b><span>{r.why}</span></li>)}</ul>
        </Layer>
      )}
      <WhatIfLab />
    </>
  );
}

/** A word in the sentence that is really a native select, so phones show their own picker. */
function Pick({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }): ReactNode {
  return (
    <span className={css.pick}>
      <span aria-hidden="true">{options.find((o) => o[0] === value)?.[1]}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
    </span>
  );
}

/** The next 24 hours as a road seen from the side: smooth ground is easy going, holes are hard. */
function Road({ scored, from, to, best }: { scored: Scored[]; from: number; to: number; best: Window[] }) {
  const n = to - from, W = 1000, y = (s: Scored | undefined) => 176 - ((s?.score ?? 0) / 100) * 118;
  let d = `M0 200V${y(scored[from])}`;
  for (let i = 0; i < n; i++) { const a = y(scored[from + i]), b = y(scored[Math.min(from + i + 1, to - 1)]), x = ((i + 0.5) / n) * W, x2 = ((i + 1.5) / n) * W; d += `L${x} ${a}C${(x + x2) / 2} ${a} ${(x + x2) / 2} ${b} ${Math.min(W, x2)} ${b}`; }
  return (
    <div className={css.road}>
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
        <defs><clipPath id="picks">{best.map((w) => <rect key={w.start} x={((w.start - from) / n) * W} width={((w.end - w.start) / n) * W} y="0" height="200" />)}</clipPath></defs>
        <path d={`${d}V200Z`} fill="var(--s5)" /><path d={`${d}V200Z`} fill="var(--accent)" clipPath="url(#picks)" />
        <path d={d.replace(/^M0 200V/, 'M0 ')} fill="none" stroke="var(--ink)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      {best.map((w, i) => (
        <button key={w.start} className={css.flag} style={{ left: `clamp(26px, ${(((w.start + w.end) / 2 - from) / n) * 100}%, calc(100% - 26px))`, bottom: `${(200 - y(w.hours[0])) / 2 + 2}%` }} onClick={() => jumpTo(w.start + 0.5)} aria-label={`Window ${i + 1}, ${clockHour(w.start)}. See that hour`}><span>{i + 1}</span></button>
      ))}
      <div className={css.hours} aria-hidden="true">{Array.from({ length: n }, (_, i) => from + i).filter((h) => h % 6 === 0).map((h) => <span key={h} style={{ left: `${((h - from) / n) * 100}%` }}>{clockHour(h)}</span>)}</div>
    </div>
  );
}
