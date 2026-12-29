import type { Hour, Maybe } from '../data/types';

/** US EPA PM2.5 breakpoints (2024 revision): [top of band in µg/m³, top of band in AQI]. */
const PM25: [number, number][] = [[0, 0], [9, 50], [35.4, 100], [55.4, 150], [125.4, 200], [225.4, 300], [325.4, 500]];

export function pm25ToAqi(pm: number): number {
  for (let i = 1; i < PM25.length; i++) {
    const [lo, a] = PM25[i - 1]!;
    const [hi, b] = PM25[i]!;
    if (pm <= hi) return Math.round(a + ((Math.max(pm, lo) - lo) / (hi - lo)) * (b - a));
  }
  return 500;
}

/** Particle AQI from the mean of up to 24 preceding hours, as the US index does. */
export function averagedAqi(hours: Hour[], h: number): Maybe {
  // Day one has no history, so the first day averages its own 24 hours.
  const from = Math.max(0, h - 23);
  const part = hours.slice(from, Math.max(h + 1, from + 24)).map((x) => x.pm25).filter((x): x is number => x !== null);
  return part.length < 12 ? null : pm25ToAqi(part.reduce((s, x) => s + x, 0) / part.length);
}

export interface AqiBand { max: number; name: string; short: string; level: 0 | 1 | 2 | 3 | 4 | 5 }

export const AQI_BANDS: AqiBand[] = [
  { max: 50, name: 'Good', short: 'good', level: 0 },
  { max: 100, name: 'Moderate', short: 'moderate', level: 1 },
  { max: 150, name: 'Unhealthy for sensitive groups', short: 'hard on sensitive lungs', level: 2 },
  { max: 200, name: 'Unhealthy', short: 'unhealthy', level: 3 },
  { max: 300, name: 'Very unhealthy', short: 'very unhealthy', level: 4 },
  { max: Infinity, name: 'Hazardous', short: 'hazardous', level: 5 },
];

export const aqiBand = (aqi: number): AqiBand => AQI_BANDS.find((b) => aqi <= b.max)!;
