import { readJson, writeJson } from './storage';

export const FEELINGS = ['lovely', 'fine', 'hard', 'stayed in'] as const;
export type Feeling = (typeof FEELINGS)[number];
export interface Entry { id: string; day: string; city: string; words: string; top: string; horizon: string; sun: string; feel: Feeling; demo: boolean }

const KEY = 'aura.journal';
const HEX = /^#[0-9a-f]{6}$/i;
const good = (e: unknown): e is Entry => {
  if (typeof e !== 'object' || e === null) return false;
  const x = e as Record<string, unknown>;
  return ['id', 'day', 'city', 'words'].every((k) => typeof x[k] === 'string') && ['top', 'horizon', 'sun'].every((k) => HEX.test(String(x[k]))) && FEELINGS.includes(x.feel as Feeling) && typeof x.demo === 'boolean';
};
export function readJournal(): Entry[] { const v = readJson(KEY); return Array.isArray(v) ? v.filter(good) : []; }
/** One sky a day per city: saving again replaces that day's entry. */
export function addEntry(list: Entry[], e: Entry): Entry[] { const next = [e, ...list.filter((x) => x.id !== e.id)].slice(0, 366); writeJson(KEY, next); return next; }
export function removeEntry(list: Entry[], id: string): Entry[] { const next = list.filter((x) => x.id !== id); writeJson(KEY, next); return next; }
