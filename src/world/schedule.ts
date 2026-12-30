import { clamp, smooth } from '../design/palette';

/**
 * The toy city keeps hours. Everything here is imagined from the clock and the weather, never counted:
 * it decides how many little people, cars and kites to draw, and nothing in the advice reads it.
 */
export interface Conditions { h: number; altitude: number; rain: number; wind: number; feels: number; cloud: number; uv?: number }
export interface Life { traffic: number; walkers: number; runners: number; bathers: number; parasols: number; umbrellas: number; kites: number; gulls: number; balloon: number; wheel: number; fireflies: number; visitor: number }

const hump = (h: number, at: number, w: number) => { const d = Math.min(Math.abs(h - at), 24 - Math.abs(h - at)); return Math.exp(-((d / w) ** 2)); };

export function lifeAt({ h: raw, altitude, rain, wind, feels }: Conditions): Life {
  const h = ((raw % 24) + 24) % 24;
  const day = smooth(-4, 4, altitude), night = 1 - day;
  const dry = 1 - smooth(0.1, 2, rain), pleasant = dry * (1 - 0.75 * smooth(33, 42, feels)) * (1 - 0.8 * smooth(8, -4, feels)) * (1 - 0.8 * smooth(35, 60, wind));
  const awake = Math.max(day, hump(h, 20, 3.2));
  return {
    traffic: clamp(0.1 + 0.32 * day + 0.62 * hump(h, 8.8, 1.5) + 0.7 * hump(h, 18.2, 1.8) + 0.25 * hump(h, 21, 1.6)),
    walkers: clamp((0.06 + 0.5 * awake + 0.45 * hump(h, 18.5, 2)) * (0.28 + 0.72 * pleasant)),
    runners: clamp((hump(h, 6.3, 1.4) + 0.7 * hump(h, 18.3, 1.5)) * pleasant),
    bathers: clamp((0.8 * hump(h, 16.5, 2.4) + 0.45 * hump(h, 10, 2)) * day * pleasant),
    parasols: day * dry * smooth(8, 24, altitude) * smooth(16, 24, feels) * (1 - smooth(28, 42, wind)),
    umbrellas: smooth(0.15, 0.6, rain) * (1 - smooth(40, 60, wind)),
    kites: day * dry * smooth(10, 16, wind) * (1 - smooth(36, 46, wind)),
    gulls: day * (1 - smooth(2, 7, rain)) * (1 - smooth(45, 65, wind)),
    balloon: day * dry * (1 - smooth(20, 30, wind)),
    wheel: (h > 9 && h < 23.5 ? 1 : 0) * (1 - smooth(38, 50, wind)),
    fireflies: night * dry * smooth(14, 20, feels) * (1 - smooth(14, 26, wind)),
    visitor: h >= 3 && h < 4 ? 1 : 0,
  };
}
