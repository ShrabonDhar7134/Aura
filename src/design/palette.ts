/**
 * The living palette. Keyframes were picked in OKLCH (docs/DESIGN.md) and are blended in OKLab,
 * because OKLCH takes amber to teal through green.
 *
 * Text never blends from light to dark. There are two families, light text on dark skies and dark
 * text on light skies; the sky decides which one applies, and a veil covers the short middle zone.
 */
export type Lab = readonly [number, number, number];
export type Token = 'top' | 'horizon' | 'sun' | 'ink' | 'muted' | 'surface' | 'line' | 'accent';
export type Frame = Record<Token, Lab>;

const HEX: Record<string, Record<Token, string>> = {
  night: { top: '#001a20', horizon: '#143d3c', sun: '#c8e4e9', ink: '#e9f5f3', muted: '#acc3c3', surface: '#09262b', line: '#3a5c60', accent: '#8cdcd1' },
  blue: { top: '#003742', horizon: '#a2686c', sun: '#f2a7a1', ink: '#faf4ef', muted: '#e4cfc8', surface: '#03313c', line: '#456a73', accent: '#f8b8b2' },
  sunrise: { top: '#bcd5e5', horizon: '#fac597', sun: '#ff8d6a', ink: '#091f2e', muted: '#344b5b', surface: '#f8ece0', line: '#ba9e8f', accent: '#9f3520' },
  midday: { top: '#8fd0e1', horizon: '#ecf8f8', sun: '#fffdec', ink: '#031e29', muted: '#2a4a59', surface: '#f3fafb', line: '#95b8c1', accent: '#085e7a' },
  golden: { top: '#dec088', horizon: '#e6803a', sun: '#ffe6a3', ink: '#231d05', muted: '#45391a', surface: '#f5e3bf', line: '#ac8455', accent: '#802815' },
  monsoon: { top: '#32434a', horizon: '#647a72', sun: '#b4c1be', ink: '#eff7f4', muted: '#d3e2dc', surface: '#213738', line: '#556f6d', accent: '#9fe2c4' },
  haze: { top: '#aea38e', horizon: '#c8bca5', sun: '#fad8ab', ink: '#1d170e', muted: '#3c3427', surface: '#e2dac9', line: '#8f8572', accent: '#6b3e11' },
};

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export function toLab(hex: string): Lab {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => lin(x / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** sRGB, each channel 0 to 1. */
export function toRgb([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    clamp(gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    clamp(gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    clamp(gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}
export const toHex = (c: Lab) => `#${toRgb(c).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a: Lab, b: Lab, t: number): Lab => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const luminance = (c: Lab) => { const [r, g, b] = toRgb(c).map(lin) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: Lab, b: Lab) => { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** What the browser paints when `over` sits on `under` at this opacity. */
export const composite = (under: Lab, over: Lab, alpha: number): Lab => {
  const [u, o] = [toRgb(under), toRgb(over)];
  return toLab(`#${u.map((v, i) => Math.round((v + (o[i]! - v) * alpha) * 255).toString(16).padStart(2, '0')).join('')}`);
};

const frame = (n: string) => Object.fromEntries(Object.entries(HEX[n]!).map(([k, v]) => [k, toLab(v)])) as Frame;
export const FRAMES = { night: frame('night'), blue: frame('blue'), sunrise: frame('sunrise'), midday: frame('midday'), golden: frame('golden'), monsoon: frame('monsoon'), haze: frame('haze') };

const NIGHT = -12, BLUE = -5, RISE = 1, GOLD = 4, HIGH = 20;

function track(alt: number, morning: boolean, k: Token): Lab {
  const low = morning ? FRAMES.sunrise : FRAMES.golden;
  const at = morning ? RISE : GOLD;
  const go = (a: Frame, b: Frame, x: number, y: number) => mix(a[k], b[k], clamp((alt - x) / (y - x)));
  return alt <= BLUE ? go(FRAMES.night, FRAMES.blue, NIGHT, BLUE) : alt <= at ? go(FRAMES.blue, low, BLUE, at) : go(low, FRAMES.midday, at, HIGH);
}

export interface SkyInput { altitude: number; morning: boolean; /** 0 to 1 */ wet: number; /** 0 to 1 */ haze: number }
export interface Theme extends Frame {
  /** True when text is light on a dark sky. */
  dark: boolean;
  veil: Lab;
  veilAlpha: number;
}

const DARK_VEIL = toLab('#032229');
const LIGHT_VEIL = toLab('#fdeee0');
/** Text sits on the upper sky only, never lower than this share of the way to the horizon. */
export const TEXT_ZONE = 0.5;

export function skyColours({ altitude, morning, wet, haze }: SkyInput): { top: Lab; horizon: Lab } {
  const day = clamp((altitude + 6) / 12);
  const one = (k: 'top' | 'horizon'): Lab => {
    let c = track(altitude, morning, k);
    for (const [f, amt] of [[FRAMES.monsoon, wet], [FRAMES.haze, haze]] as const) {
      if (amt > 0) c = mix(c, [c[0] + (f[k][0] - c[0]) * day, f[k][1], f[k][2]], amt);
    }
    return c;
  };
  return { top: one('top'), horizon: one('horizon') };
}

export function themeAt(s: SkyInput): Theme {
  const { top, horizon } = skyColours(s);
  const family = (dark: boolean): Frame => {
    const base = (k: Token): Lab => {
      if (dark) return mix(mix(FRAMES.night[k], FRAMES.blue[k], clamp((s.altitude - NIGHT) / (BLUE - NIGHT))), FRAMES.monsoon[k], s.wet);
      const low = s.morning ? FRAMES.sunrise : FRAMES.golden;
      return mix(mix(low[k], FRAMES.midday[k], clamp((s.altitude - (s.morning ? RISE : GOLD)) / (HIGH - RISE))), FRAMES.haze[k], s.haze);
    };
    return { top, horizon, sun: mix(mix(track(s.altitude, s.morning, 'sun'), FRAMES.monsoon.sun, s.wet), FRAMES.haze.sun, s.haze), ink: base('ink'), muted: base('muted'), surface: base('surface'), line: base('line'), accent: base('accent') };
  };
  const zone = [0, 0.125, 0.25, 0.375, TEXT_ZONE].map((t) => mix(top, horizon, t));
  const need = (f: Frame, veil: Lab) => {
    let a = 0;
    while (a < 1 && zone.some((z) => contrast(f.muted, composite(z, veil, a)) < 4.6)) a += 0.02;
    return a;
  };
  const [d, l] = [family(true), family(false)];
  const [da, la] = [need(d, DARK_VEIL), need(l, LIGHT_VEIL)];
  const dark = da === la ? contrast(d.ink, zone[2]!) > contrast(l.ink, zone[2]!) : da < la;
  return { ...(dark ? d : l), dark, veil: dark ? DARK_VEIL : LIGHT_VEIL, veilAlpha: dark ? da : la };
}

/** Strata under the city: the surface tinted a little further with each layer. */
export const STRATA = 6;
export function strata(t: Frame): Lab[] {
  return Array.from({ length: STRATA }, (_, i) => mix(mix(t.surface, t.horizon, i % 2 ? 0.2 : 0.05), t.ink, i * 0.0125));
}

/** How wet and how hazy the sky should look, from data. Missing values add nothing. */
export function skyMood(x: { rain: number | null; cloud: number | null; pm25: number | null; visibility: number | null }): { wet: number; haze: number } {
  const wet = clamp(smooth(0, 3, x.rain ?? 0) + 0.55 * smooth(70, 100, x.cloud ?? 0));
  const murk = Math.max(smooth(30, 130, x.pm25 ?? 0), (x.rain ?? 0) > 0.2 ? 0 : 0.8 * smooth(4000, 900, x.visibility ?? 1e4));
  return { wet, haze: clamp(murk) * (1 - wet * 0.7) };
}

/** Headline shape: heat adds weight, wind adds width. Ranges are capped so every line fits a phone. */
export const WGHT = [420, 780] as const;
export const WDTH = [78, 104] as const;
export const typeFor = (feels: number | null, wind: number | null) => ({
  wght: Math.round(WGHT[0] + clamp(((feels ?? 24) - 20) / 22) * (WGHT[1] - WGHT[0])),
  wdth: Math.round((WDTH[0] + clamp((wind ?? 8) / 40) * (WDTH[1] - WDTH[0])) * 10) / 10,
});
