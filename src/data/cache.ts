import { readJson, removeKey, writeJson } from './storage';
import type { CityWeather } from './types';

const INDEX = 'aura.wx.index';
const key = (id: string) => `aura.wx2.${id}`;
export const FRESH_MS = 30 * 60_000;
const KEEP = 8;

/** Moves day one to today, so a forecast saved yesterday still lines up with the clock. */
export function rebase(w: CityWeather, now: number): CityWeather | null {
  const shift = Math.floor((now - w.dayStart) / 86_400_000);
  if (shift <= 0) return w;
  const hours = w.hours.slice(shift * 24).map((x, i) => ({ ...x, h: i }));
  const nowH = (now - w.dayStart) / 3_600_000 - shift * 24;
  if (hours.length - nowH < 6) return null;
  return { ...w, hours, dayStart: w.dayStart + shift * 86_400_000 };
}

function isWeather(v: unknown): v is CityWeather {
  const w = v as CityWeather | null;
  return !!w && typeof w === 'object' && Array.isArray(w.hours) && typeof w.dayStart === 'number' && typeof w.fetchedAt === 'number' && !!w.city;
}

export function readCache(id: string, now = Date.now()): { weather: CityWeather; fresh: boolean } | null {
  const v = readJson(key(id));
  if (!isWeather(v)) return null;
  const w = rebase(v, now);
  return w && { weather: { ...w, source: 'cache' }, fresh: now - w.fetchedAt < FRESH_MS };
}

export function writeCache(w: CityWeather): void {
  writeJson(key(w.city.id), w);
  const raw = readJson(INDEX);
  const ids = [w.city.id, ...(Array.isArray(raw) ? raw.map(String) : []).filter((x) => x !== w.city.id)];
  ids.slice(KEEP).forEach((x) => removeKey(key(x)));
  writeJson(INDEX, ids.slice(0, KEEP));
}
