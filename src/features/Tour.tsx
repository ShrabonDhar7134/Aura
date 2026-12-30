import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { NO_SIM } from '../data/sim';
import { Icon } from '../components/Icon';
import { useStore, type Store } from '../store/store';
import { jumpTo, playFromStart } from '../store/time';
import { toybox, toys } from '../world/toybox';
import css from './Tour.module.css';

interface Step { path: string; secs: number; title: string; say: string; run?: () => void }
const S = () => useStore.getState();
const demo = (id: string) => { if (S().weather?.demoId !== id) S().loadDemo(id); };
const down = (id: string) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 700);
/** On a phone the card sits low, so lift what it talks about above it. */
const peek = (y: number) => { if (innerWidth < 900) setTimeout(() => scrollTo({ top: y, behavior: S().motion === 'calm' ? 'instant' : 'smooth' }), 1400); };

/** 180 seconds. Times are what a presenter needs to talk, not what the animation needs. */
export const STEPS: Step[] = [
  { path: '/', secs: 14, title: 'One question, one answer', say: 'Most weather apps show numbers. AURA answers: what does today mean for me?', run: () => { S().set({ profile: 'runner' }); demo('clear-dawn'); } },
  { path: '/', secs: 22, title: 'Play My Day', say: 'Twenty-four hours in twenty seconds. Light, city and advice come from the same data.', run: () => { setTimeout(playFromStart, 600); } },
  { path: '/', secs: 12, title: 'Drag the sun', say: 'The sun is the time control. At noon the same runner hears something different.', run: () => jumpTo(12.5) },
  { path: '/', secs: 16, title: 'Same sky, different life', say: 'Now it answers for someone with asthma. The whole page re-orders around air.', run: () => { S().set({ profile: 'asthma' }); S().set({ live: true }); jumpTo(8.5); setTimeout(() => scrollTo({ top: 560, behavior: 'smooth' }), 1200); } },
  { path: '/explore', secs: 18, title: 'Touch the city', say: 'Everything here answers, with one fact from the forecast. The people and cars are imagined.', run: () => { S().set({ profile: 'runner' }); jumpTo(20.2); setTimeout(() => { if (S().touring) { toybox.show?.('tower'); toys.firework?.(); } }, 3600); setTimeout(() => { if (S().touring) toys.lanterns?.(); }, 8000); setTimeout(() => { if (S().touring) toybox.show?.('wheel'); }, 11000); } },
  { path: '/timeline', secs: 16, title: 'The day as one ribbon', say: 'Thick means the hour suits you. The colour is that hour of sky. Drag to read it.', run: () => { S().set({ profile: 'runner' }); jumpTo(6.5); peek(330); } },
  { path: '/breathe', secs: 14, title: 'Fly through the air', say: 'On a heavy haze day, drag to move through it. More dots, more fine particles.', run: () => demo('heavy-haze') },
  { path: '/move', secs: 20, title: 'What if?', say: 'A labelled simulation. Add a cloudburst and the sky, the city and the advice all follow.', run: () => { demo('clear-dawn'); down('lab'); setTimeout(() => { if (S().touring) S().setSim({ ...NO_SIM, rain: 12, wind: 25 }); }, 3500); } },
  { path: '/globe', secs: 12, title: 'Leave the city', say: 'The Earth is under the same city. The bright half is where the sun is up.', run: () => S().setSim(NO_SIM) },
  { path: '/globe/duel', secs: 14, title: 'City Duel', say: 'Two cities, one sky, one verdict for this profile. These two days are invented.', run: () => { jumpTo(7.5); peek(280); } },
  { path: '/my-aura', secs: 12, title: 'Rearrange your sky', say: 'The homepage in miniature. Drag its layers, or use the buttons.' },
  { path: '/', secs: 10, title: 'The sky, tuned to you', say: 'It works with a keyboard, without motion, without 3D and offline. Questions?', run: () => { S().set({ profile: 'runner' }); jumpTo(17.4); } },
];
const KEEP = ['profile', 'city', 'saved', 'sens', 'layouts', 'units', 'motion', 'quality', 'trip', 'welcomed', 'tilt', 'lastDemo', 'paint', 'bustle', 'finds'] as const satisfies readonly (keyof Store)[];

export function Tour() {
  const go = useNavigate();
  const [i, setI] = useState(0);
  const [run, setRun] = useState(true);
  const bar = useRef<HTMLElement>(null), left = useRef(0), box = useRef<HTMLDivElement>(null);
  const step = STEPS[i]!;
  const end = useCallback(() => S().set({ touring: false }), []);

  // Remember the visitor's own setup and give it back at the end.
  useEffect(() => {
    const s = S(), mine = Object.fromEntries(KEEP.map((k) => [k, s[k]])) as Partial<Store>;
    s.set({ layouts: {}, sens: {}, welcomed: true, panel: 'none' });
    box.current?.focus();
    return () => {
      S().set({ ...mine, sim: NO_SIM });
      if (mine.lastDemo) S().loadDemo(mine.lastDemo); else void S().loadCity(mine.city!);
      void go('/');
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    left.current = step.secs * 1000;
    void go(step.path);
    scrollTo(0, 0);
    step.run?.();
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!run) return;
    let raf = 0, last = performance.now();
    const f = (t: number) => {
      left.current -= Math.min(t - last, 200); last = t;
      if (bar.current) bar.current.style.transform = `scaleX(${1 - Math.max(0, left.current) / (step.secs * 1000)})`;
      if (left.current <= 0) { if (i < STEPS.length - 1) setI(i + 1); else setRun(false); return; }
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [run, i, step]);

  return (
    <div ref={box} className={css.tour} data-solid role="region" aria-label="Showcase tour" tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') end(); }}>
      <i ref={bar} className={css.bar} aria-hidden="true" />
      <div aria-live="polite" key={i} className={css.words}><b>{step.title}</b><p>{step.say}</p></div>
      <div className={css.acts}>
        <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>Back</button>
        <button onClick={() => { if (left.current > 0) setRun(!run); }} aria-label={run ? 'Pause the tour' : 'Continue the tour'}><Icon name={run ? 'pause' : 'play'} size={20} /></button>
        <span>{i + 1} of {STEPS.length}</span>
        {i < STEPS.length - 1 ? <button onClick={() => { setRun(true); setI(i + 1); }}>Next</button> : null}
        <button onClick={end}>End</button>
      </div>
    </div>
  );
}
