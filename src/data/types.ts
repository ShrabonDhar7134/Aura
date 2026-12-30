/** The one internal weather model. Components never see raw API data. */

export type Maybe = number | null;

export interface City {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
}

/**
 * One hour bucket: the hour that STARTS at `h`.
 * Open-Meteo reports rain and UV for the preceding hour, so normalising shifts those two back.
 */
export interface Hour {
  /** Hours since 00:00 on day one, in the city's own time. */
  h: number;
  temp: Maybe;
  feels: Maybe;
  humidity: Maybe;
  rain: Maybe;
  rainChance: Maybe;
  code: Maybe;
  cloud: Maybe;
  /** Metres. */
  visibility: Maybe;
  /** km/h */
  wind: Maybe;
  /** Degrees the wind blows FROM. */
  windDir: Maybe;
  gust: Maybe;
  uv: Maybe;
  /** Official-style US AQI. Particles are averaged over 24 h, so it moves slowly. */
  aqi: Maybe;
  pm25: Maybe;
  pm10: Maybe;
  o3: Maybe;
  no2: Maybe;
}

export type Source = 'live' | 'cache' | 'demo';

export interface CityWeather {
  city: City;
  source: Source;
  /** Who made the forecast shown. */
  provider?: 'open-meteo' | 'met-norway';
  /** How far a second, independent forecast differs over the next hours. Absent when only one answered. */
  check?: { hours: number; tempGap: number; rainSplit: number };
  demoId?: string;
  /** Epoch ms when the data was fetched. */
  fetchedAt: number;
  /** Epoch ms of 00:00 on day one, in the city's own time. */
  dayStart: number;
  utcOffsetSec: number;
  timezone: string;
  hours: Hour[];
  /** True when the air-quality request failed but the forecast worked. */
  airMissing: boolean;
  /** Demo scenarios freeze the clock at this hour. */
  frozenNow?: number;
  /** Set in the offline preview: real data, recorded on this day. */
  recorded?: string;
}

/** Offsets applied by the What If Lab. */
export interface Sim {
  heat: number;
  wind: number;
  rain: number;
  uv: number;
  pm25: number;
}

export type LoadError = 'offline' | 'api' | 'expired';
