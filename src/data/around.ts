import { KNOWN_CITIES } from './cities';
import { metUrl, parseMet } from './metNorway';
import { getJson } from './openMeteo';
import type { City } from './types';

const c = (id: string, name: string, region: string, lat: number, lon: number): City => ({ id, name, region, lat, lon });
/** Places known for their weather, so the world list always has something to say. */
export const WORLD: City[] = [
  ...KNOWN_CITIES.filter((x) => ['chennai', 'delhi', 'mumbai', 'kolkata', 'leh', 'dubai', 'london', 'reykjavik', 'cairo', 'nairobi', 'cape-town', 'new-york', 'tokyo', 'sydney', 'singapore', 'sao-paulo', 'mexico-city', 'san-francisco'].includes(x.id)),
  c('yakutsk', 'Yakutsk', 'Russia', 62.0355, 129.6755), c('wellington', 'Wellington', 'New Zealand', -41.2866, 174.7756), c('ushuaia', 'Ushuaia', 'Argentina', -54.8019, -68.303), c('nuuk', 'Nuuk', 'Greenland', 64.1814, -51.6941),
  c('ulaanbaatar', 'Ulaanbaatar', 'Mongolia', 47.8864, 106.9057), c('kuwait-city', 'Kuwait City', 'Kuwait', 29.3759, 47.9774), c('tromso', 'Tromsø', 'Norway', 69.6492, 18.9553), c('quito', 'Quito', 'Ecuador', -0.1807, -78.4678),
  c('honolulu', 'Honolulu', 'United States', 21.3069, -157.8583), c('timbuktu', 'Timbuktu', 'Mali', 16.7666, -3.0026), c('alice-springs', 'Alice Springs', 'Australia', -23.698, 133.8807), c('cherrapunji', 'Cherrapunji', 'Meghalaya, India', 25.2702, 91.7323),
];
/** With the backup source each city is its own request, so only a dozen are asked for. */
const FEW = ['chennai', 'leh', 'yakutsk', 'dubai', 'london', 'reykjavik', 'cape-town', 'new-york', 'tokyo', 'sydney', 'wellington', 'timbuktu'];

export interface Now { city: City; temp: number; wind: number; rain: number }
export interface World { list: Now[]; source: 'open-meteo' | 'met-norway'; at: number }
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const many = (raw: unknown): Record<string, unknown>[] => (Array.isArray(raw) ? raw : [raw]).map((x) => ((x as { current?: Record<string, unknown> } | null)?.current ?? {}));

export function parseWorld(raw: unknown, cities: City[]): Now[] {
  const rows = many(raw);
  return cities.flatMap((city, i) => { const x = rows[i], t = num(x?.temperature_2m), w = num(x?.wind_speed_10m), r = num(x?.precipitation); return t === null || w === null ? [] : [{ city, temp: t, wind: w, rain: r ?? 0 }]; });
}
let kept: World | null = null;
export async function fetchWorld(signal?: AbortSignal): Promise<World> {
  if (kept && Date.now() - kept.at < 15 * 60_000) return kept;
  try {
    const list = parseWorld(await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${WORLD.map((x) => x.lat.toFixed(2)).join()}&longitude=${WORLD.map((x) => x.lon.toFixed(2)).join()}&current=temperature_2m,wind_speed_10m,precipitation`, signal), WORLD);
    if (list.length < 5) throw new Error('too few places');
    return (kept = { list, source: 'open-meteo', at: Date.now() });
  } catch (e) {
    if (signal?.aborted) throw e;
    const got = await Promise.allSettled(WORLD.filter((x) => FEW.includes(x.id)).map(async (city) => { const s = parseMet(await getJson(metUrl(city), signal)), x = s.reduce((a, b) => (Math.abs(b.ms - Date.now()) < Math.abs(a.ms - Date.now()) ? b : a)); if (x.temp === null || x.wind === null) throw new Error('gap'); return { city, temp: x.temp, wind: x.wind, rain: x.rain ?? 0 }; }));
    const list = got.flatMap((g) => (g.status === 'fulfilled' ? [g.value] : []));
    if (list.length < 3) throw e;
    return (kept = { list, source: 'met-norway', at: Date.now() });
  }
}

export interface Side { /** Degrees from north. */ bearing: number; pm25: number; lat: number; lon: number }
export interface Ring { here: number; km: number; sides: Side[] }
const KM = 60;
export function ringOf(at: { lat: number; lon: number }, km = KM): { bearing: number; lat: number; lon: number }[] {
  return Array.from({ length: 8 }, (_, i) => { const b = (i * Math.PI) / 4; return { bearing: i * 45, lat: at.lat + (Math.cos(b) * km) / 111.2, lon: at.lon + (Math.sin(b) * km) / (111.2 * Math.cos((at.lat * Math.PI) / 180)) }; });
}
export function parseRing(raw: unknown, pts: ReturnType<typeof ringOf>, km = KM): Ring | null {
  const v = many(raw).map((x) => num(x.pm2_5));
  if (v[0] === null || v[0] === undefined) return null;
  const sides = pts.flatMap((p, i) => { const pm25 = v[i + 1]; return pm25 === null || pm25 === undefined ? [] : [{ ...p, pm25 }]; });
  return sides.length < 5 ? null : { here: v[0], km, sides };
}
/** Fine particles here and 60 km out in eight directions. The model's own grid is about 40 km wide, so closer points would repeat. */
export async function fetchRing(at: { lat: number; lon: number }, signal?: AbortSignal): Promise<Ring> {
  const pts = ringOf(at), all = [at, ...pts];
  const r = parseRing(await getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${all.map((x) => x.lat.toFixed(3)).join()}&longitude=${all.map((x) => x.lon.toFixed(3)).join()}&current=pm2_5`, signal), pts);
  if (!r) throw new Error('no readings');
  return r;
}
