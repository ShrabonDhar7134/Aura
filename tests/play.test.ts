import { describe, expect, it } from 'vitest';
import { DEMOS, demoWeather } from '../src/data/demos';
import { factFor, FIND_IDS, FINDS } from '../src/data/finds';
import type { CityWeather, Hour } from '../src/data/types';
import { ask, ASKS, QUESTIONS } from '../src/engine';
import { lifeAt, type Conditions } from '../src/world/schedule';

const U = { temp: 'c', speed: 'kmh' } as const;
const calm = demoWeather('clear-dawn');
const tweak = (f: Partial<Hour>): CityWeather => ({ ...calm, hours: calm.hours.map((x) => ({ ...x, ...f })) });
const empty = tweak({ temp: null, feels: null, humidity: null, rain: null, rainChance: null, wind: null, gust: null, windDir: null, uv: null, cloud: null, visibility: null, aqi: null, pm25: null });

describe('everyday questions', () => {
  it('answers all twelve for every demo and hour, with a reason and a real hour', () => {
    for (const d of DEMOS) { const w = demoWeather(d.id); for (let h = 0; h < w.hours.length; h += 3) for (const id of ASKS) {
      const a = ask(id, w, h, U);
      expect(QUESTIONS[id]).toMatch(/\?$/); expect(a.why).toMatch(/\.$/); expect(a.why).not.toMatch(/NaN|undefined|null/);
      if (a.at !== null) { expect(a.at).toBeGreaterThanOrEqual(h); expect(a.at).toBeLessThan(w.hours.length); }
    } }
  });
  it('says it cannot tell when the forecast is empty', () => { for (const id of ASKS.filter((x) => x !== 'icecream')) expect(ask(id, empty, 9, U).say, id).toBe('Unknown'); expect(ask('icecream', empty, 9, U).say).toBe('Unknown'); });
  it('follows the weather', () => {
    const wet = tweak({ rain: 6, rainChance: 95 });
    expect(ask('umbrella', wet, 9, U).say).toBe('Yes'); expect(ask('laundry', wet, 9, U).say).toBe('No'); expect(ask('plants', wet, 9, U).say).toBe('No'); expect(ask('car', wet, 9, U).say).toBe('No');
    expect(ask('windows', tweak({ temp: 22, pm25: 120 }), 9, U).say).toBe('No');
    expect(ask('jacket', tweak({ feels: 4 }), 9, U).say).toBe('Yes');
    expect(ask('stars', tweak({ cloud: 100 }), 9, U).say).toBe('No');
  });
});

describe('the toy city', () => {
  const at = (x: Partial<Conditions>) => lifeAt({ h: 16, altitude: 35, rain: 0, wind: 12, feels: 27, cloud: 0.2, ...x });
  it('keeps every amount between 0 and 1', () => { for (let h = 0; h < 24; h++) for (const rain of [0, 9]) for (const wind of [0, 60]) for (const altitude of [-40, 50]) for (const v of Object.values(at({ h, rain, wind, altitude }))) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } });
  it('puts things away when the weather says so', () => {
    expect(at({ rain: 5 })).toMatchObject({ kites: 0, balloon: 0, parasols: 0, umbrellas: 1 });
    expect(at({ wind: 60 }).wheel).toBe(0); expect(at({ altitude: -20 }).gulls).toBe(0);
    expect(at({ h: 3.5, altitude: -40 }).visitor).toBe(1); expect(at({ h: 15 }).visitor).toBe(0);
  });
});

describe('field guide', () => {
  it('has one honest sentence for each find, even with no data', () => {
    for (const id of FIND_IDS) { expect(FINDS[id].hint).toMatch(/[.?]$/); for (const w of [calm, empty]) { const f = factFor(id, w, 9, U, 'Full moon'); expect(f).toMatch(/\.$/); expect(f).not.toMatch(/NaN|undefined|null/); } }
    expect(factFor('umbrella', empty, 9, U, '')).not.toContain('dry');
  });
});
