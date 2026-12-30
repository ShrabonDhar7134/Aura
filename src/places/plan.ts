import type { CityWeather } from '../data/types';
import { clockMinute, compass, HEAT, lightSpells, PROFILES, rank, scoreAll, sunAt, UV, windows, type ProfileId, type Sens, type Window } from '../engine';
import { rulesFor } from '../engine/headline';
import { walkable } from './geo';
import { INSIDE, MASK, TASTES, type By, type Kit } from './places.config';
import { called, crowd, kindWord, type Crowd, type Near, type Pick, type Place } from './pick';
import type { Kind } from './tiles';

/** Straight line to street distance, and speeds in km/h. Used only until the real route arrives. */
const BEND = 1.3;
const PACE: Record<By, number> = { foot: 4.7, bike: 14, car: 20 };
export const guessMinutes = (m: number, by: By) => Math.max(1, Math.round(((m * BEND) / 1000 / PACE[by]) * 60));
export const BY_WORD: Record<By, string> = { foot: 'on foot', bike: 'by bicycle', car: 'by road' };

export interface Shop { name: string; kind: Kind; m: number; near: Near['poi'] }
export interface Carry { what: string; why: string; shops: Shop[] }
export interface Beat { at: number; title: string; text: string; tone: 'go' | 'there' | 'after' }
export interface Plan {
  window: Window; leave: number; arrive: number; done: number; back: number; minutes: number;
  crowd: Crowd; /** Calmer hour with a similar score, if waiting would help. */ calmer: { hour: number; crowd: Crowd } | null;
  carry: Carry[]; beats: Beat[]; after: { text: string; shops: Shop[] }[]; light: string | null;
}

export const shopsFor = (x: Place, kinds: Kind[], count = 2): Shop[] => kinds.flatMap((k) => (x.near[k] ?? []).filter((n) => n.poi.name || k === 'water' || k === 'toilets').slice(0, 2).map((n) => ({ name: n.poi.name ?? kindWord(k), kind: k, m: n.m, near: n.poi }))).sort((a, b) => a.m - b.m).filter((s, i, l) => l.findIndex((o) => o.name === s.name) === i).slice(0, count);

/** The best hours for this person, already used by the headline, so the two always agree. */
export function bestWindow(w: CityWeather, profile: ProfileId, now: number, sens?: Sens, minutes?: number, travelMin = 0): Window | null {
  const p = PROFILES[profile];
  return rank(windows(scoreAll(w, rulesFor(profile, sens)), minutes ?? p.duration, Math.ceil(now + travelMin / 60 - 0.05), Math.ceil(now) + 25, p.range))[0] ?? null;
}

const isOn = (k: Kit['when'], c: Record<NonNullable<Kit['when']>, boolean>) => !k || c[k];

export function makePlan(w: CityWeather, profile: ProfileId, x: Pick, win: Window, travelMin: number): Plan {
  const t = TASTES[profile], roof = INSIDE[x.kind], steps = roof ?? t.there, h = Math.floor(win.start), part = w.hours.slice(h, Math.ceil(win.end) + 1), most = (k: 'feels' | 'uv' | 'rain' | 'rainChance' | 'aqi') => Math.max(-99, ...part.map((y) => y[k] ?? -99));
  const wet = most('rain') >= 0.2 || most('rainChance') >= 40, dark = sunAt(w, win.start).altitude < 0 || sunAt(w, win.end).altitude < 0;
  const next = w.hours.slice(h, h + 24), dryDay = next.every((y) => (y.rain ?? 0) < 0.2);
  const on = { hot: most('feels') >= HEAT.caution, sun: most('uv') >= UV.protect, wet, dark, air: most('aqi') > 100, dry: dryDay && most('feels') < HEAT.caution };
  if (profile === 'gardener') on.dry = dryDay;
  const day = new Date((w.dayStart / 1000 + w.utcOffsetSec + win.start * 3600) * 1000).getUTCDay();
  const mins = (win.end - win.start) * 60, arrive = win.start, leave = arrive - travelMin / 60, done = win.end, back = done + travelMin / 60;
  const busy = crowd(x, arrive, day, win.score);
  let calmer: Plan['calmer'] = null;
  if (busy.level === 2) for (const o of [1, 2, 3]) { const hr = h + o, y = win.hours.at(-1)!; if (calmer || !w.hours[hr] || y.score === null) continue; const c = crowd(x, hr, day, win.score); if (c.level < 2) calmer = { hour: hr, crowd: c }; }
  const air = on.air && !t.carry.some((k) => k.when === 'air') ? [MASK] : [];
  const carry = [...air, ...t.carry].filter((k) => isOn(k.when, on)).map((k) => ({ what: k.what, why: k.why, shops: shopsFor(x, k.shops) }));
  const after = t.after.map((a) => ({ text: a.text, shops: shopsFor(x, a.shops) }));
  const put = (s: string) => s.replaceAll('{place}', called(x.name));
  const gap = mins / 60 / steps.length;
  const beats: Beat[] = [
    { at: leave, title: 'Set off', text: `${travelMin} min ${BY_WORD[t.by]}. ${carry[0] ? `With you: ${carry[0].what.charAt(0).toLowerCase()}${carry[0].what.slice(1)}.` : ''}`.trim(), tone: 'go' },
    ...steps.map((s, i): Beat => ({ at: arrive + i * gap, title: i === 0 ? 'Arrive' : clockMinute(arrive + i * gap), text: put(s), tone: 'there' })),
    ...after.map((a, i): Beat => ({ at: done + i * 0.12, title: i === 0 ? 'Afterwards' : 'Then', text: `${a.text}${a.shops[0] ? ` (${a.shops[0].name}, ${a.shops[0].m < 95 ? 'right there' : walkable(a.shops[0].m)})` : ''}.`, tone: 'after' })),
  ];
  let light: string | null = null;
  if (profile === 'photographer') {
    const spell = lightSpells(w).find((s) => s.to > arrive && s.from < done + 1), sun = sunAt(w, spell ? (spell.from + spell.to) / 2 : arrive), dir = compass(sun.azimuth);
    light = `${spell ? `${spell.name === 'golden' ? 'Golden' : 'Blue'} light from ${clockMinute(spell.from)} to ${clockMinute(spell.to)}. ` : ''}The sun is towards the ${dir}, so stand with it behind you to light ${called(x.name)}, or face it for a silhouette.`;
  }
  return { window: win, leave, arrive, done, back, minutes: mins, crowd: busy, calmer, carry, beats, after, light };
}

/** Links that open other maps at the same spot. They are the honest way to see live crowds and street photos. */
export const links = (x: { lat: number; lon: number; name: string }, by: By) => {
  const at = `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`;
  return {
    directions: `https://www.google.com/maps/dir/?api=1&destination=${at}&travelmode=${{ foot: 'walking', bike: 'bicycling', car: 'driving' }[by]}`,
    busy: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${x.name} ${at}`)}`,
    street: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${at}`,
    earth: `https://earth.google.com/web/@${at},60a,700d,35y,0h,60t,0r`,
    osm: `https://www.openstreetmap.org/?mlat=${x.lat.toFixed(5)}&mlon=${x.lon.toFixed(5)}#map=17/${x.lat.toFixed(5)}/${x.lon.toFixed(5)}`,
  };
};
