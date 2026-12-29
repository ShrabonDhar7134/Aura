import type { City, CityWeather, Hour, Maybe } from './types';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';

export const FORECAST_VARS = [
  'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'precipitation', 'precipitation_probability',
  'weather_code', 'cloud_cover', 'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'uv_index',
] as const;
export const AIR_VARS = ['us_aqi', 'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide'] as const;

export class ApiError extends Error {}

const query = (city: City, vars: readonly string[]) =>
  new URLSearchParams({
    latitude: city.lat.toFixed(4),
    longitude: city.lon.toFixed(4),
    hourly: vars.join(','),
    timezone: 'auto',
    forecast_days: '3',
  }).toString();

export const forecastUrl = (city: City) => `${FORECAST}?${query(city, FORECAST_VARS)}`;
export const airUrl = (city: City) => `${AIR}?${query(city, AIR_VARS)}`;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

interface Block {
  time: string[];
  utcOffsetSec: number;
  timezone: string;
  col: (name: string) => Maybe[];
}

/** Checks the shape we rely on. A missing column becomes nulls, never zeros. */
export function parseBlock(raw: unknown): Block {
  if (!isRecord(raw)) throw new ApiError('Response is not an object');
  if (raw.error === true) throw new ApiError(String(raw.reason ?? 'API error'));
  const { hourly, utc_offset_seconds, timezone } = raw;
  if (!isRecord(hourly) || !Array.isArray(hourly.time) || hourly.time.length === 0) throw new ApiError('No hourly data');
  if (typeof utc_offset_seconds !== 'number') throw new ApiError('No time zone offset');
  const time = hourly.time.map(String);
  if (Number.isNaN(Date.parse(`${time[0]}Z`))) throw new ApiError('Unreadable times');
  return {
    time,
    utcOffsetSec: utc_offset_seconds,
    timezone: typeof timezone === 'string' ? timezone : 'UTC',
    col: (name) => {
      const v = hourly[name];
      return time.map((_, i) => {
        const x: unknown = Array.isArray(v) ? v[i] : null;
        return typeof x === 'number' && Number.isFinite(x) ? x : null;
      });
    },
  };
}

export function normalise(city: City, forecastRaw: unknown, airRaw: unknown, fetchedAt: number): CityWeather {
  const f = parseBlock(forecastRaw);
  let a: Block | null = null;
  try {
    a = airRaw === null ? null : parseBlock(airRaw);
  } catch {
    a = null;
  }
  const fc = Object.fromEntries(FORECAST_VARS.map((k) => [k, f.col(k)])) as Record<(typeof FORECAST_VARS)[number], Maybe[]>;
  const airAt = new Map<string, number>(a?.time.map((t, i) => [t, i]) ?? []);
  const ac = a && (Object.fromEntries(AIR_VARS.map((k) => [k, a.col(k)])) as Record<(typeof AIR_VARS)[number], Maybe[]>);
  const at = (col: Maybe[], i: number): Maybe => col[i] ?? null;
  const air = (k: (typeof AIR_VARS)[number], t: string): Maybe => {
    const i = airAt.get(t);
    return ac && i !== undefined ? at(ac[k], i) : null;
  };

  const hours: Hour[] = f.time.map((t, i) => ({
    h: i,
    temp: at(fc.temperature_2m, i),
    feels: at(fc.apparent_temperature, i),
    humidity: at(fc.relative_humidity_2m, i),
    // "Preceding hour" values: what falls between 6 and 7 is reported at 7.
    rain: at(fc.precipitation, i + 1),
    rainChance: at(fc.precipitation_probability, i + 1),
    uv: at(fc.uv_index, i + 1),
    code: at(fc.weather_code, i),
    cloud: at(fc.cloud_cover, i),
    visibility: at(fc.visibility, i),
    wind: at(fc.wind_speed_10m, i),
    windDir: at(fc.wind_direction_10m, i),
    gust: at(fc.wind_gusts_10m, i),
    aqi: air('us_aqi', t),
    pm25: air('pm2_5', t),
    pm10: air('pm10', t),
    o3: air('ozone', t),
    no2: air('nitrogen_dioxide', t),
  }));

  return {
    city,
    source: 'live',
    fetchedAt,
    dayStart: Date.parse(`${f.time[0]}Z`) - f.utcOffsetSec * 1000,
    utcOffsetSec: f.utcOffsetSec,
    timezone: f.timezone,
    hours,
    airMissing: hours.every((x) => x.aqi === null && x.pm25 === null),
  };
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(12_000);
  const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!res.ok) throw new ApiError(`HTTP ${res.status}`);
  return res.json();
}

/** Air quality is allowed to fail alone: a forecast without air is still useful, and says so. */
export async function fetchCity(city: City, signal?: AbortSignal): Promise<CityWeather> {
  const [forecast, air] = await Promise.allSettled([getJson(forecastUrl(city), signal), getJson(airUrl(city), signal)]);
  if (forecast.status === 'rejected') throw forecast.reason;
  return normalise(city, forecast.value, air.status === 'fulfilled' ? air.value : null, Date.now());
}

export function parsePlaces(raw: unknown): City[] {
  if (!isRecord(raw) || !Array.isArray(raw.results)) return [];
  return raw.results.flatMap((r: unknown) => {
    if (!isRecord(r) || typeof r.latitude !== 'number' || typeof r.longitude !== 'number' || typeof r.name !== 'string') return [];
    const region = [r.admin1, r.country].filter((x): x is string => typeof x === 'string').join(', ');
    return [{ id: `g${String(r.id ?? `${r.latitude},${r.longitude}`)}`, name: r.name, region, lat: r.latitude, lon: r.longitude }];
  });
}

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<City[]> {
  const p = new URLSearchParams({ name: q, count: '6', language: 'en', format: 'json' });
  return parsePlaces(await getJson(`${GEO}?${p}`, signal));
}
