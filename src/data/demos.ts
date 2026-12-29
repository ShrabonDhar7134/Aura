import { averagedAqi } from '../engine/aqi';
import { CHENNAI } from './cities';
import type { CityWeather, Hour } from './types';

/** Hand-written, deterministic days for presentations. Always shown with a "Demo scenario" label. */
export interface Demo {
  id: string;
  name: string;
  blurb: string;
  now: number;
  date: string;
  at: (h: number) => { feels: number; temp: number; humidity: number; rain: number; chance: number; cloud: number; vis: number; wind: number; dir: number; uv: number; pm25: number };
}

const bump = (h: number, peak: number, width: number) => Math.exp(-(((h - peak) / width) ** 2));
/** 0 at the coolest hour (5 AM), 1 at the hottest (2 PM). */
const day = (h: number) => 0.5 - 0.5 * Math.cos((Math.PI * Math.min(Math.max(h - 5, 0), 9)) / 9) - (h > 14 ? 1 - Math.exp(-(((h - 14) / 5.5) ** 2)) : 0) + (h < 5 ? 0.12 - h * 0.024 : 0);

export const DEMOS: Demo[] = [
  {
    id: 'clear-dawn', name: 'Clear dawn', blurb: 'A clean January morning that warms quickly', now: 6.75, date: '2026-01-24',
    at: (h) => ({ temp: 21 + 9 * day(h), feels: 21.5 + 12.5 * day(h), humidity: 86 - 34 * day(h), rain: 0, chance: 3, cloud: 12 + 10 * bump(h, 16, 4), vis: 14000, wind: 6 + 11 * bump(h, 15, 4), dir: 75, uv: 8.2 * bump(h, 11.7, 2.7), pm25: 13 + 9 * bump(h, 20, 3) + 5 * bump(h, 8.5, 1.5) }),
  },
  {
    id: 'heatwave', name: 'Heatwave', blurb: 'Late May heat that never fully lets go', now: 13.2, date: '2026-05-24',
    at: (h) => ({ temp: 31 + 11 * day(h), feels: 35 + 13 * day(h), humidity: 66 - 34 * day(h), rain: 0, chance: 2, cloud: 6, vis: 9000, wind: 8 + 12 * bump(h, 16, 3), dir: 250, uv: 12 * bump(h, 11.9, 3), pm25: 24 + 8 * bump(h, 21, 4) }),
  },
  {
    id: 'monsoon', name: 'Monsoon', blurb: 'Rain in waves, with one dry gap', now: 9.5, date: '2026-11-04',
    at: (h) => ({ temp: 25 + 2.5 * day(h), feels: 28 + 3.5 * day(h), humidity: 93 - 6 * day(h), rain: 11 * bump(h, 9.5, 2.6) + 7 * bump(h, 20, 2) + 0.3 * bump(h, 14, 5), chance: 25 + 70 * bump(h, 9.5, 3.4) + 60 * bump(h, 20, 2.6), cloud: 96, vis: 9500 - 7200 * bump(h, 9.5, 3), wind: 21 + 14 * bump(h, 9.5, 4), dir: 55, uv: 2.4 * bump(h, 12, 2.6), pm25: 9 }),
  },
  {
    id: 'heavy-haze', name: 'Heavy haze', blurb: 'Still air holding on to smoke', now: 8.2, date: '2026-01-14',
    at: (h) => ({ temp: 22 + 7 * day(h), feels: 23 + 8 * day(h), humidity: 82 - 28 * day(h), rain: 0, chance: 1, cloud: 22, vis: 1500 + 2400 * day(h), wind: 2.5 + 4 * bump(h, 15, 3), dir: 320, uv: 4.6 * bump(h, 11.9, 2.6), pm25: 168 - 66 * day(h) + 28 * bump(h, 8, 2) }),
  },
];

const code = (rain: number, cloud: number, vis: number) => (rain > 7.6 ? 65 : rain > 2.5 ? 63 : rain > 0.2 ? 61 : vis < 1000 ? 45 : cloud > 85 ? 3 : cloud > 35 ? 2 : cloud > 15 ? 1 : 0);

const IST = 19_800;

export function demoWeather(id: string): CityWeather {
  const demo = DEMOS.find((d) => d.id === id) ?? DEMOS[0]!;
  const r = (n: number, p = 1) => Math.round(n * p) / p;
  const hours: Hour[] = Array.from({ length: 72 }, (_, h) => {
    const d = Math.floor(h / 24);
    const v = demo.at((h % 24) + 0.5);
    const wob = [0, 0.7, -0.5][d] ?? 0;
    const rain = v.rain < 0.1 ? 0 : r(v.rain, 10);
    return {
      h, temp: r(v.temp + wob, 10), feels: r(v.feels + wob, 10), humidity: r(v.humidity), rain, rainChance: r(v.chance), code: code(rain, v.cloud, v.vis),
      cloud: r(v.cloud), visibility: r(v.vis, 0.01), wind: r(v.wind, 10), windDir: demo.at(h % 24).dir, gust: r(v.wind * 1.6, 10), uv: r(v.uv, 10) < 0.1 ? 0 : r(v.uv, 10),
      aqi: null, pm25: r(v.pm25, 10), pm10: r(v.pm25 * 1.7, 10), o3: r(40 + 30 * Math.max(0, day(h % 24))), no2: 18,
    };
  });
  hours.forEach((x) => (x.aqi = averagedAqi(hours, x.h)));
  const dayStart = Date.parse(`${demo.date}T00:00:00Z`) - IST * 1000;
  return { city: CHENNAI, source: 'demo', demoId: demo.id, fetchedAt: dayStart, dayStart, utcOffsetSec: IST, timezone: 'Asia/Kolkata', hours, airMissing: false, frozenNow: demo.now };
}
