import { ApiError, attachAir, type AirBlock } from './openMeteo';
import type { City, CityWeather, Hour, Maybe } from './types';

/** MET Norway's worldwide forecast. Free, no key, CC BY 4.0. Coordinates are cut to four decimals, as its terms ask. */
export const metUrl = (c: City) => `https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${c.lat.toFixed(4)}&lon=${c.lon.toFixed(4)}`;

interface Step { ms: number; temp: Maybe; feels: Maybe; humidity: Maybe; cloud: Maybe; fog: Maybe; uvClear: Maybe; wind: Maybe; dir: Maybe; gust: Maybe; rain: Maybe; chance: Maybe; symbol: string | null }
type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (typeof v === 'object' && v !== null ? (v as Rec) : {});
const num = (v: unknown): Maybe => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parseMet(raw: unknown): Step[] {
  const series = rec(rec(raw).properties).timeseries;
  if (!Array.isArray(series) || series.length < 12) throw new ApiError('MET Norway: no time series');
  return series.flatMap((s: unknown) => {
    const ms = Date.parse(String(rec(s).time)), data = rec(rec(s).data), now = rec(rec(data.instant).details), next = rec(data.next_1_hours), n = rec(next.details);
    if (Number.isNaN(ms)) return [];
    const ms2kmh = (v: Maybe) => (v === null ? null : v * 3.6);
    return [{ ms, temp: num(now.air_temperature), feels: num(now.apparent_air_temperature), humidity: num(now.relative_humidity), cloud: num(now.cloud_area_fraction), fog: num(now.fog_area_fraction), uvClear: num(now.ultraviolet_index_clear_sky), wind: ms2kmh(num(now.wind_speed)), dir: num(now.wind_from_direction), gust: ms2kmh(num(now.wind_speed_of_gust)), rain: num(n.precipitation_amount), chance: num(n.probability_of_precipitation), symbol: typeof rec(next.summary).symbol_code === 'string' ? String(rec(next.summary).symbol_code) : null }];
  });
}

/** WMO code nearest to MET's symbol. Only the ones AURA reads need to be exact: fog and thunder. */
export function symbolCode(s: string | null): Maybe {
  if (!s) return null;
  if (s.includes('thunder')) return 95;
  const heavy = s.includes('heavy'), light = s.includes('light');
  if (s.includes('snow')) return heavy ? 75 : light ? 71 : 73;
  if (s.includes('sleet')) return 67;
  if (s.includes('shower')) return heavy ? 82 : light ? 80 : 81;
  if (s.includes('rain')) return heavy ? 65 : light ? 61 : 63;
  if (s.includes('fog')) return 45;
  return s.startsWith('clear') ? 0 : s.startsWith('fair') ? 1 : s.startsWith('partly') ? 2 : 3;
}
/** Clear-sky UV reduced by cloud: about a quarter gets through full overcast (Kasten and Czeplak, 1980). */
export const cloudedUv = (clear: Maybe, cloud: Maybe): Maybe => (clear === null ? null : clear * (1 - 0.75 * ((cloud ?? 0) / 100) ** 3.4));

const HOUR = 3_600_000;
/**
 * MET reports on UTC hours. India's clock is half an hour off those, so each local hour is read
 * between its two neighbours, and rain is shared out by overlap instead of being moved.
 */
const blank = (h: number): Hour => ({ h, temp: null, feels: null, humidity: null, cloud: null, wind: null, windDir: null, gust: null, rain: null, rainChance: null, code: null, visibility: null, uv: null, aqi: null, pm25: null, pm10: null, o3: null, no2: null });
export function metHours(steps: Step[], dayStart: number, n = 72): Hour[] {
  const at = new Map(steps.map((s) => [s.ms, s]));
  // The first reading is often half an hour into the current local hour. It is the nearest truth for that hour.
  const first = steps[0];
  if (first && !at.has(first.ms - HOUR)) at.set(first.ms - HOUR, { ...first, ms: first.ms - HOUR, rain: null, chance: null });
  const mix = (a: Maybe | undefined, b: Maybe | undefined, k: number): Maybe => (k === 0 ? (a ?? null) : a == null || b == null ? null : a + (b - a) * k);
  return Array.from({ length: n }, (_, h) => {
    const t = dayStart + h * HOUR, lo = Math.floor(t / HOUR) * HOUR, k = (t - lo) / HOUR, a = at.get(lo), b = at.get(lo + HOUR);
    const f = (key: Exclude<keyof Step, 'ms' | 'symbol'>) => mix(a?.[key], b?.[key], k);
    if (k === 0 && first && t < first.ms) return blank(h);
    const cloud = f('cloud'), fog = f('fog'), near = k < 0.5 ? a : b;
    const bearing = near?.dir ?? null;
    return {
      h, temp: f('temp'), feels: f('feels'), humidity: f('humidity'), cloud, wind: f('wind'), windDir: bearing, gust: f('gust'),
      rain: k === 0 ? (a?.rain ?? null) : b?.rain == null ? null : a?.rain == null ? b.rain : a.rain * (1 - k) + b.rain * k,
      rainChance: k === 0 ? (a?.chance ?? null) : a?.chance == null || b?.chance == null ? null : Math.max(a.chance, b.chance),
      code: symbolCode(near?.symbol ?? null),
      // No visibility in this feed. Widespread fog is the one case it lets us name.
      visibility: fog !== null && fog >= 60 ? 800 : null,
      // Averaged over the hour, like the other source.
      uv: cloudedUv(mix(f('uvClear'), mix(b?.uvClear, at.get(lo + 2 * HOUR)?.uvClear, k), 0.5), cloud),
      aqi: null, pm25: null, pm10: null, o3: null, no2: null,
    };
  });
}

/** Midnight today in the city, from an offset in seconds. */
export const midnight = (offsetSec: number, now: number) => Math.floor((now + offsetSec * 1000) / 86_400_000) * 86_400_000 - offsetSec * 1000;

export function normaliseMet(city: City, raw: unknown, air: AirBlock | null, offsetSec: number, timezone: string, now: number): CityWeather {
  const dayStart = midnight(offsetSec, now), hours = attachAir(metHours(parseMet(raw), dayStart), dayStart, air);
  if (hours.every((x) => x.temp === null)) throw new ApiError('MET Norway: nothing for today');
  return { city, source: 'live', provider: 'met-norway', fetchedAt: now, dayStart, utcOffsetSec: offsetSec, timezone, hours, airMissing: hours.every((x) => x.aqi === null && x.pm25 === null) };
}

export interface Check { hours: number; /** Mean difference in °C. */ tempGap: number; /** Hours where one source has rain and the other does not. */ rainSplit: number }
/** How far two independent forecasts differ over the next `n` hours. */
export function compare(a: Hour[], b: Hour[], from: number, n = 12): Check | null {
  let count = 0, gap = 0, rainSplit = 0;
  for (let h = Math.max(0, Math.floor(from)); h < Math.min(a.length, b.length, from + n); h++) {
    const x = a[h]!, y = b[h]!;
    if (x.temp === null || y.temp === null) continue;
    count++; gap += Math.abs(x.temp - y.temp);
    if (x.rain !== null && y.rain !== null && x.rain >= 0.2 !== y.rain >= 0.2) rainSplit++;
  }
  return count < 6 ? null : { hours: count, tempGap: Math.round((gap / count) * 10) / 10, rainSplit };
}
