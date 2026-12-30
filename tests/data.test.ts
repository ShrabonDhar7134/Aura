import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCache, rebase, writeCache } from '../src/data/cache';
import { CHENNAI, searchKnown } from '../src/data/cities';
import { demoWeather } from '../src/data/demos';
import { agreement, crossCheck, fetchCity, resetRest } from '../src/data/forecast';
import { cloudedUv, compare, metHours, normaliseMet, parseMet } from '../src/data/metNorway';
import { AIR_VARS, airUrl, ApiError, FORECAST_VARS, forecastUrl, normalise, parsePlaces, tryAir } from '../src/data/openMeteo';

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

/** RECORDED: real answers for Chennai, saved on 30 December 2026 from MET Norway and Open-Meteo's air service. */
const load = (n: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/chennai-${n}.json`, import.meta.url), 'utf8'));
const met = load('met'), air = load('air');
const noon = Date.parse('2026-12-30T08:10:00Z');

describe('recorded real forecast', () => {
  const w = normaliseMet(CHENNAI, met, tryAir(air), 19800, 'Asia/Kolkata', noon);
  it('lines up with the city clock, half an hour off UTC', () => {
    expect(new Date(w.dayStart).toISOString()).toBe('2026-12-29T18:30:00.000Z');
    const s = parseMet(met), a = s[0]!, b = s[1]!;
    // 14:00 in Chennai is 08:30 UTC, halfway between the first two readings.
    expect(w.hours[14]!.temp).toBeCloseTo((a.temp! + b.temp!) / 2, 5);
    expect(w.hours[12]!.temp).toBeNull();
    expect(w.hours[13]!.temp).toBe(a.temp);
    expect(w.hours[13]!.rain).toBe(a.rain);
    expect(w.hours[20]!.aqi).toBeGreaterThan(0);
    expect(w.hours[20]!.gust).toBeNull();
  });
  it('keeps every value believable', () => {
    for (const x of w.hours) { if (x.temp !== null) { expect(x.temp).toBeGreaterThan(15); expect(x.temp).toBeLessThan(40); } if (x.uv !== null) expect(x.uv).toBeLessThan(13); if (x.wind !== null) expect(x.wind).toBeLessThan(80); }
    expect(w.hours[23]!.uv).toBeLessThan(0.1);
    expect(cloudedUv(8, 100)).toBeCloseTo(2); expect(cloudedUv(8, 0)).toBe(8); expect(cloudedUv(null, 50)).toBeNull();
  });
  it('shares rain by overlap and never loses any', () => {
    const step = (i: number, rain: number) => ({ ...parseMet(met)[0]!, ms: i * 3_600_000, rain }), steps = [step(0, 0), step(1, 4), step(2, 0), step(3, 0)];
    expect(metHours(steps, 1_800_000, 2).map((x) => x.rain)).toEqual([2, 2]);
    expect(metHours(steps, 0, 3).map((x) => x.rain)).toEqual([0, 4, 0]);
  });
  it('takes over when Open-Meteo is out of requests, and then leaves it alone', async () => {
    const asked: string[] = [];
    vi.useFakeTimers({ now: noon });
    vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return u.includes('met.no') ? Response.json(met) : u.includes('air-quality') ? Response.json(air) : new Response('', { status: 429 }); });
    expect((await fetchCity(CHENNAI)).provider).toBe('met-norway');
    await fetchCity(CHENNAI);
    expect(asked.filter((u) => u.includes('//api.open-meteo'))).toHaveLength(1);
    resetRest(); vi.useRealTimers(); vi.unstubAllGlobals();
  });
  it('compares two forecasts in plain words', async () => {
    const warm = w.hours.map((x) => ({ ...x, temp: x.temp === null ? null : x.temp + 4, rain: x.h === 20 ? 3 : x.rain }));
    const c = compare(w.hours, warm, 14)!;
    expect(c).toMatchObject({ hours: 12, tempGap: 4, rainSplit: 1 });
    expect(agreement(c)).toBe('Two independent forecasts give temperatures about 4° apart, and disagree about rain in 1 of 12 hours.');
    expect(agreement(compare(w.hours, w.hours, 14)!)).toBe('Two independent forecasts agree for the next 12 hours.');
    expect(await crossCheck(w)).toBeNull();
  });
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
