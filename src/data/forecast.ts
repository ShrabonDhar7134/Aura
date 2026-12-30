import { compare, metHours, metUrl, normaliseMet, parseMet, type Check } from './metNorway';
import { airUrl, ApiError, forecastUrl, getJson, normalise, tryAir } from './openMeteo';
import type { City, CityWeather } from './types';

/** After a "too many requests", leave that service alone for an hour. */
let restUntil = 0;
export const resetRest = () => { restUntil = 0; };

const settle = async <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/** Used only when nobody can tell us the time zone: whole hours by longitude. */
export function guessOffset(c: City): number {
  const sun = Math.round(c.lon / 15) * 3600, here = -new Date().getTimezoneOffset() * 60;
  return Math.abs(sun - here) <= 5400 ? here : sun;
}

/**
 * Open-Meteo first, because it has more detail. If it fails, MET Norway answers instead.
 * Air quality may fail alone: a forecast without air is still useful, and says so.
 */
export async function fetchCity(city: City, signal?: AbortSignal): Promise<CityWeather> {
  const airP = settle(getJson(airUrl(city), signal));
  let first: unknown = null;
  if (Date.now() >= restUntil) {
    try { return normalise(city, await getJson(forecastUrl(city), signal), await airP, Date.now()); } catch (e) {
      if (signal?.aborted) throw e;
      if (e instanceof ApiError && e.status === 429) restUntil = Date.now() + 3_600_000;
      first = e;
    }
  }
  try {
    const raw = await getJson(metUrl(city), signal), air = tryAir(await airP);
    return normaliseMet(city, raw, air, air?.utcOffsetSec ?? guessOffset(city), air?.timezone ?? 'local', Date.now());
  } catch (e) { throw first ?? e; }
}

/** A second opinion from an independent forecast centre. Null when there is none. */
export async function crossCheck(w: CityWeather, signal?: AbortSignal): Promise<Check | null> {
  if (w.provider !== 'open-meteo') return null;
  try { return compare(w.hours, metHours(parseMet(await getJson(metUrl(w.city), signal)), w.dayStart), (Date.now() - w.dayStart) / 3_600_000); } catch { return null; }
}
export function agreement(c: Check): string {
  const near = c.tempGap <= 1.5, rain = c.rainSplit === 0;
  const temp = `${near ? 'about the same temperature' : `temperatures about ${Math.round(c.tempGap)}° apart`}`;
  return near && rain ? `Two independent forecasts agree for the next ${c.hours} hours.` : `Two independent forecasts give ${temp}${rain ? '' : `, ${near ? 'but' : 'and'} disagree about rain in ${c.rainSplit} of ${c.hours} hours`}.`;
}
