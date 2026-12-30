import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { findDemo } from '../data/demos';
import { isSim } from '../data/sim';
import { useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { Icon } from './Icon';
import { ProfileDial } from './ProfileDial';
import css from './TopBar.module.css';

export function useStatus(): { text: string; tag: boolean } {
  const { weather, status, refreshing, sim, error } = useStore();
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 60_000); return () => clearInterval(id); }, []);
  if (weather && isSim(sim)) return { text: 'Simulation', tag: true };
  if (weather?.source === 'demo') return { text: `Demo scenario: ${findDemo(weather.demoId)?.name}`, tag: true };
  if (weather?.recorded) return { text: `Recorded ${weather.recorded}`, tag: true };
  if (status === 'loading') return { text: 'Reading the sky', tag: false };
  if (!weather) return { text: error === 'offline' ? 'Offline' : 'Forecast unavailable', tag: false };
  const min = Math.max(0, Math.round((Date.now() - weather.fetchedAt) / 60_000));
  const ago = min < 1 ? 'just now' : min < 60 ? `${min} min ago` : min < 2880 ? `${Math.round(min / 60)} h ago` : `${Math.round(min / 1440)} days ago`;
  return { text: `${error ? 'Offline copy, updated' : refreshing ? 'Refreshing, updated' : weather.source === 'live' ? 'Live forecast,' : 'Updated'} ${ago}`, tag: false };
}

export function TopBar() {
  const { weather, city, set, paused, sound } = useStore();
  const calm = useCalm();
  const st = useStatus();
  return (
    <header className={css.bar} data-plate={['/globe/duel', '/go'].includes(useLocation().pathname) || undefined}>
      <button className={css.city} onClick={() => set({ panel: 'command' })}>
        <b>{(weather?.city ?? city).name}</b>
        <span className={st.tag ? 'tag' : css.status}>{st.text}</span>
        <span className="sr">Change city</span>
      </button>
      <div className={css.tools}>
        {!calm && <button className={css.tool} onClick={() => set({ paused: !paused })} aria-pressed={paused} aria-label={paused ? 'Let the sky move' : 'Hold the sky still'} title={paused ? 'Let the sky move' : 'Hold the sky still'}><Icon name={paused ? 'play' : 'pause'} /></button>}
        {sound && <button className={css.tool} onClick={() => set({ sound: false })} aria-label="Turn sound off" title="Turn sound off"><Icon name="sound" /></button>}
        <button className={css.tool} onClick={() => set({ panel: 'command' })} aria-label="Search everything" aria-keyshortcuts="Control+K Meta+K" title="Search everything (Ctrl K)"><Icon name="search" /></button>
        <ProfileDial />
      </div>
    </header>
  );
}
