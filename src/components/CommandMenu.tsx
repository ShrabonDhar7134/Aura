import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { SCREENS } from '../app/routes';
import { searchKnown, TAPED } from '../data/cities';
import { DEMOS } from '../data/demos';
import { searchPlaces } from '../data/openMeteo';
import type { City } from '../data/types';
import { PROFILE_IDS, PROFILES } from '../engine';
import { openCity } from '../store/openCity';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import { goLive, playFromStart } from '../store/time';
import css from './CommandMenu.module.css';
import { Icon, type IconName } from './Icon';
import { Sheet } from './Sheet';

interface Cmd { id: string; group: string; name: string; hint?: string; icon: IconName; words?: string; run: () => void }

/** Looks in the offline list at once and asks Open-Meteo after a pause in typing. */
export function useCitySearch(q: string): { cities: City[]; state: 'idle' | 'searching' | 'offline' | 'done' } {
  const [far, setFar] = useState<City[]>([]);
  const [state, setState] = useState<'idle' | 'searching' | 'offline' | 'done'>('idle');
  const near = useMemo(() => searchKnown(q), [q]);
  useEffect(() => {
    setFar([]);
    if (q.trim().length < 2 || SHOWCASE_BUILD) { setState('idle'); return; }
    const ctl = new AbortController();
    setState('searching');
    const id = setTimeout(() => searchPlaces(q.trim(), ctl.signal).then((r) => { setFar(r); setState('done'); }).catch(() => { if (!ctl.signal.aborted) setState('offline'); }), 350);
    return () => { clearTimeout(id); ctl.abort(); };
  }, [q]);
  const cities = [...near, ...far.filter((f) => !near.some((n) => Math.abs(n.lat - f.lat) + Math.abs(n.lon - f.lon) < 0.3))].slice(0, 8);
  return { cities, state };
}

export function CommandMenu() {
  const { panel, set, saved, loadDemo, leaveDemo, weather, paused, sound } = useStore();
  const go = useNavigate();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const open = panel === 'command';
  const { cities, state } = useCitySearch(q);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const s = useStore.getState(); s.set({ panel: s.panel === 'command' ? 'none' : 'command' }); } };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  useEffect(() => { if (open) { setQ(''); setAt(0); } }, [open]);
  useEffect(() => setAt(0), [q]);

  const cmds = useMemo((): Cmd[] => {
    const to = (path: string, hash = '') => () => { void go(path + hash); };
    const city = (c: City): Cmd => ({ id: `c-${c.id}`, group: 'Cities', name: c.name, hint: c.region, icon: 'pin', run: () => { openCity(c); void go('/'); } });
    const all: Cmd[] = [
      ...SCREENS.map((s): Cmd => ({ id: s.path, group: 'Go to', name: s.name, hint: s.hint, icon: s.icon, run: to(s.path) })),
      ...PROFILE_IDS.map((p): Cmd => ({ id: p, group: 'Who is asking', name: PROFILES[p].name, hint: PROFILES[p].question, icon: p, words: 'profile', run: () => set({ profile: p }) })),
      { id: 'play', group: 'Do', name: 'Play my day', hint: 'The whole day in 20 seconds', icon: 'play', words: 'timelapse animate', run: () => { void go('/'); scrollTo(0, 0); playFromStart(); } },
      { id: 'show', group: 'Do', name: 'Start the guided tour', hint: 'Showcase Mode: three minutes, demo data', icon: 'star', words: 'showcase present demo capstone', run: () => set({ touring: true }) },
      { id: 'guide', group: 'Do', name: 'Field guide', hint: 'Things hidden in the city', icon: 'book', words: 'finds collection discover secrets easter eggs', run: to('/explore') },
      { id: 'film', group: 'Do', name: 'Film my day', hint: 'A 12 second clip to keep or share', icon: 'camera', words: 'video record clip share story reel photo', run: to('/explore') },
      { id: 'can', group: 'Do', name: 'Can I...?', hint: 'Laundry, picnics, stars and sleep', icon: 'bulb', words: 'questions ask jacket kite plants car', run: to('/', '#ask') },
      { id: 'live', group: 'Do', name: 'Back to now', icon: 'now', words: 'live present time', run: goLive },
      { id: 'lab', group: 'Do', name: 'What If Lab', hint: 'Change the weather, see the advice', icon: 'plus', words: 'simulation sliders', run: to('/move', '#lab') },
      { id: 'plan', group: 'Do', name: 'Plan it', hint: 'Save a window to your calendar', icon: 'calendar', words: 'ics calendar save', run: to('/move') },
      { id: 'pack', group: 'Do', name: 'Pack for it', hint: 'What to carry, and why', icon: 'check', words: 'umbrella water sunscreen', run: to('/timeline', '#pack') },
      { id: 'light', group: 'Do', name: 'Light Chaser', hint: 'Golden and blue hour, with a sun compass', icon: 'photographer', words: 'golden hour blue compass', run: to('/timeline', '#light') },
      { id: 'duel', group: 'Do', name: 'City Duel', hint: 'Two skies, one verdict', icon: 'globe', words: 'compare versus', run: to('/globe/duel') },
      { id: 'card', group: 'Do', name: 'Sky Postcard', hint: "Turn today's sky into art", icon: 'download', words: 'share image png', run: to('/my-aura', '#postcard') },
      { id: 'journal', group: 'Do', name: 'Sky Journal', hint: 'Keep today, and how it felt', icon: 'star', words: 'diary collage', run: to('/my-aura', '#journal') },
      { id: 'sound', group: 'Do', name: sound ? 'Turn sound off' : 'Turn sound on', hint: 'Wind, rain and night, made in the browser', icon: sound ? 'mute' : 'sound', words: 'soundscape audio ambience', run: () => set({ sound: !sound }) },
      { id: 'setup', group: 'Do', name: 'Set up again', hint: 'Who you are and where', icon: 'aura', words: 'onboarding welcome profile city', run: () => set({ panel: 'welcome' }) },
      { id: 'sources', group: 'Do', name: 'Sources and limits', icon: 'check', words: 'about privacy credits open-meteo cams', run: to('/my-aura', '#sources') },
      { id: 'still', group: 'Do', name: paused ? 'Let the sky move' : 'Hold the sky still', icon: paused ? 'play' : 'pause', words: 'pause motion', run: () => set({ paused: !paused }) },
      ...DEMOS.map((d): Cmd => ({ id: d.id, group: 'Demo scenarios', name: d.name, hint: d.blurb, icon: 'timeline', words: 'demo scenario', run: () => { loadDemo(d.id); void go('/'); } })),
      ...(weather?.source === 'demo' && !SHOWCASE_BUILD ? [{ id: 'leave', group: 'Demo scenarios', name: 'Leave the demo', hint: 'Back to the live forecast', icon: 'close', run: leaveDemo } satisfies Cmd] : []),
    ];
    const f = q.trim().toLowerCase();
    // Names beat hints: "what if" means the lab, not a screen that mentions it.
    const rank = (c: Cmd) => (c.name.toLowerCase().includes(f) ? 0 : 1);
    const found = f ? all.filter((c) => `${c.name} ${c.hint ?? ''} ${c.words ?? ''} ${c.group}`.toLowerCase().includes(f)).sort((a, b) => rank(a) - rank(b)) : all;
    const places = (SHOWCASE_BUILD ? (f ? cities.filter((c) => TAPED.some((t) => t.id === c.id)) : []) : f ? cities : saved).map(city);
    return [...places, ...found];
  }, [q, cities, saved, weather, paused, sound, go, loadDemo, leaveDemo, set]);

  const run = (c: Cmd | undefined) => { if (!c) return; set({ panel: 'none' }); c.run(); };
  const keys = (e: React.KeyboardEvent) => {
    const n = cmds.length;
    const to = { ArrowDown: (at + 1) % n, ArrowUp: (at - 1 + n) % n }[e.key];
    if (e.key === 'Enter') { e.preventDefault(); run(cmds[at]); }
    if (to === undefined || !n) return;
    e.preventDefault();
    setAt(to);
    list.current?.querySelector(`#cmd-${to}`)?.scrollIntoView({ block: 'nearest' });
  };
  let group = '';
  return (
    <Sheet open={open} onClose={() => set({ panel: 'none' })} label="Search AURA" kind="palette">
      <div className={css.box}>
        <div className={css.field}>
          <Icon name="search" />
          <input id="command" autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={keys} placeholder="A city, a screen, an idea" role="combobox" aria-expanded="true" aria-controls="cmds" aria-activedescendant={cmds.length ? `cmd-${at}` : undefined} aria-label="Search cities, screens and actions" autoComplete="off" spellCheck={false} />
          <button onClick={() => set({ panel: 'none' })} aria-label="Close search"><Icon name="close" /></button>
        </div>
        <div id="cmds" ref={list} role="listbox" aria-label="Results" className={css.list}>
          {cmds.map((c, i) => {
            const head = c.group !== group; group = c.group;
            return (
              <div key={c.id} role="presentation">
                {head && <p className={css.group} role="presentation">{c.group}</p>}
                <div id={`cmd-${i}`} role="option" aria-selected={i === at} className={css.row} onPointerMove={() => setAt(i)} onClick={() => run(c)}><Icon name={c.icon} /><b>{c.name}</b><span>{c.hint}</span></div>
              </div>
            );
          })}
          <p className={css.end} role="status">{SHOWCASE_BUILD && q ? 'City search needs the full site. This preview replays a recording of eight cities.' : state === 'searching' ? 'Looking further afield' : state === 'offline' ? 'Offline, so only well-known cities are listed.' : q && !cmds.length ? `Nothing matches "${q}". Check the spelling, or try a larger town nearby.` : ''}</p>
        </div>
      </div>
    </Sheet>
  );
}
