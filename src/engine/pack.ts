import type { CityWeather } from '../data/types';
import { HEAT, RAIN, UV } from './profiles.config';
import { clockHour } from './time';
import { deg, type Units } from './units';

export type PackId = 'water' | 'umbrella' | 'sunscreen' | 'sunglasses' | 'layer';
export interface PackItem { id: PackId; name: string; need: boolean; why: string }

/** Looks at the next 12 hours from the chosen time. */
export function pack(w: CityWeather, at: number, u: Units): PackItem[] {
  const part = w.hours.slice(Math.max(0, Math.floor(at)), Math.floor(at) + 12);
  const max = (k: 'feels' | 'uv' | 'rain' | 'rainChance') => part.reduce<{ v: number; h: number } | null>((m, x) => (x[k] !== null && (!m || x[k] > m.v) ? { v: x[k], h: x.h } : m), null);
  const [heat, uv, rain, chance] = [max('feels'), max('uv'), max('rain'), max('rainChance')];
  const wetAt = part.find((x) => (x.rain ?? 0) >= RAIN.wet);
  const cold = part.reduce<number | null>((m, x) => (x.feels !== null && (m === null || x.feels < m) ? x.feels : m), null);
  const bright = part.some((x) => (x.uv ?? 0) >= UV.protect && (x.cloud ?? 0) < 70);
  const item = (id: PackId, name: string, known: boolean, need: boolean, yes: string, no: string): PackItem => ({ id, name, need: known && need, why: !known ? 'No forecast for this' : need ? yes : no });
  return [
    item('water', 'Water', !!heat, (heat?.v ?? 0) >= HEAT.caution, `Feels like ${deg(heat?.v ?? 0, u)} at ${clockHour(heat?.h ?? 0)}`, 'Mild enough to skip'),
    item('umbrella', 'Umbrella', !!rain || !!chance, !!wetAt || (chance?.v ?? 0) >= 50, wetAt ? `Rain from ${clockHour(wetAt.h)}` : `${Math.round(chance?.v ?? 0)}% chance of rain`, 'Looks dry'),
    item('sunscreen', 'Sunscreen', !!uv, (uv?.v ?? 0) >= UV.protect, `UV ${Math.round(uv?.v ?? 0)} at ${clockHour(uv?.h ?? 0)}`, 'UV stays low'),
    item('sunglasses', 'Sunglasses', !!uv, bright, 'Bright, open sky', 'Not bright enough'),
    item('layer', 'Warm layer', cold !== null, (cold ?? 99) < 16, `Drops to ${deg(cold ?? 0, u)}`, 'Warm enough without'),
  ];
}
