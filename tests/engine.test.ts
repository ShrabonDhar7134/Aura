import { describe, expect, it } from 'vitest';
import { DEMOS, demoWeather } from '../src/data/demos';
import { applySim, NO_SIM } from '../src/data/sim';
import type { CityWeather, Hour } from '../src/data/types';
import * as E from '../src/engine';

const tweak = (w: CityWeather, f: (x: Hour) => Partial<Hour>): CityWeather => ({ ...w, hours: w.hours.map((x) => ({ ...x, ...f(x) })) });
const calm = demoWeather('clear-dawn');
const all = DEMOS.map((d) => demoWeather(d.id));

describe('scoring', () => {
  it('stays within 0 to 100 and gives every factor a reason', () => {
    for (const w of all) for (const p of E.PROFILE_IDS) for (const s of E.scoreAll(w, E.rulesFor(p))) {
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
      for (const f of s.factors) expect(f.reason).toMatch(/\.$/);
    }
  });
  it('lets a severe condition cap an otherwise perfect hour', () => {
    const base = { ...calm.hours[7]!, feels: 20, pm25: 5, aqi: 20, uv: 0, rain: 0, rainChance: 0, wind: 5, gust: 8, code: 0 };
    const score = (x: Partial<Hour>) => E.scoreHour(calm, { ...base, ...x }, E.rulesFor('runner'));
    expect(score({}).score).toBeGreaterThan(90);
    expect(score({ code: 95 }).score).toBeLessThanOrEqual(8);
    expect(score({ aqi: 210 }).score).toBeLessThanOrEqual(25);
    expect(score({ feels: 40 }).score).toBeLessThanOrEqual(34);
    expect(score({ code: 95 }).cap?.by).toBe('rain');
  });
  it('never improves when heat, air, rain, UV or wind get worse', () => {
    const steps: [keyof Hour, number[]][] = [['feels', [22, 28, 33, 38, 44, 52]], ['pm25', [5, 20, 45, 90, 180]], ['rain', [0, 1, 4, 9]], ['uv', [0, 4, 7, 12]], ['wind', [5, 25, 40, 70]]];
    for (const p of E.PROFILE_IDS) for (const [k, vals] of steps) {
      const s = vals.map((v) => E.scoreHour(calm, { ...calm.hours[9]!, [k]: v }, E.rulesFor(p)).score!);
      expect([...s].sort((a, b) => b - a)).toEqual(s);
    }
  });
  it('reports missing data instead of inventing it', () => {
    const w = tweak(calm, () => ({ feels: null, temp: null, aqi: null, pm25: null, rain: null, rainChance: null }));
    const a = E.advise({ weather: w, profile: 'runner', now: 6 });
    expect(a.scored[6]!.score).toBeNull();
    expect(a.scored[6]!.missing).toEqual(expect.arrayContaining(['heat', 'air', 'rain']));
    expect(a.text).toContain('No forecast');
  });
  it('responds to sensitivity', () => {
    const s = (n: E.Sensitivity) => E.scoreHour(calm, calm.hours[12]!, E.rulesFor('runner', { heat: n })).score!;
    expect(s(1)).toBeLessThan(s(0));
    expect(s(-1)).toBeGreaterThan(s(0));
  });
});

describe('air', () => {
  it('matches the EPA band edges', () => {
    expect([0, 9, 35.4, 55.4, 125.4, 225.4].map(E.pm25ToAqi)).toEqual([0, 50, 100, 150, 200, 300]);
  });
  it('ranks hours by hourly particles even when the daily index is flat', () => {
    const w = tweak(calm, (x) => ({ aqi: 90, feels: 22, uv: 0, pm25: x.h % 24 < 9 ? 60 : 12 }));
    expect(E.advise({ weather: w, profile: 'asthma', now: 6 }).best!.start).toBeGreaterThanOrEqual(9);
  });
});

describe('windows', () => {
  const s = E.scoreAll(calm, E.rulesFor('runner'));
  it('never recommends the past or hours outside the range', () => {
    for (const w of E.windows(s, 60, 6.4, 30, [5, 22])) {
      expect(w.start).toBeGreaterThanOrEqual(6);
      expect(w.start % 24).toBeGreaterThanOrEqual(5);
    }
  });
  it('keeps the top three apart', () => {
    const t = E.rank(E.windows(s, 90, 0, 24, [5, 22]), 3, true).map((w) => w.start);
    expect(t).toHaveLength(3);
    for (const a of t) for (const b of t) if (a !== b) expect(Math.abs(a - b)).toBeGreaterThanOrEqual(2);
  });
});

describe('headlines', () => {
  const banned = /\bsafe|you will be fine|cure|treat|diagnos|guarantee/i;
  it('obeys the language rules for every scenario, profile and hour', () => {
    const seen = new Set<string>();
    for (const w of all) for (const profile of E.PROFILE_IDS) for (let h = 0; h < 48; h++) for (const at of [undefined, h]) {
      const a = E.advise({ weather: w, profile, now: at === undefined ? h : 6, ...(at !== undefined && { at }) });
      seen.add(a.text);
      expect(a.text.split(/\s+/).length, a.text).toBeLessThanOrEqual(9);
      expect(a.text).not.toMatch(banned);
      expect(a.text).toMatch(/^[A-Z].*\.$/);
      if (profile !== 'photographer') expect(a.text).not.toMatch(/\d:\d/);
      expect(a.because.length).toBeGreaterThan(0);
    }
    expect(seen.size).toBeGreaterThan(60);
  }, 20_000);
  it('runner and asthma answer differently from the same data', () => {
    for (const w of all) expect(E.advise({ weather: w, profile: 'runner', now: w.frozenNow! }).text).not.toBe(E.advise({ weather: w, profile: 'asthma', now: w.frozenNow! }).text);
  });
  it('gives the four demos the right sense', () => {
    const say = (id: string, p: E.ProfileId) => { const w = demoWeather(id); return E.advise({ weather: w, profile: p, now: w.frozenNow! }); };
    expect(say('clear-dawn', 'runner').text).toMatch(/^Run before/);
    expect(['hard', 'avoid']).toContain(say('heatwave', 'runner').verdict);
    expect(say('heavy-haze', 'asthma').text).toMatch(/indoors/);
    expect(say('monsoon', 'commuter').text).toMatch(/Rain/);
  });
  it('never praises an hour of heavy rain, storm or fierce heat', () => {
    for (const p of ['runner', 'asthma', 'parent'] as const) for (const bad of [{ rain: 9, rainChance: 95 }, { code: 95 }, { feels: 45 }]) {
      const w = tweak(calm, () => bad);
      expect(E.advise({ weather: w, profile: p, now: 6, at: 10 }).text).not.toMatch(/Good|easy|gently/);
    }
  });
  it('does not credit the weather for a playtime that had not started', () => {
    expect(E.advise({ weather: calm, profile: 'parent', now: 6 }).text).toBe('Play between 7 and 9. The sun bites after.');
  });
  it('judges the hour, not the day, once time is moved', () => {
    expect(E.advise({ weather: demoWeather('heatwave'), profile: 'runner', now: 6, at: 14 }).text).toMatch(/Too hot at 2 PM/);
  });
});

describe('light', () => {
  it('uses the city clock, not the browser clock', () => {
    const L = E.dayLight(calm, 0);
    expect(L.sunrise!).toBeGreaterThan(6.3);
    expect(L.sunrise!).toBeLessThan(6.8);
    expect(E.sunAt(calm, L.noon).altitude).toBeGreaterThan(50);
  });
  it('survives a polar night', () => {
    const w = { ...calm, city: { ...calm.city, id: 'n', lat: 78.2, lon: 15.6 }, utcOffsetSec: 3600 };
    expect(E.dayLight(w, 0).sunrise).toBeNull();
    expect(E.advise({ weather: w, profile: 'photographer', now: 9 }).text).toContain('Little sun');
  });
});

describe('notices, packing and calendar', () => {
  it('raises heat in the heatwave, air in the haze and rain in the monsoon', () => {
    const kinds = (id: string) => E.alerts(demoWeather(id), 7, E.METRIC).map((a) => a.kind);
    expect(kinds('heatwave')).toContain('heat');
    expect(kinds('heavy-haze')).toContain('air');
    expect(kinds('monsoon')).toContain('rain');
  });
  it('keeps each notice inside one day', () => {
    for (const w of all) for (const a of E.alerts(w, 5, E.METRIC)) expect(Math.floor(a.from / 24)).toBe(Math.floor((a.to - 0.01) / 24));
  });
  it('packs for the weather', () => {
    const need = (id: string, at: number) => E.pack(demoWeather(id), at, E.METRIC).filter((x) => x.need).map((x) => x.id);
    expect(need('heatwave', 9)).toEqual(expect.arrayContaining(['water', 'sunscreen', 'sunglasses']));
    expect(need('monsoon', 9)).toContain('umbrella');
  });
  it('writes a valid calendar event in UTC', () => {
    const s = E.toIcs(calm, 6, 7, 'Run, early', 'Because; reasons', 0);
    expect(s).toContain('DTSTART:20260124T003000Z');
    expect(s).toContain('SUMMARY:Run\\, early');
    expect(s.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
});

describe('What If Lab', () => {
  it('changes nothing at rest and never touches the original', () => {
    expect(applySim(calm, NO_SIM)).toBe(calm);
    const before = JSON.stringify(calm);
    applySim(calm, { heat: 8, wind: 20, rain: 5, uv: 3, pm25: 90 });
    expect(JSON.stringify(calm)).toBe(before);
  });
  it('makes heat worse for a runner', () => {
    const hot = applySim(calm, { ...NO_SIM, heat: 12 });
    expect(E.scoreAll(hot, E.rulesFor('runner'))[9]!.score!).toBeLessThan(E.scoreAll(calm, E.rulesFor('runner'))[9]!.score!);
  });
});

it('nobody is sent out in very unhealthy air or dangerous heat for the sake of good light', () => {
  const w = demoWeather('clear-dawn');
  for (const bad of [{ aqi: 236, pm25: 110 }, { feels: 41 }]) {
    const x = { ...w.hours[17]!, ...bad };
    expect(E.advise({ weather: { ...w, hours: w.hours.map((y) => ({ ...y, ...bad })) }, profile: 'photographer', now: 9 }).text).toMatch(/^Skip the shoot today/);
    expect(E.scoreHour(w, x, E.rulesFor('photographer')).score!).toBeLessThan(E.HARD);
  }
});
