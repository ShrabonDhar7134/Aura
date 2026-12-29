import { addTime, getPosition, getTimes } from 'suncalc';
import type { CityWeather } from '../data/types';

addTime(6, 'goldenAmEnd', 'goldenPmStart');

export interface Sun { altitude: number; azimuth: number }
/** Hours from the day's midnight. Null when it does not happen (high latitudes). */
export interface DayLight {
  day: number;
  dawn: number | null;
  sunrise: number | null;
  goldenAmEnd: number | null;
  noon: number;
  goldenPmStart: number | null;
  sunset: number | null;
  dusk: number | null;
}
type Place = Pick<CityWeather, 'city' | 'dayStart' | 'utcOffsetSec'>;

export const epochAt = (w: Place, h: number) => w.dayStart + h * 3_600_000;

export const sunAt = (w: Place, h: number): Sun => getPosition(new Date(epochAt(w, h)), w.city.lat, w.city.lon);

const memo = new WeakMap<object, Map<string, DayLight>>();

/** Sun times for day 0, 1 or 2, in absolute hours (day 1 sunrise is about 30). */
export function dayLight(w: Place, day: number): DayLight {
  let m = memo.get(w.city);
  if (!m) memo.set(w.city, (m = new Map()));
  const key = `${w.dayStart}:${day}`;
  const hit = m.get(key);
  if (hit) return hit;
  const t = getTimes(new Date(epochAt(w, day * 24 + 12)), w.city.lat, w.city.lon, 0, w.utcOffsetSec / 60);
  const hr = (d: unknown) => (d instanceof Date && !Number.isNaN(+d) ? (+d - w.dayStart) / 3_600_000 : null);
  const out: DayLight = {
    day, dawn: hr(t.dawn), sunrise: hr(t.sunrise), goldenAmEnd: hr(t.goldenAmEnd), noon: hr(t.solarNoon) ?? day * 24 + 12,
    goldenPmStart: hr(t.goldenPmStart), sunset: hr(t.sunset), dusk: hr(t.dusk),
  };
  m.set(key, out);
  return out;
}

export type LightName = 'golden' | 'blue';
export interface LightSpell { name: LightName; from: number; to: number; half: 'morning' | 'evening' }

/** Blue hour here means civil twilight: dawn to sunrise, and sunset to dusk. */
export function lightSpells(w: Place, days = 3): LightSpell[] {
  const out: LightSpell[] = [];
  for (let d = 0; d < days; d++) {
    const L = dayLight(w, d);
    const add = (name: LightName, from: number | null, to: number | null, half: LightSpell['half']) => {
      if (from !== null && to !== null && to > from) out.push({ name, from, to, half });
    };
    add('blue', L.dawn, L.sunrise, 'morning');
    add('golden', L.sunrise, L.goldenAmEnd, 'morning');
    add('golden', L.goldenPmStart, L.sunset, 'evening');
    add('blue', L.sunset, L.dusk, 'evening');
  }
  return out.sort((a, b) => a.from - b.from);
}
