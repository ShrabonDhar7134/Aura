import { useMemo, useSyncExternalStore } from 'react';
import { advise, type Advice, type Scored } from '../engine';
import { isCalm } from './time';
import { useStore } from './store';

const query = () => matchMedia('(prefers-reduced-motion: reduce)');
export function useCalm(): boolean {
  useStore((s) => s.motion);
  return useSyncExternalStore((f) => { const q = query(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, isCalm);
}

export function useMedia(q: string): boolean {
  return useSyncExternalStore((f) => { const m = matchMedia(q); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => matchMedia(q).matches);
}
export const useWide = () => useMedia('(min-width: 900px)');

/** Advice for the shown moment: a plan while live, a verdict on one hour once time is moved. */
export function useAdvice(): (Advice & { scored: Scored[] }) | null {
  const { weather, profile, sens, trip, live, hour } = useStore();
  const now = useStore((s) => Math.floor(s.now * 4) / 4);
  return useMemo(() => weather && advise({ weather, profile, sens, trip, now, ...(!live && { at: hour }) }), [weather, profile, sens, trip, live, hour, now]);
}
