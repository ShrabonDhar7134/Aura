import type { CityWeather, Hour, Maybe } from '../data/types';
import { aqiBand, pm25ToAqi } from './aqi';
import { lightSpells, sunAt } from './light';
import { CURVES, FAIR, GOOD, HARD, HEAT, RAIN, SENSITIVITY, UV, WIND, type FactorId, type Sens, type Weights } from './profiles.config';

export interface Factor {
  id: FactorId;
  /** 0 (no trouble) to 100 (as bad as it gets). */
  penalty: number;
  /** Penalty after profile weight and sensitivity. */
  cost: number;
  /** Plain-language reason, readable on its own. */
  reason: string;
  cold?: boolean;
}
export type Verdict = 'good' | 'fair' | 'hard' | 'avoid';
export interface Scored {
  h: number;
  score: number | null;
  verdict: Verdict | null;
  factors: Factor[];
  /** What held the score down, when a severe condition did. */
  cap: { by: FactorId; max: number; reason: string } | null;
  missing: FactorId[];
}
export interface ScoreRules { weights: Weights; airCaps: [number, number][]; beauty?: boolean; sens?: Sens }

export function curve(points: [number, number][], v: number): number {
  const first = points[0]!;
  if (v <= first[0]) return first[1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    if (v <= x1) return y0 + ((v - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1]![1];
}

export const verdictOf = (s: number): Verdict => (s >= GOOD ? 'good' : s >= FAIR ? 'fair' : s >= HARD ? 'hard' : 'avoid');

const heatWord = (f: number) =>
  f >= HEAT.severe ? 'Extreme heat' : f >= HEAT.danger ? 'Dangerous heat' : f >= HEAT.extreme ? 'Heavy heat' : f >= HEAT.caution ? 'Warm' : f >= 12 ? 'Comfortable' : f >= 5 ? 'Cool' : 'Cold';

/** Hourly particles decide between hours; the official 24-hour index decides how bad the day is. */
export function airPenalty(x: Pick<Hour, 'aqi' | 'pm25'>): number | null {
  const slow = x.aqi === null ? null : curve(CURVES.air, x.aqi);
  const fast = x.pm25 === null ? null : curve(CURVES.air, pm25ToAqi(x.pm25));
  return slow === null ? fast : fast === null ? slow : (slow + fast) / 2;
}

function lightPenalty(w: CityWeather, x: Hour, beauty: boolean): { penalty: number; reason: string } {
  const alts = [0.1, 0.5, 0.9].map((d) => sunAt(w, x.h + d).altitude);
  const best = Math.max(...alts);
  if (!beauty) {
    return best < -6 ? { penalty: 100, reason: 'It is dark.' } : best < 0 ? { penalty: 35, reason: 'Only twilight.' } : { penalty: 0, reason: 'Daylight.' };
  }
  const spell = lightSpells(w).find((s) => Math.min(s.to, x.h + 1) - Math.max(s.from, x.h) > 0.12);
  const flat = x.cloud !== null && x.cloud > 80;
  if (spell) return { penalty: (spell.name === 'golden' ? 0 : 12) + (flat ? 45 : 0), reason: flat ? `Cloud will hide most of the ${spell.name} light.` : `${spell.name === 'golden' ? 'Golden' : 'Blue'} hour.` };
  if (best < -6) return { penalty: 80, reason: 'Night sky only.' };
  if (flat) return { penalty: 45, reason: 'Soft, even light from cloud.' };
  return best > 35 ? { penalty: 75, reason: 'High sun, hard shadows.' } : { penalty: 42, reason: 'Clear daylight, lower sun.' };
}

export function scoreHour(w: CityWeather, x: Hour, rules: ScoreRules): Scored {
  const { weights, sens = {} } = rules;
  const factors: Factor[] = [];
  const missing: FactorId[] = [];
  const put = (id: FactorId, penalty: number | null, reason: string, cold = false) => {
    if (weights[id] === 0) return;
    if (penalty === null) return void missing.push(id);
    const cost = penalty * weights[id] * SENSITIVITY[sens[id] ?? 0].factor;
    factors.push({ id, penalty, cost, reason, ...(cold && { cold }) });
  };
  const via = (v: Maybe, f: (n: number) => number) => (v === null ? null : f(v));

  put('heat', via(x.feels, (v) => curve(CURVES.heat, v)), `${heatWord(x.feels ?? 20)}.`, (x.feels ?? 20) < 12);
  put('air', airPenalty(x), x.aqi === null ? 'Hourly particles only.' : `US AQI is ${aqiBand(x.aqi).name.toLowerCase()}.`);
  put('uv', via(x.uv, (v) => curve(CURVES.uv, v)), (x.uv ?? 0) >= UV.veryHigh ? 'Very strong sun.' : (x.uv ?? 0) >= UV.protect ? 'Sun strong enough to need cover.' : 'Weak sun.');
  const rainP = x.rain === null && x.rainChance === null ? null : Math.max(x.rain === null ? 0 : curve(CURVES.rain, x.rain), x.rainChance === null ? 0 : curve(CURVES.chance, x.rainChance));
  put('rain', rainP, (x.rain ?? 0) >= RAIN.heavy ? 'Heavy rain.' : (x.rain ?? 0) >= RAIN.wet ? 'Rain.' : (x.rainChance ?? 0) >= 40 ? 'Rain is possible.' : 'Dry.');
  const push = x.wind === null ? null : Math.max(x.wind, (x.gust ?? 0) * 0.7);
  put('wind', via(push, (v) => curve(CURVES.wind, v)), (push ?? 0) >= WIND.strong ? 'Strong wind.' : (push ?? 0) >= WIND.breezy ? 'Breezy.' : 'Light wind.');
  const L = lightPenalty(w, x, rules.beauty ?? false);
  put('light', L.penalty, L.reason);
  put('sight', via(x.visibility, (v) => curve(CURVES.sight, v)), (x.visibility ?? 1e4) < 1000 ? 'Fog or thick haze.' : (x.visibility ?? 1e4) < 4000 ? 'Murky distance.' : 'Clear distance.');

  factors.sort((a, b) => b.cost - a.cost);
  // Without the temperature an hour cannot be judged. Leaving it out would make a hot hour look easy.
  if (weights.heat > 0 && x.feels === null) return { h: x.h, score: null, verdict: null, factors, cap: null, missing };

  let cap: Scored['cap'] = null;
  const limit = (hit: boolean, by: FactorId, max: number, reason: string) => {
    if (hit && (!cap || max < cap.max)) cap = { by, max, reason };
  };
  if (!rules.beauty) {
    limit((x.feels ?? 0) >= HEAT.danger, 'heat', 34, 'Heat this strong limits the score whatever else is good.');
    limit((x.feels ?? 0) >= HEAT.severe, 'heat', 8, 'Extreme heat limits the score whatever else is good.');
    limit((x.feels ?? 20) <= -15, 'heat', 20, 'Extreme cold limits the score.');
  }
  limit((x.code ?? 0) >= 95, 'rain', 8, 'Thunderstorms limit the score.');
  limit((x.rain ?? 0) >= RAIN.heavy, 'rain', 30, 'Heavy rain limits the score.');
  limit((x.gust ?? 0) >= WIND.gale, 'wind', 22, 'Gale-force gusts limit the score.');
  if (x.aqi !== null) for (const [over, max] of rules.airCaps) limit(x.aqi > over, 'air', max, `US AQI above ${over} limits the score.`);

  const raw = 100 - factors.reduce((s, f) => s + f.cost, 0);
  const done = cap as Scored['cap'];
  const score = Math.round(Math.max(0, Math.min(raw, done?.max ?? 100)));
  return { h: x.h, score, verdict: verdictOf(score), factors, cap: done, missing };
}

export const scoreAll = (w: CityWeather, rules: ScoreRules): Scored[] => w.hours.map((x) => scoreHour(w, x, rules));

/** The factor most responsible for a poor hour: the cap if there is one, else the biggest cost. */
export const culprit = (s: Scored): Factor | null => (s.cap ? s.factors.find((f) => f.id === s.cap!.by) : undefined) ?? s.factors[0] ?? null;
