import { FRAMES, skyMood, smooth, strata, themeAt, toHex, toRgb, typeFor, type Theme } from '../design/palette';
import { sunAt } from '../engine/light';
import type { CityWeather } from '../data/types';
import { clock, onClock } from '../store/time';
import { useStore } from '../store/store';
import { onToys, toybox } from './toybox';

export interface Env {
  theme: Theme;
  altitude: number;
  /** Degrees clockwise from north. */
  azimuth: number;
  cloud: number;
  wet: number;
  haze: number;
  rain: number;
  wind: number;
  windDir: number;
  feels: number;
  humidity: number;
  visibility: number;
  pm25: number;
}
type Key = 'cloud' | 'rain' | 'wind' | 'windDir' | 'feels' | 'humidity' | 'visibility' | 'pm25';

/** Blends between two hours for the picture only. Numbers on screen always show the hour itself. */
function sample(w: CityWeather | null, h: number, k: Key): number | null {
  const x = w?.hours[Math.max(0, Math.floor(h - 0.5))]?.[k] ?? null;
  const y = w?.hours[Math.min((w?.hours.length ?? 1) - 1, Math.max(0, Math.floor(h + 0.5)))]?.[k] ?? null;
  if (x === null || y === null || k === 'windDir') return y ?? x;
  const t = h - 0.5 - Math.floor(h - 0.5);
  return x + (y - x) * t;
}

const NOWHERE = { utcOffsetSec: 19_800 };

export function envFor(w: CityWeather | null, h: number, space = false): Env {
  const { city } = useStore.getState();
  // Without a forecast the sun is still real: only its position is drawn, no weather is invented.
  const place = w ?? { city, utcOffsetSec: NOWHERE.utcOffsetSec, dayStart: Date.now() - h * 3_600_000 };
  const sun = sunAt(place, h);
  const g = (k: Key) => sample(w, h, k);
  const [rain, cloud, pm25, visibility] = [g('rain'), g('cloud'), g('pm25'), g('visibility')];
  const { wet, haze } = skyMood({ rain, cloud, pm25, visibility });
  const theme = space ? { ...FRAMES.night, dark: true, veil: FRAMES.night.top, veilAlpha: 0 } : themeAt({ altitude: sun.altitude, morning: (((h % 24) + 24) % 24) < 12, wet, haze });
  return { theme, altitude: sun.altitude, azimuth: sun.azimuth, cloud: (cloud ?? 15) / 100, wet, haze, rain: rain ?? 0, wind: g('wind') ?? 6, windDir: g('windDir') ?? 90, feels: g('feels') ?? 24, humidity: g('humidity') ?? 60, visibility: visibility ?? 12_000, pm25: pm25 ?? 0 };
}

export const env: { a: Env; b: Env | null } = { a: envFor(null, 12), b: null };
/** Set by City Duel: the second city's sky. */
export const duel: { weather: CityWeather | null; h: () => number } = { weather: null, h: () => 0 };

const subs = new Set<() => void>();
export const onEnv = (f: () => void): (() => void) => { subs.add(f); return () => void subs.delete(f); };

/** Lays the Explore screen's play weather over the real hour. Only the picture sees it. */
function play(e: Env): Env {
  const t = toybox.weather;
  if (!Object.keys(t).length) return e;
  const rain = t.rain ?? e.rain, cloud = t.cloud ?? e.cloud, visibility = t.visibility ?? e.visibility;
  const { wet, haze } = skyMood({ rain, cloud: cloud * 100, pm25: e.pm25, visibility });
  return { ...e, rain, cloud, visibility, wind: t.wind ?? e.wind, wet, haze, theme: themeAt({ altitude: e.altitude, morning: clock.h % 24 < 12, wet, haze }) };
}

let queued = 0;
let space = false;
let lastIcon = '';
export function setSpace(v: boolean): void { if (space !== v) { space = v; refreshEnv(); } }

function paint(): void {
  queued = 0;
  const { weather } = useStore.getState();
  env.a = play(envFor(weather, clock.h, space));
  env.b = duel.weather && envFor(duel.weather, duel.h());
  const { theme: t, feels, wind } = env.a;
  const css = document.documentElement.style;
  for (const k of ['top', 'horizon', 'sun', 'ink', 'muted', 'surface', 'line', 'accent'] as const) css.setProperty(`--${k}`, toHex(t[k]));
  strata(t).forEach((c, i) => css.setProperty(`--s${i}`, toHex(c)));
  const [r, g, b] = toRgb(t.veil).map((v) => Math.round(v * 255));
  css.setProperty('--veil', `rgb(${r} ${g} ${b} / ${t.veilAlpha.toFixed(2)})`);
  css.setProperty('--night', smooth(2, -6, env.a.altitude).toFixed(2));
  css.setProperty('--haze', env.a.haze.toFixed(2));
  const type = typeFor(weather ? feels : null, weather ? wind : null);
  css.setProperty('--wght', String(type.wght));
  css.setProperty('--wdth', String(type.wdth));
  css.colorScheme = t.dark ? 'dark' : 'light';
  document.documentElement.toggleAttribute('data-dark', t.dark);
  chrome(toHex(t.top), toHex(t.horizon), toHex(t.sun));
  subs.forEach((f) => f());
}

/** Living detail: the browser bar and the tab icon wear the current sky. */
let iconTimer = 0;
function chrome(top: string, horizon: string, sun: string): void {
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', top);
  const key = top + horizon;
  if (key === lastIcon) return;
  lastIcon = key;
  clearTimeout(iconTimer);
  iconTimer = window.setTimeout(() => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${horizon}"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="url(#a)"/><circle cx="16" cy="17" r="7" fill="${sun}"/><path d="M0 21h32v3a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8z" fill="${top}"/></svg>`;
    document.getElementById('favicon')?.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(svg)}`);
  }, 400);
}

export function refreshEnv(): void { if (!queued) queued = requestAnimationFrame(paint); }

export function startEnv(): () => void {
  paint();
  const a = onClock(refreshEnv);
  const b = useStore.subscribe((s, p) => { if (s.weather !== p.weather || s.city !== p.city) refreshEnv(); });
  const c = onToys(refreshEnv);
  return () => { a(); b(); c(); cancelAnimationFrame(queued); queued = 0; };
}
