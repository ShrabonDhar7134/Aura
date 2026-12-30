import { averagedAqi } from '../engine/aqi';
import { CHENNAI, KNOWN_CITIES } from './cities';
import type { City, CityWeather, Hour } from './types';

/** Hand-written, deterministic days for presentations. Always shown with a "Demo scenario" label. */
export interface Demo {
  id: string;
  name: string;
  blurb: string;
  now: number;
  date: string;
  /** Sample cities name their place and clock; the four scenarios are all Chennai. */
  city?: City;
  offset?: number;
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

const place = (id: string) => KNOWN_CITIES.find((c) => c.id === id)!;
const SHARED = '2026-01-24';
/** Invented weather for a few well-known places, so City Duel and the globe can be shown offline. */
export const SAMPLES: Demo[] = [
  { id: 'sample-delhi', name: 'Delhi sample', blurb: 'Cold morning, heavy air', now: 7.5, date: SHARED, city: place('delhi'), at: (h) => ({ temp: 9 + 11 * day(h), feels: 8 + 11.5 * day(h), humidity: 88 - 40 * day(h), rain: 0, chance: 2, cloud: 18, vis: 1300 + 2600 * day(h), wind: 3 + 6 * bump(h, 14, 3), dir: 300, uv: 5 * bump(h, 12.3, 2.4), pm25: 176 - 82 * day(h) }) },
  { id: 'sample-london', name: 'London sample', blurb: 'Drizzle on a grey day', now: 9, date: SHARED, city: place('london'), offset: 0, at: (h) => ({ temp: 4 + 4 * day(h), feels: 1 + 4 * day(h), humidity: 90 - 10 * day(h), rain: 1.6 * bump(h, 10, 3) + 0.8 * bump(h, 19, 2), chance: 40 + 40 * bump(h, 10, 4), cloud: 92, vis: 8000, wind: 19, dir: 235, uv: 0.7 * bump(h, 12, 2), pm25: 9 }) },
  { id: 'sample-reykjavik', name: 'Reykjavík sample', blurb: 'Gale, cold and four hours of sun', now: 12, date: SHARED, city: place('reykjavik'), offset: 0, at: (h) => ({ temp: -1 + 2 * day(h), feels: -9 + 2 * day(h), humidity: 78, rain: 0, chance: 20, cloud: 48, vis: 12000, wind: 38 + 8 * bump(h, 6, 5), dir: 40, uv: 0.1, pm25: 3 }) },
  { id: 'sample-dubai', name: 'Dubai sample', blurb: 'Mild, bright and dry', now: 8, date: SHARED, city: place('dubai'), offset: 14_400, at: (h) => ({ temp: 17 + 8 * day(h), feels: 17 + 8 * day(h), humidity: 70 - 25 * day(h), rain: 0, chance: 1, cloud: 4, vis: 12000, wind: 9 + 9 * bump(h, 15, 3), dir: 315, uv: 5.8 * bump(h, 12.4, 2.6), pm25: 34 }) },
  { id: 'sample-tokyo', name: 'Tokyo sample', blurb: 'Crisp winter light', now: 8, date: SHARED, city: place('tokyo'), offset: 32_400, at: (h) => ({ temp: 2 + 8 * day(h), feels: 0 + 8 * day(h), humidity: 45, rain: 0, chance: 2, cloud: 10, vis: 14000, wind: 10, dir: 340, uv: 2.8 * bump(h, 11.8, 2.4), pm25: 11 }) },
  { id: 'sample-cape-town', name: 'Cape Town sample', blurb: 'High summer and a hard south-easter', now: 8, date: SHARED, city: place('cape-town'), offset: 7_200, at: (h) => ({ temp: 18 + 9 * day(h), feels: 17 + 9.5 * day(h), humidity: 62, rain: 0, chance: 0, cloud: 8, vis: 14000, wind: 24 + 22 * bump(h, 16, 4), dir: 140, uv: 11 * bump(h, 12.9, 3), pm25: 7 }) },
];
export const findDemo = (id: string | undefined | null): Demo | undefined => [...DEMOS, ...SAMPLES].find((d) => d.id === id);

const code = (rain: number, cloud: number, vis: number) => (rain > 7.6 ? 65 : rain > 2.5 ? 63 : rain > 0.2 ? 61 : vis < 1000 ? 45 : cloud > 85 ? 3 : cloud > 35 ? 2 : cloud > 15 ? 1 : 0);

const IST = 19_800;

export function demoWeather(id: string): CityWeather {
  const demo = findDemo(id) ?? DEMOS[0]!;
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
  const offset = demo.offset ?? IST;
  const dayStart = Date.parse(`${demo.date}T00:00:00Z`) - offset * 1000;
  return { city: demo.city ?? CHENNAI, source: 'demo', demoId: demo.id, fetchedAt: dayStart, dayStart, utcOffsetSec: offset, timezone: 'demo', hours, airMissing: false, frozenNow: demo.now };
}
