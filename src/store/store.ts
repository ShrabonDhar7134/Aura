import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { readCache, writeCache } from '../data/cache';
import { CHENNAI } from '../data/cities';
import { demoWeather } from '../data/demos';
import { tapeDay } from '../data/tape';
import { crossCheck, fetchCity } from '../data/forecast';
import { ApiError } from '../data/openMeteo';
import { applySim, NO_SIM } from '../data/sim';
import type { FindId } from '../data/finds';
import type { City, CityWeather, LoadError, Sim } from '../data/types';
import { METRIC, PROFILES, type ProfileId, type Sens, type Slot, type Units } from '../engine';

export type Motion = 'system' | 'full' | 'calm';
export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'off';
/** How crowded the toy city is, and what its walls are painted. */
export type Bustle = 'quiet' | 'usual' | 'busy';
export type Paintwork = 'paper' | 'candy' | 'brick' | 'ink';
export type Panel = 'none' | 'command' | 'profiles' | 'more' | 'welcome';

/** The downloadable preview has no network, so it opens on a demo day. */
export const SHOWCASE_BUILD = import.meta.env.MODE === 'showcase';

interface Saved {
  profile: ProfileId;
  city: City;
  saved: City[];
  sens: Sens;
  layouts: Partial<Record<ProfileId, Slot[]>>;
  units: Units;
  motion: Motion;
  quality: Quality;
  trip: [number, number];
  welcomed: boolean;
  tilt: boolean;
  lastDemo: string | null;
  bustle: Bustle;
  paint: Paintwork;
  /** Things found in the city, with the day each was first touched. */
  finds: Partial<Record<FindId, string>>;
}
interface Session {
  /** Weather as loaded. */
  base: CityWeather | null;
  /** Weather as shown: `base` with the What If offsets applied. */
  weather: CityWeather | null;
  status: 'loading' | 'ready' | 'error';
  error: LoadError | null;
  refreshing: boolean;
  sim: Sim;
  /** Whole hour being shown. The fractional clock lives in time.ts, outside React. */
  hour: number;
  /** The city's current hour, refreshed every half minute. */
  now: number;
  /** True while the shown time follows the clock. */
  live: boolean;
  playing: boolean;
  paused: boolean;
  panel: Panel;
  touring: boolean;
  sound: boolean;
  /** The thing just touched, and where on screen. */
  /** The exact start for a route, only while the page is open. Never saved. */
  spot: { lat: number; lon: number } | null;
  touched: { id: FindId; x: number; y: number; fresh: boolean; n: number; below?: boolean } | null;
}
interface Actions {
  touch: (id: FindId, x: number, y: number, below?: boolean) => void;
  set: (s: Partial<Saved & Session>) => void;
  loadCity: (c: City) => Promise<void>;
  loadDemo: (id: string) => void;
  leaveDemo: () => void;
  setSim: (s: Sim) => void;
  toggleSaved: (c: City) => void;
  setLayout: (p: ProfileId, l: Slot[] | null) => void;
  resetAll: () => void;
}
export type Store = Saved & Session & Actions;

const DEFAULTS: Saved = {
  profile: 'runner', city: CHENNAI, saved: [CHENNAI], sens: {}, layouts: {}, units: METRIC, motion: 'system', quality: 'auto', trip: [9, 18], welcomed: false, tilt: false, lastDemo: null, bustle: 'usual', paint: 'paper', finds: {},
};

let inflight: AbortController | null = null;

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const show = (base: CityWeather, extra: Partial<Session> = {}) => {
        const { sim, base: old } = get();
        set({ base, weather: applySim(base, sim), status: 'ready', error: null, ...extra });
        // A new city or day always starts at its own present moment.
        if (!old || old.city.id !== base.city.id || old.demoId !== base.demoId) set({ live: true, playing: false });
      };
      return {
        ...DEFAULTS,
        base: null, weather: null, status: 'loading', error: null, refreshing: false, sim: NO_SIM, hour: 0, now: 0, live: true, playing: false, paused: false, panel: 'none', touring: false, sound: false, spot: null, touched: null,
        set,
        touch: (id, x, y, below) => {
          const { finds, touched } = get(), fresh = !finds[id];
          set({ touched: { id, x, y, below: below ?? y < 210, fresh, n: (touched?.n ?? 0) + 1 }, ...(fresh && { finds: { ...finds, [id]: new Date().toLocaleDateString('en-CA') } }) });
        },
        loadCity: async (city) => {
          inflight?.abort();
          const ctl = (inflight = new AbortController());
          const hit = readCache(city.id);
          set({ city, lastDemo: null, sim: NO_SIM });
          if (hit) show(hit.weather, { refreshing: !hit.fresh });
          else set({ base: null, weather: null, status: 'loading', error: null, live: true });
          if (hit?.fresh) return;
          try {
            const got = await fetchCity(city, ctl.signal), w: CityWeather = SHOWCASE_BUILD ? { ...got, recorded: tapeDay.text } : got;
            if (ctl.signal.aborted) return;
            writeCache(w);
            show(w, { refreshing: false });
            // The second opinion arrives when it can and never holds up the answer.
            const check = await crossCheck(w, ctl.signal);
            const { base } = get();
            if (check && !ctl.signal.aborted && base === w) { const both = { ...w, check }; writeCache(both); show(both); }
          } catch (e) {
            if (ctl.signal.aborted) return;
            const error: LoadError = !navigator.onLine ? 'offline' : e instanceof ApiError ? 'api' : 'offline';
            set(hit ? { refreshing: false, error } : { status: 'error', error, refreshing: false });
          }
        },
        loadDemo: (id) => {
          inflight?.abort();
          set({ sim: NO_SIM, lastDemo: id, refreshing: false });
          show(demoWeather(id));
        },
        leaveDemo: () => void get().loadCity(get().city),
        setSim: (sim) => { const { base } = get(); set({ sim, weather: base && applySim(base, sim) }); },
        toggleSaved: (c) => set({ saved: get().saved.some((x) => x.id === c.id) ? get().saved.filter((x) => x.id !== c.id) : [...get().saved, c].slice(-12) }),
        setLayout: (p, l) => { const layouts = { ...get().layouts }; if (l) layouts[p] = l; else delete layouts[p]; set({ layouts }); },
        resetAll: () => { set({ ...DEFAULTS, welcomed: true }); void get().loadCity(DEFAULTS.city); },
      };
    },
    {
      name: 'aura.settings', version: 1,
      partialize: ({ profile, city, saved, sens, layouts, units, motion, quality, trip, welcomed, tilt, lastDemo, bustle, paint, finds }): Saved => ({ profile, city, saved, sens, layouts, units, motion, quality, trip, welcomed, tilt, lastDemo, bustle, paint, finds }),
    },
  ),
);

export const layoutFor = (s: Pick<Store, 'layouts'>, p: ProfileId): Slot[] => s.layouts[p] ?? PROFILES[p].layout;
