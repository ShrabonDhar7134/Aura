import { describe, expect, it } from 'vitest';
import { composite, contrast, mix, strata, TEXT_ZONE, themeAt, toHex, toLab, typeFor, type SkyInput } from '../src/design/palette';

const skies: SkyInput[] = [];
for (const morning of [true, false]) for (let altitude = -20; altitude <= 60; altitude += 0.5) for (const wet of [0, 0.3, 0.55, 1]) for (const haze of [0, 0.4, 1]) skies.push({ altitude, morning, wet, haze: haze * (1 - wet * 0.7) });

describe(`contrast across ${skies.length} skies`, () => {
  const worst = (f: (s: SkyInput) => number) => Math.min(...skies.map(f));
  it('headline and small text pass AA on the sky, veil included', () => {
    expect(worst((s) => {
      const t = themeAt(s);
      return Math.min(...[0, 0.1, 0.2, 0.3, 0.4, TEXT_ZONE].flatMap((z) => { const bg = composite(mix(t.top, t.horizon, z), t.veil, t.veilAlpha); return [contrast(t.ink, bg), contrast(t.muted, bg)]; }));
    })).toBeGreaterThanOrEqual(4.5);
  });
  it('all text and the accent pass AA on every stratum', () => {
    expect(worst((s) => { const t = themeAt(s); return Math.min(...strata(t).flatMap((b) => [contrast(t.ink, b), contrast(t.muted, b), contrast(t.accent, b)])); })).toBeGreaterThanOrEqual(4.5);
  });
  it('keeps the veil a veil', () => {
    expect(Math.max(...skies.map((s) => themeAt(s).veilAlpha))).toBeLessThanOrEqual(0.5);
  });
});

it('round-trips colours', () => {
  for (const h of ['#001a20', '#e6803a', '#ffffff', '#8fd0e1']) expect(toHex(toLab(h))).toBe(h);
});
it('caps living type inside its tested range', () => {
  expect(typeFor(60, 200)).toEqual({ wght: 780, wdth: 104 });
  expect(typeFor(-10, 0)).toEqual({ wght: 420, wdth: 78 });
  expect(typeFor(null, null).wght).toBeGreaterThan(420);
});
