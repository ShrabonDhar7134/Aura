import type { CityWeather, Hour, Maybe } from '../data/types';
import { dayLight, sunAt } from './light';
import { clockHour, clockMinute, dayName } from './time';
import { deg, speed, type Units } from './units';

/** Everyday questions. The rules are common sense written down, not science, and each answer shows its reason. */
export const ASKS = ['umbrella', 'laundry', 'windows', 'picnic', 'kite', 'jacket', 'plants', 'car', 'sunset', 'stars', 'sleep', 'icecream'] as const;
export type AskId = (typeof ASKS)[number];
export type Say = 'Yes' | 'Maybe' | 'No' | 'Unknown';
export interface Answer { id: AskId; say: Say; why: string; /** An hour worth seeing. */ at: number | null }
export const QUESTIONS: Record<AskId, string> = {
  umbrella: 'Do I need an umbrella?', laundry: 'Will the laundry dry?', windows: 'Can I open the windows?', picnic: 'Is it picnic weather?', kite: 'Can I fly a kite?', jacket: 'Do I need a jacket?',
  plants: 'Should I water the plants?', car: 'Is it worth washing the car?', sunset: 'Will the sunset be good?', stars: 'Can I see the stars?', sleep: 'Will it be cool enough to sleep?', icecream: 'Is it ice cream weather?',
};

type Test = (x: Hour) => boolean | null;
const all = (...v: (Maybe | undefined)[]) => v.every((x) => x !== null && x !== undefined);

/** First run of `n` hours, from `from`, where every hour passes. Hours without data never pass. */
function run(w: CityWeather, from: number, to: number, n: number, ok: Test): number | null {
  for (let h = Math.max(0, Math.floor(from)); h + n <= Math.min(to, w.hours.length); h++) if (w.hours.slice(h, h + n).every((x) => ok(x) === true)) return h;
  return null;
}
const when = (h: number, now: number) => (Math.floor(h) <= Math.floor(now) ? 'now' : `at ${clockHour(h)}${Math.floor(h / 24) > Math.floor(now / 24) ? ` ${dayName(h, now)}` : ''}`);

export function ask(id: AskId, w: CityWeather, now: number, u: Units): Answer {
  const at0 = Math.min(w.hours.length - 1, Math.max(0, Math.floor(now)));
  const x = w.hours[at0]!;
  const say = (s: Say, why: string, at: number | null = null): Answer => ({ id, say: s, why, at });
  const next = (n: number) => w.hours.slice(at0, at0 + n);
  const unknown = say('Unknown', 'The forecast is missing what this needs.');
  const up = (h: number) => sunAt(w, h + 0.5).altitude > 2;
  /** Yes now, yes later today or tomorrow, or no. */
  const window = (n: number, ok: Test, good: (h: number) => string, bad: string, to = now + 30) => {
    const h = run(w, now, to, n, ok);
    return h === null ? say('No', bad) : h <= at0 ? say('Yes', good(h), null) : say('Maybe', `Not yet. ${good(h)}`, h);
  };
  const dry = (h: Hour) => (h.rain === null ? null : h.rain < 0.1 && (h.rainChance ?? 0) < 45);

  switch (id) {
    case 'umbrella': {
      const d = next(12).filter((h) => h.rain !== null || h.rainChance !== null);
      if (!d.length) return unknown;
      const wet = d.find((h) => (h.rain ?? 0) >= 0.2);
      if (wet) return (wet.gust ?? 0) > 50 ? say('Maybe', `Rain ${when(wet.h, now)}, but gusts near ${speed(wet.gust!, u)}. A coat may do better.`, wet.h) : say('Yes', `Rain ${when(wet.h, now)}.`, wet.h);
      const top = d.reduce((a, b) => ((b.rainChance ?? 0) > (a.rainChance ?? 0) ? b : a));
      return (top.rainChance ?? 0) >= 40 ? say('Maybe', `${Math.round(top.rainChance!)}% chance ${when(top.h, now)}.`, top.h) : say('No', 'The next 12 hours look dry.');
    }
    case 'laundry':
      if (!all(x.rain, x.humidity)) return unknown;
      return window(3, (h) => dry(h) && up(h.h) && (h.humidity ?? 100) < 78, (h) => `Three dry hours start ${when(h, now)}.`, 'No dry, bright three hours in sight.');
    case 'windows':
      if (!all(x.temp, x.pm25)) return unknown;
      return window(1, (h) => all(h.temp, h.pm25) && dry(h) && h.temp! >= 15 && h.temp! <= 28 && h.pm25! <= 35 && (h.wind ?? 0) < 35, (h) => `${deg(w.hours[h]!.temp!, u)} and moderate air or better ${when(h, now)}.`,
        x.pm25! > 35 ? 'Fine particles stay high. Keep them shut.' : (x.temp ?? 0) > 28 ? 'It stays warmer outside than you would like.' : 'Too cold, wet or windy for now.');
    case 'picnic':
      if (!all(x.feels, x.rain)) return unknown;
      return window(2, (h) => all(h.feels) && dry(h) && up(h.h) && h.feels! >= 17 && h.feels! <= 31 && (h.uv ?? 0) < 8 && (h.wind ?? 0) < 28 && (h.aqi ?? 0) <= 100, (h) => `Two easy hours start ${when(h, now)}.`, 'No comfortable two hours soon.');
    case 'kite':
      if (!all(x.wind, x.rain)) return unknown;
      return window(1, (h) => all(h.wind) && dry(h) && up(h.h) && h.wind! >= 12 && h.wind! <= 32 && (h.gust ?? 0) < 50 && (h.code ?? 0) < 95, (h) => `${speed(w.hours[h]!.wind!, u)} ${when(h, now)}. Keep away from power lines.`, 'Not enough steady, dry wind by daylight.');
    case 'jacket': {
      const d = next(12).filter((h) => h.feels !== null);
      if (!d.length) return unknown;
      const low = d.reduce((a, b) => (b.feels! < a.feels! ? b : a));
      const why = `The coolest it feels is ${deg(low.feels!, u)} ${when(low.h, now)}.`;
      return say(low.feels! < 14 ? 'Yes' : low.feels! < 19 ? 'Maybe' : 'No', why, low.h > at0 && low.feels! < 19 ? low.h : null);
    }
    case 'plants': {
      const d = next(24);
      if (d.every((h) => h.rain === null)) return unknown;
      const mm = d.reduce((s, h) => s + (h.rain ?? 0), 0);
      if (mm >= 4) return say('No', `About ${Math.round(mm)} mm of rain is coming within a day.`);
      const h = run(w, now, now + 24, 1, (y) => { const a = sunAt(w, y.h + 0.5).altitude; return a > -6 && a < 14; });
      return h === null ? say('Yes', 'Little rain is coming.') : say(h <= at0 ? 'Yes' : 'Maybe', `Little rain is coming. Low sun is best: ${when(h, now)}.`, h <= at0 ? null : h);
    }
    case 'car': {
      const d = next(36);
      if (d.every((h) => h.rain === null)) return unknown;
      const wet = d.find((h) => (h.rain ?? 0) >= 0.2);
      return wet ? say('No', `Rain ${when(wet.h, now)} would undo it.`, wet.h) : say('Yes', `Nothing wet in the next ${d.length} hours.`);
    }
    case 'sunset': {
      const s = [0, 1, 2].map((d) => dayLight(w, d).sunset).find((t): t is number => t !== null && t > now);
      const y = s === undefined ? undefined : w.hours[Math.floor(s)];
      if (s === undefined) return say('No', 'The sun does not set here in the days AURA can see.');
      if (!y || y.cloud === null) return unknown;
      const t = `${clockMinute(s)} ${dayName(s, now)}`;
      if ((y.rain ?? 0) >= 0.2) return say('No', `Rain is due at ${t}.`, s);
      return y.cloud > 85 ? say('No', `${Math.round(y.cloud)}% cloud at ${t}.`, s) : y.cloud >= 20 ? say('Yes', `Some cloud to catch the colour at ${t}.`, s) : say('Maybe', `Clean and simple at ${t}. Little cloud to colour.`, s);
    }
    case 'stars':
      if (x.cloud === null) return unknown;
      return window(1, (h) => all(h.cloud) && sunAt(w, h.h + 0.5).altitude < -12 && h.cloud! < 35 && (h.pm25 ?? 0) < 60, (h) => `Dark and ${Math.round(w.hours[h]!.cloud!)}% cloud ${when(h, now)}. City lights still hide faint ones.`, 'Cloud or haze hides them tonight.');
    case 'sleep': {
      const start = Math.floor(now / 24) * 24 + (now % 24 < 5 ? -2 : 22);
      const d = w.hours.slice(Math.max(at0, start), start + 8).filter((h) => h.feels !== null);
      if (!d.length) return unknown;
      const mean = d.reduce((s, h) => s + h.feels!, 0) / d.length;
      return say(mean <= 23 ? 'Yes' : mean <= 27 ? 'Maybe' : 'No', `The night averages a feels-like ${deg(mean, u)}.`, Math.max(at0, start) > at0 ? start : null);
    }
    case 'icecream':
      if (x.feels === null) return unknown;
      return x.feels >= 26 ? say('Yes', `It feels like ${deg(x.feels, u)}. Eat fast.`) : say('Maybe', `Only ${deg(x.feels, u)}, but nobody is checking.`);
  }
}
