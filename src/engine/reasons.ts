import type { CityWeather, Hour } from '../data/types';
import { aqiBand } from './aqi';
import { dayLight, lightSpells, sunAt } from './light';
import { HEAT, UV, type FactorId } from './profiles.config';
import { clockHour, clockMinute, dayName } from './time';
import { compass, deg, km, speed, type Units } from './units';

export interface Reason { id: FactorId; label: string; explain: string }

function peak(w: CityWeather, h: number, key: 'feels' | 'uv' | 'rain' | 'pm25'): { h: number; v: number } | null {
  const end = (Math.floor(h / 24) + 1) * 24;
  let out: { h: number; v: number } | null = null;
  for (let i = Math.floor(h); i < end; i++) {
    const v = w.hours[i]?.[key];
    if (v !== null && v !== undefined && (!out || v > out.v)) out = { h: i, v };
  }
  return out;
}

export function reasonFor(id: FactorId, w: CityWeather, at: number, u: Units): Reason {
  const h = Math.min(w.hours.length - 1, Math.max(0, Math.floor(at)));
  const x: Hour = w.hours[h]!;
  const t = clockHour(h);
  const none = (what: string): Reason => ({ id, label: `No ${what}`, explain: `The forecast has no ${what} for ${t}, so AURA leaves it out of the advice.` });
  switch (id) {
    case 'heat': {
      if (x.feels === null) return none('heat data');
      const p = peak(w, h, 'feels');
      const climb = p && p.v - x.feels > 2 ? ` It climbs to ${deg(p.v, u)} by ${clockHour(p.h)}.` : ' That is about as warm as the rest of the day gets.';
      const line = x.feels >= HEAT.danger ? ` US heat guidance calls ${deg(HEAT.danger, u)} and above dangerous.` : x.feels >= HEAT.extreme ? ` Above ${deg(HEAT.extreme, u)}, long effort gets much harder.` : '';
      return { id, label: `Feels like ${deg(x.feels, u)}`, explain: `It feels like ${deg(x.feels, u)} at ${t}, counting humidity, wind and sun.${climb}${line}` };
    }
    case 'air': {
      if (x.aqi === null) return x.pm25 === null ? none('air data') : { id, label: `PM2.5 ${Math.round(x.pm25)}`, explain: 'Fine particles are available but the full index is not.' };
      return {
        id, label: `US AQI ${Math.round(x.aqi)}`,
        explain: `${aqiBand(x.aqi).name}. This is a modelled estimate over a wide area, averaged across the day${x.pm25 === null ? '' : `, with fine particles near ${Math.round(x.pm25)} µg/m³ at ${t}`}. It is not India's national AQI.`,
      };
    }
    case 'uv': {
      if (x.uv === null) return none('UV data');
      const p = peak(w, h, 'uv');
      return { id, label: `UV ${Math.round(x.uv)}`, explain: `${x.uv >= UV.protect ? `From ${UV.protect} upward, cover and sunscreen help.` : `Below ${UV.protect}, most people need no extra cover.`}${p && p.v - x.uv > 1 ? ` It peaks near ${Math.round(p.v)} around ${clockHour(p.h)}.` : ''}` };
    }
    case 'rain': {
      if (x.rain === null && x.rainChance === null) return none('rain data');
      const wet = (x.rain ?? 0) >= 0.2;
      const next = w.hours.slice(h + 1, h + 13).find((y) => (y.rain ?? 0) >= 0.2 !== wet);
      return {
        id, label: wet ? `Rain ${x.rain} mm` : x.rainChance === null ? 'Dry' : `Rain chance ${Math.round(x.rainChance)}%`,
        explain: `${wet ? `About ${x.rain} mm expected in the hour from ${t}.` : `Dry in the hour from ${t}.`}${next ? ` ${wet ? 'It should ease' : 'Rain may arrive'} around ${clockHour(next.h)}.` : ` Little change in the next 12 hours.`}`,
      };
    }
    case 'wind':
      if (x.wind === null) return none('wind data');
      return { id, label: `Wind ${speed(x.wind, u)}`, explain: `Wind from the ${compass(x.windDir ?? 0)}${x.gust === null ? '' : `, with gusts to ${speed(x.gust, u)}`}.` };
    case 'light': {
      const s = lightSpells(w).find((y) => y.to > at);
      if (!s) return { id, label: 'No golden hour', explain: 'The sun does not rise or set here in the days AURA can see.' };
      const L = dayLight(w, Math.floor(h / 24));
      // Far from any special light, darkness itself is the reason.
      if (sunAt(w, h + 0.5).altitude < -6 && s.from - at > 1.5) return { id, label: 'Dark out', explain: `The sun is well below the horizon at ${t}. First light is around ${clockMinute(s.from)}.` };
      const name = s.name === 'golden' ? 'Golden hour' : 'Blue hour';
      return { id, label: `${name} ${clockMinute(s.from)}`, explain: `${name} runs from ${clockMinute(s.from)} to ${clockMinute(s.to)} ${dayName(s.from, at)}.${L.sunset === null ? '' : ` Sunset is at ${clockMinute(L.sunset)}.`} Cloud is ${x.cloud === null ? 'unknown' : `${Math.round(x.cloud)}%`}.` };
    }
    case 'sight':
      if (x.visibility === null) return none('visibility data');
      return { id, label: `See ${km(x.visibility)}`, explain: `You should see about ${km(x.visibility)} at ${t}. ${x.visibility < 4000 ? 'Distant things will fade.' : 'Distant things should be crisp.'}` };
  }
}
