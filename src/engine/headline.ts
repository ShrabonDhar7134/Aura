import type { CityWeather } from '../data/types';
import { aqiBand, pm25ToAqi } from './aqi';
import { lightSpells, sunAt } from './light';
import { FAIR, HARD, HEAT, PROFILES, RAIN, type FactorId, type ProfileId, type Sens } from './profiles.config';
import { culprit, scoreAll, type Factor, type Scored, type Verdict } from './score';
import { clockHour, clockMinute, nearHour } from './time';
import { rank, windows, type Window } from './windows';

export interface Advice {
  text: string;
  /** "plan" looks ahead from now; "moment" judges one chosen hour. */
  mode: 'plan' | 'moment';
  verdict: Verdict | null;
  /** The factors behind the sentence, most important first. */
  because: FactorId[];
  best: Window | null;
  worst: Window | null;
}
export interface AdviceInput {
  weather: CityWeather;
  profile: ProfileId;
  sens?: Sens;
  /** Commute hours, out and back. */
  trip?: [number, number];
  /** The current hour of the city's clock (absolute, fractional). */
  now: number;
  /** Set when the user has moved time by hand. */
  at?: number;
}

const ENDS: Record<FactorId, string> = {
  heat: 'The heat wins after that.', air: 'The air thickens after that.', uv: 'The sun bites after that.', rain: 'Rain comes after that.',
  wind: 'The wind rises after that.', light: 'Dark after that.', sight: 'It turns murky after that.',
};
const THEN: Record<FactorId, string> = {
  heat: 'The heat wins after.', air: 'The air thickens after.', uv: 'The sun bites after.', rain: 'Rain comes after.', wind: 'The wind rises after.', light: 'Dark after.', sight: 'Murky after.',
};
const EASES: Record<FactorId, string> = {
  heat: 'The heat eases then.', air: 'The air lightens then.', uv: 'The sun softens then.', rain: 'The rain eases then.',
  wind: 'The wind drops then.', light: 'Daylight helps then.', sight: 'The view clears then.',
};
const RULES: Record<FactorId, string> = {
  heat: 'Heat rules the day.', air: 'The air is too heavy.', uv: 'The sun is fierce.', rain: 'Rain owns the day.',
  wind: 'The wind is too strong.', light: 'Little light today.', sight: 'Too murky out there.',
};
const TOO: Record<FactorId, string> = { heat: 'Too hot', air: 'Heavy air', uv: 'Harsh sun', rain: 'Too wet', wind: 'Too windy', light: 'Too dark', sight: 'Too murky' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const too = (f: Factor | null) => (!f ? 'Rough' : f.cold ? 'Too cold' : TOO[f.id]);
const uniq = <T,>(a: T[]) => [...new Set(a)];

export function rulesFor(profile: ProfileId, sens?: Sens) {
  const p = PROFILES[profile];
  return { weights: p.weights, airCaps: p.airCaps, beauty: profile === 'photographer', ...(sens && { sens }) };
}

export function advise(input: AdviceInput): Advice & { scored: Scored[] } {
  const { weather: w, profile, now } = input;
  const p = PROFILES[profile];
  const scored = scoreAll(w, rulesFor(profile, input.sens));
  const ahead = windows(scored, p.duration, now, Math.ceil(now) + 24, p.range);
  const best = rank(ahead)[0] ?? null;
  const worst = rank(ahead).at(-1) ?? null;
  const at = input.at === undefined ? null : Math.min(scored.length - 1, Math.max(0, Math.floor(input.at)));
  const here = scored[at ?? Math.min(scored.length - 1, Math.max(0, Math.floor(now)))] ?? null;
  const say = (text: string, verdict: Verdict | null, because: FactorId[]): Advice & { scored: Scored[] } => ({
    text, verdict, mode: at === null ? 'plan' : 'moment', best, worst, scored,
    because: uniq([...because, ...(here?.factors ?? []).map((f) => f.id)]).slice(0, 3),
  });

  if (!here || here.score === null || !best) return say('No forecast here. The sky is still real.', null, []);

  if (profile === 'photographer') return photographer(input, say, at, here, scored[Math.floor(best.start)] ?? here);
  if (profile === 'commuter') return commuter(input, say, at, here, scored);
  if (profile === 'asthma') return asthma(input, say, at, here, best);

  if (at !== null) {
    const t = clockHour(at);
    const f = culprit(here);
    const why = f ? [f.id] : [];
    if (here.verdict === 'good') return say(`Good hour to ${p.verb}. Take ${t}.`, 'good', why);
    if (here.verdict === 'fair') return say(`${cap(p.verb)} at ${t}, but take it easy.`, 'fair', why);
    const better = best.score >= FAIR && best.score > here.score! + 10 && best.start !== at;
    const tail = better ? `Better at ${clockHour(best.start)}${best.start >= 24 && at < 24 ? ' tomorrow' : ''}.` : 'Rest instead.';
    return say(`${too(f)} at ${t}. ${tail}`, here.verdict, why);
  }

  // Plan: find the stretch of good hours around the best window.
  const ok = Math.max(FAIR, best.score - 14);
  const good = (h: number) => (scored[h]?.score ?? -1) >= ok && h % 24 >= p.range[0] && h % 24 < p.range[1];
  const first = Math.floor(now);

  if (best.score < FAIR) {
    const f = best.worst;
    const id = f ? [f.id] : [];
    if (best.score < HARD) return say(`Skip the ${p.skip} today. ${f?.cold ? 'The cold bites.' : f ? RULES[f.id] : 'Rest instead.'}`, 'avoid', id);
    return say(`Hard day for ${p.noun}. ${cap(nearHour(best.start, now))} is gentlest.`, 'hard', id);
  }
  if (good(first)) {
    let end = first;
    while (end < scored.length && good(end)) end++;
    const stop = scored[end];
    const f = stop && end % 24 !== p.range[1] ? culprit(stop) : null;
    if (end - now > 7 || !f) return say(`Good hours ahead. ${cap(p.verb)} when you like.`, best.verdict, []);
    return say(`${cap(p.verb)} before ${nearHour(end, now)}. ${f.cold ? 'Cold sets in after that.' : ENDS[f.id]}`, best.verdict, [f.id]);
  }
  let start = best.start;
  while (start - 1 > first && good(start - 1)) start--;
  const f = culprit(scored[start - 1] ?? here);
  // Nothing eased: the day simply had not started for this activity.
  if (start % 24 === p.range[0]) {
    let end = start;
    while (end < scored.length && good(end)) end++;
    const next = scored[end];
    const g = next ? culprit(next) : null;
    if (g && start - now <= 5 && end - start <= 7) return say(`${cap(p.verb)} between ${nearHour(start, now)} and ${nearHour(end, now)}. ${THEN[g.id]}`, best.verdict, [g.id]);
    if (start - now <= 5) return say(`Good hours ahead. ${cap(p.verb)} from ${clockHour(start)}.`, best.verdict, []);
  }
  if (Math.floor(start / 24) > Math.floor(now / 24) && start - now > 5) return say(`Not now. ${cap(p.verb)} at ${clockHour(best.start)} tomorrow.`, best.verdict, f ? [f.id] : []);
  return say(`Wait until ${clockHour(start)}. ${!f ? 'Better then.' : f.cold ? 'It warms by then.' : EASES[f.id]}`, best.verdict, f ? [f.id] : []);
}

type Say = (text: string, verdict: Verdict | null, because: FactorId[]) => Advice & { scored: Scored[] };

function asthma({ weather: w, now }: AdviceInput, say: Say, at: number | null, here: Scored, best: Window) {
  const x = w.hours[here.h]!;
  if (x.aqi === null && x.pm25 === null) return say('No air data right now. Check back soon.', null, ['heat']);
  const feels = x.feels ?? 20;
  if (at !== null) {
    const level = Math.max(aqiBand(x.pm25 === null ? x.aqi! : pm25ToAqi(x.pm25)).level, x.aqi === null ? 0 : aqiBand(x.aqi).level - 1);
    const t = clockHour(at);
    const air = level === 0 ? 'Light' : 'Fair';
    if (level < 2 && (x.code ?? 0) >= 95) return say(`Storms at ${t}. Stay in.`, 'avoid', ['rain', 'air']);
    if (level < 2 && feels >= HEAT.danger) return say(`${air} air at ${t}, but fierce heat.`, 'hard', ['heat', 'air']);
    if (level < 2 && (x.rain ?? 0) >= RAIN.steady) return say(`${air} air at ${t}, but steady rain.`, 'hard', ['rain', 'air']);
    if (level === 0) return say(`Light air at ${t}. Good hour out.`, here.verdict, ['air']);
    if (level === 1) return say(`Fair air at ${t}. Go gently.`, here.verdict, ['air']);
    if (level === 2) return say(`Heavy air at ${t}. Stay close by.`, here.verdict, ['air']);
    return say(`Very heavy air at ${t}. Stay in.`, 'avoid', ['air']);
  }
  const level = aqiBand(x.aqi ?? pm25ToAqi(x.pm25!)).level;
  if (level >= 3) return say('Keep it indoors. The air is heavy.', 'avoid', ['air']);
  if (level === 2) return say('Keep today gentle. The air is heavy.', 'hard', ['air']);
  if (feels >= HEAT.danger) return say('Gentle air, but fierce heat. Stay cool.', 'hard', ['heat', 'air']);
  if ((x.rain ?? 0) >= RAIN.steady) return say('Rain is washing the air. Stay dry.', here.verdict, ['air', 'rain']);
  if (level === 1) return say(`Fair air today. Lightest around ${nearHour(best.start, now)}.`, 'fair', ['air']);
  return say('The air is light. Go enjoy it.', best.verdict, ['air']);
}

function commuter({ weather: w, now, trip = [9, 18] }: AdviceInput, say: Say, at: number | null, here: Scored, scored: Scored[]) {
  const bad = (s: Scored | undefined): Factor | null => {
    if (!s || s.score === null) return null;
    const f = culprit(s);
    return s.score < 62 ? f : null;
  };
  const word = (f: Factor) => (f.cold ? 'Cold' : { heat: 'Hot', air: 'Heavy air', uv: 'Harsh sun', rain: 'Rain', wind: 'Strong wind', light: 'Dark', sight: 'Murky' }[f.id]);
  const care = (f: Factor) => (f.cold ? 'Layer up.' : f.id === 'heat' ? 'Carry water.' : f.id === 'air' ? 'Keep it short.' : 'Leave extra time.');
  if (at !== null) {
    const f = bad(here);
    const t = clockHour(at);
    return f ? say(`${word(f)} at ${t}. ${care(f)}`, here.verdict, [f.id]) : say(`An easy trip at ${t}.`, here.verdict, ['rain']);
  }
  const base = Math.floor(now / 24) * 24;
  const tomorrow = now > base + trip[1] + 0.5;
  const [out, back] = trip.map((h) => base + h + (tomorrow ? 24 : 0)) as [number, number];
  const pre = tomorrow ? 'Tomorrow: ' : '';
  const say2 = (s: string, v: Verdict | null, b: FactorId[]) => say(cap(pre + (pre ? s.charAt(0).toLowerCase() + s.slice(1) : s)), v, b);
  const [a, b] = [bad(scored[out]), bad(scored[back])];
  const wet = (h: number) => (w.hours[h]?.rain ?? 0) >= RAIN.wet;
  if (now > out + 0.5 && !tomorrow) {
    return b ? say(`${word(b)} on the way home at ${nearHour(back, now)}.`, scored[back]!.verdict, [b.id]) : say(`${wet(back) ? 'Light rain' : 'An easy trip'} home at ${nearHour(back, now)}.`, scored[back]?.verdict ?? null, ['rain']);
  }
  if (a && b) return say2(a.id === b.id ? `${word(a)} both ways. ${care(a)}` : `${word(a)} going. ${word(b)} coming home.`, scored[out]!.verdict, uniq([a.id, b.id]));
  if (a) return say2(`${word(a)} going out. Easier coming home.`, scored[out]!.verdict, [a.id]);
  if (b) return say2(`Easy going out. ${word(b)} coming home.`, scored[back]!.verdict, [b.id]);
  return say2(wet(out) || wet(back) ? 'Light rain. Leave as usual.' : 'Dry both ways. Leave as usual.', scored[out]?.verdict ?? null, ['rain']);
}

function photographer({ weather: w, now }: AdviceInput, say: Say, at: number | null, here: Scored, best: Scored) {
  // Good light is never worth very unhealthy air, dangerous heat or a storm.
  const judged = at === null ? best : here, f = judged.cap && (judged.score ?? 100) < HARD ? culprit(judged) : null;
  if (f) return say(at === null ? `Skip the shoot today. ${RULES[f.id]}` : `${too(f)} at ${clockHour(at)}. Rest instead.`, 'avoid', [f.id]);
  const spells = lightSpells(w);
  const t = at ?? now;
  const x = w.hours[here.h]!;
  // While dragging, the hour's own spell counts even if it starts a few minutes in.
  const live = spells.find((s) => t >= s.from - (at === null ? 0 : 0.02) && t < s.to);
  const cloudAt = (h: number) => w.hours[Math.floor(h)]?.cloud ?? 0;
  const wetAt = (h: number) => (w.hours[Math.floor(h)]?.rain ?? 0) >= RAIN.wet;
  const min = (h: number) => clockMinute(h).replace(/ [AP]M$/, '');
  if (live) {
    if (cloudAt(t) > 85) return say(`${live.name === 'golden' ? 'Golden' : 'Blue'} hour, hidden by cloud. Shoot the mood.`, 'hard', ['light', 'sight']);
    return say(`${live.name === 'golden' ? 'Golden light' : 'Blue hour'} now, until ${min(live.to)}.`, 'good', ['light', 'sight']);
  }
  if (at !== null) {
    const hr = clockHour(at);
    const alt = sunAt(w, t).altitude;
    if (wetAt(t)) return say(`Rain at ${hr}. Shoot the reflections.`, here.verdict, ['rain', 'light']);
    if (alt < -6) return say(`Dark at ${hr}. Try long exposures.`, here.verdict, ['light', 'sight']);
    if ((x.cloud ?? 0) > 80) return say(`Soft light at ${hr}. Good for faces.`, here.verdict, ['light', 'sight']);
    return alt > 35 ? say(`Hard sun at ${hr}. Look for shade.`, here.verdict, ['light', 'sight']) : say(`Clean light at ${hr}. Watch the shadows.`, here.verdict, ['light', 'sight']);
  }
  const next = spells.find((s) => s.name === 'golden' && s.from > now);
  if (!next) return say('Little sun to chase. Try the shadows.', 'hard', ['light']);
  if (cloudAt(next.from) > 85) return say(wetAt(now) ? 'Flat, wet light. Shoot the reflections.' : 'Soft, flat light today. Good for faces.', 'hard', ['light', 'rain']);
  const tomorrow = Math.floor(next.from / 24) > Math.floor(now / 24);
  return say(`Golden light starts at ${min(next.from)}${tomorrow ? ' tomorrow' : ''}.`, 'good', ['light', 'sight']);
}
