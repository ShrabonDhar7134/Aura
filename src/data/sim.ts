import { averagedAqi } from '../engine/aqi';
import type { CityWeather, Sim } from './types';

export const NO_SIM: Sim = { heat: 0, wind: 0, rain: 0, uv: 0, pm25: 0 };
export const isSim = (s: Sim) => Object.values(s).some((v) => v !== 0);

const add = (v: number | null, d: number) => (v === null ? null : Math.max(0, Math.round((v + d) * 10) / 10));

/** What If Lab: returns a new forecast with the offsets applied. The original is never changed. */
export function applySim(w: CityWeather, s: Sim): CityWeather {
  if (!isSim(s)) return w;
  const hours = w.hours.map((x) => ({
    ...x,
    temp: x.temp === null ? null : x.temp + s.heat,
    feels: x.feels === null ? null : x.feels + s.heat,
    wind: add(x.wind, s.wind),
    gust: add(x.gust, s.wind * 1.5),
    rain: add(x.rain, s.rain),
    rainChance: x.rainChance === null ? null : s.rain > 0 ? Math.max(x.rainChance, 90) : x.rainChance,
    cloud: x.cloud === null ? null : s.rain > 0 ? Math.max(x.cloud, 85) : x.cloud,
    visibility: x.visibility === null ? null : Math.max(400, x.visibility / (1 + s.rain * 0.12 + Math.max(0, s.pm25) * 0.03)),
    // UV only exists in daylight, so the offset scales with the hour's own value.
    uv: x.uv === null ? null : x.uv < 0.3 ? x.uv : Math.max(0, Math.min(14, Math.round((x.uv + s.uv) * 10) / 10)),
    pm25: add(x.pm25, s.pm25),
    pm10: add(x.pm10, s.pm25 * 1.4),
  }));
  if (s.pm25 !== 0) hours.forEach((x) => (x.aqi = averagedAqi(hours, x.h) ?? x.aqi));
  return { ...w, hours };
}
