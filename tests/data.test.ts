import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCache, rebase, writeCache } from '../src/data/cache';
import { CHENNAI, searchKnown } from '../src/data/cities';
import { demoWeather } from '../src/data/demos';
import { AIR_VARS, airUrl, ApiError, fetchCity, FORECAST_VARS, forecastUrl, normalise, parsePlaces } from '../src/data/openMeteo';

/** FIXTURE: hand-built in the documented Open-Meteo shape. It is not a recorded live response. */
const block = (vars: readonly string[], n = 72) => ({
  latitude: 13, longitude: 80.25, utc_offset_seconds: 19800, timezone: 'Asia/Kolkata',
  hourly: { time: Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 3, 24, i)).toISOString().slice(0, 16)), ...Object.fromEntries(vars.map((v) => [v, Array.from({ length: n }, (_, i) => i)])) },
});

describe('Open-Meteo client', () => {
  it('asks for the documented parameters', () => {
    const f = new URL(forecastUrl(CHENNAI));
    expect(f.searchParams.get('hourly')!.split(',')).toEqual([...FORECAST_VARS]);
    expect(f.searchParams.get('timezone')).toBe('auto');
    expect(f.searchParams.get('forecast_days')).toBe('3');
    expect(new URL(airUrl(CHENNAI)).searchParams.get('hourly')).toContain('us_aqi');
  });
  it('normalises into city time and shifts preceding-hour values', () => {
    const w = normalise(CHENNAI, block(FORECAST_VARS), block(AIR_VARS), 5);
    expect(new Date(w.dayStart).toISOString()).toBe('2026-04-23T18:30:00.000Z');
    expect(w.hours).toHaveLength(72);
    expect(w.hours[6]).toMatchObject({ feels: 6, rain: 7, uv: 7, pm25: 6 });
    expect(w.hours[71]!.rain).toBeNull();
  });
  it('keeps missing columns missing', () => {
    const raw = block(FORECAST_VARS);
    delete (raw.hourly as Record<string, unknown>).visibility;
    const w = normalise(CHENNAI, raw, null, 0);
    expect(w.hours[3]!.visibility).toBeNull();
    expect(w.hours[3]!.aqi).toBeNull();
    expect(w.airMissing).toBe(true);
  });
  it('rejects nonsense', () => {
    for (const bad of [null, 'x', [], {}, { error: true, reason: 'no' }, { hourly: { time: [] } }]) expect(() => normalise(CHENNAI, bad, null, 0)).toThrow(ApiError);
    expect(parsePlaces({ results: [{ name: 'X' }, { name: 'Y', latitude: 1, longitude: 2, country: 'Z' }] })).toHaveLength(1);
  });
  it('still answers when only the air request fails', async () => {
    vi.stubGlobal('fetch', async (u: string) => (u.includes('air-quality') ? new Response('', { status: 500 }) : Response.json(block(FORECAST_VARS))));
    expect((await fetchCity(CHENNAI)).airMissing).toBe(true);
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    await expect(fetchCity(CHENNAI)).rejects.toThrow('503');
  });
  afterEach(() => vi.unstubAllGlobals());
});

describe('cache', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  });
  afterEach(() => vi.unstubAllGlobals());
  const w = { ...demoWeather('clear-dawn'), source: 'live' as const };
  const t0 = w.dayStart + 8 * 3.6e6;
  it('is fresh for 30 minutes, then stale', () => {
    writeCache({ ...w, fetchedAt: t0 });
    expect(readCache('chennai', t0 + 29 * 60_000)!.fresh).toBe(true);
    expect(readCache('chennai', t0 + 31 * 60_000)!.fresh).toBe(false);
  });
  it('lines yesterday\'s forecast up with today and drops it once it runs out', () => {
    const next = rebase(w, t0 + 86_400_000)!;
    expect(next.hours).toHaveLength(48);
    expect(next.hours[0]!.temp).toBe(w.hours[24]!.temp);
    expect(rebase(w, t0 + 4 * 86_400_000)).toBeNull();
  });
  it('survives storage that throws', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('x'); } });
    expect(readCache('chennai')).toBeNull();
    expect(() => writeCache(w)).not.toThrow();
  });
});

it('finds cities offline, ignoring accents', () => {
  expect(searchKnown('sao')[0]!.name).toBe('São Paulo');
  expect(searchKnown('  ')).toEqual([]);
});
