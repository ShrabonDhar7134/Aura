import type { CityWeather, Hour } from '../data/types';
import { aqiBand } from './aqi';
import { HEAT, RAIN, SIGHT, UV, WIND } from './profiles.config';
import { clockHour } from './time';
import { deg, km, speed, type Units } from './units';

export type AlertKind = 'heat' | 'uv' | 'wind' | 'rain' | 'air' | 'sight';
export type AlertWhen = 'now' | 'today' | 'tomorrow';
export interface Alert {
  id: string;
  kind: AlertKind;
  /** 1 notice, 2 strong, 3 severe. Shown as text and shape as well as colour. */
  level: 1 | 2 | 3;
  when: AlertWhen;
  title: string;
  body: string;
  from: number;
  to: number;
  peakAt: number;
}

interface Rule { kind: AlertKind; read: (x: Hour) => number | null; steps: [number, number, number]; low?: boolean; title: [string, string, string]; body: (v: number, t: string, u: Units) => string }

const RULES: Rule[] = [
  { kind: 'heat', read: (x) => x.feels, steps: [HEAT.extreme, HEAT.danger, HEAT.severe], title: ['Heavy heat', 'Dangerous heat', 'Extreme heat'], body: (v, t, u) => `Feels like ${deg(v, u)} around ${t}. Shade, water and slower plans help.` },
  { kind: 'uv', read: (x) => x.uv, steps: [UV.high, UV.veryHigh, UV.severe], title: ['High UV', 'Very high UV', 'Extreme UV'], body: (v, t) => `UV reaches ${Math.round(v)} around ${t}. Cover up or find shade.` },
  { kind: 'wind', read: (x) => x.gust, steps: [WIND.gustAlert, WIND.gale, 90], title: ['Strong gusts', 'Gale-force gusts', 'Violent gusts'], body: (v, t, u) => `Gusts near ${speed(v, u)} around ${t}. Loose things will move.` },
  { kind: 'rain', read: (x) => ((x.code ?? 0) >= 95 ? 99 : x.rain), steps: [RAIN.steady, RAIN.heavy, 50], title: ['Steady rain', 'Heavy rain', 'Thunderstorms'], body: (v, t) => (v >= 99 ? `Thunderstorms are possible around ${t}. Check official warnings.` : `About ${v} mm an hour around ${t}. Roads may hold water.`) },
  { kind: 'air', read: (x) => x.aqi, steps: [101, 151, 201], title: ['Air is hard on sensitive lungs', 'Unhealthy air', 'Very unhealthy air'], body: (v) => `US AQI near ${Math.round(v)}: ${aqiBand(v).name.toLowerCase()}. A modelled estimate.` },
  { kind: 'sight', read: (x) => x.visibility, steps: [SIGHT.fog * 2, SIGHT.fog, 200], low: true, title: ['Low visibility', 'Fog or thick haze', 'Dense fog'], body: (v, t) => `You may see only ${km(v)} around ${t}. Leave extra time.` },
];

/** Notices AURA works out from the forecast. These are not official warnings. */
export function alerts(w: CityWeather, now: number, u: Units): Alert[] {
  const out: Alert[] = [];
  const first = Math.floor(now);
  const midnight = (Math.floor(now / 24) + 1) * 24;
  for (const r of RULES) {
    const past = (v: number | null, step: number) => v !== null && (r.low ? v < step : v >= step);
    for (let h = first; h < Math.min(w.hours.length, midnight + 24); h++) {
      const start = h;
      // Notices split at midnight so "tomorrow" is always about tomorrow.
      const stop = h < midnight ? midnight : midnight + 24;
      let peak: { h: number; v: number } | null = null;
      while (h < stop && h < w.hours.length && past(r.read(w.hours[h]!), r.steps[0])) {
        const v = r.read(w.hours[h]!)!;
        if (!peak || (r.low ? v < peak.v : v > peak.v)) peak = { h, v };
        h++;
      }
      if (!peak) continue;
      const level = past(peak.v, r.steps[2]) ? 3 : past(peak.v, r.steps[1]) ? 2 : 1;
      out.push({
        id: `${r.kind}-${start}`, kind: r.kind, level, when: start === first ? 'now' : start < midnight ? 'today' : 'tomorrow',
        title: r.title[level - 1]!, body: r.body(peak.v, clockHour(peak.h), u), from: start, to: h, peakAt: peak.h,
      });
      h--;
    }
  }
  return out.sort((a, b) => b.level - a.level || a.from - b.from);
}
