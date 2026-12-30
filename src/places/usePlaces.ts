import { useEffect, useMemo, useState } from 'react';
import type { ProfileId } from '../engine';
import type { Spot } from './geo';
import { pickPlaces, type Pick } from './pick';
import { TASTES } from './places.config';
import { findWays, type Way } from './route';
import { findSights, type Sight } from './sights';
import { loadArea, type Area } from './tiles';

export type Load<T> = { state: 'loading' | 'ready' | 'failed'; data: T | null };

/** Runs a request again whenever its key changes, and never lets a late answer win. */
export function useLoad<T>(key: string | null, run: (s: AbortSignal) => Promise<T>): Load<T> & { again: () => void } {
  const [got, setGot] = useState<{ key: string; data: T | null } | null>(null), [n, setN] = useState(0);
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    run(ctl.signal).then((data) => { if (!ctl.signal.aborted) setGot({ key, data }); }, () => { if (!ctl.signal.aborted) setGot({ key, data: null }); });
    return () => ctl.abort();
    // The key stands for everything the request depends on.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, n]);
  const hit = got && got.key === key ? got : null;
  return { state: !hit ? 'loading' : hit.data ? 'ready' : 'failed', data: hit?.data ?? null, again: () => { setGot(null); setN((x) => x + 1); } };
}
const at = (s: Spot) => `${s.lat.toFixed(4)},${s.lon.toFixed(4)}`;

export function useArea(from: Spot | null) { return useLoad<Area>(from && at(from), () => loadArea(from!)); }
export function usePicks(area: Area | null, profile: ProfileId, indoors: boolean): Pick[] { return useMemo(() => (area ? pickPlaces(area, profile, indoors) : []), [area, profile, indoors]); }
export function useWays(from: Spot | null, to: Pick | null, profile: ProfileId, area: Area | null) {
  return useLoad<Way[]>(from && to && area ? `${at(from)}>${at(to)}:${TASTES[profile].by}` : null, (s) => findWays(from!, to!, TASTES[profile].by, area!.roads, area!.centre, s));
}
export function useSights(to: Spot | null) { return useLoad<Sight[]>(to && at(to), (s) => findSights(to!, s)); }
