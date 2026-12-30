import { clockMinute, compass, dayLight, km, speed, deg, type Units } from '../engine';
import type { CityWeather } from './types';

export const FIND_IDS = ['tower', 'boat', 'lighthouse', 'wheel', 'tram', 'car', 'walker', 'tree', 'sun', 'cloud', 'gull', 'balloon', 'dolphin', 'parasol', 'turbine', 'kite', 'umbrella', 'rainbow', 'moon', 'star', 'firefly', 'lantern', 'firework', 'visitor'] as const;
export type FindId = (typeof FIND_IDS)[number];
export type FindGroup = 'Any time' | 'By day' | 'In the weather' | 'After dark';
/** `show` tells the city what it needs for this find to appear. */
export interface Find { name: string; group: FindGroup; hint: string; show?: { at?: 'day' | 'late' | 'night' | 'three' | 'low'; rain?: number; wind?: number; clear?: boolean } }

export const FINDS: Record<FindId, Find> = {
  tower: { name: 'A tall building', group: 'Any time', hint: 'Tap one. The whole block feels it.' },
  boat: { name: 'A sailing boat', group: 'Any time', hint: 'Out on the water, leaning with the wind.' },
  lighthouse: { name: 'The lighthouse', group: 'Any time', hint: 'Red stripe, end of the jetty.' },
  wheel: { name: 'The big wheel', group: 'Any time', hint: 'It turns until late, unless it is blowing.' },
  tram: { name: 'The coast tram', group: 'Any time', hint: 'Follow the shore road.' },
  car: { name: 'A small car', group: 'Any time', hint: 'Rush hour helps.' },
  walker: { name: 'Someone out walking', group: 'Any time', hint: 'Look along the promenade.' },
  tree: { name: 'A park tree', group: 'Any time', hint: 'Green, among the blocks.' },
  sun: { name: 'The sun', group: 'By day', hint: 'You have dragged it. Now tap it.', show: { at: 'day', clear: true } },
  cloud: { name: 'A cloud you can squeeze', group: 'By day', hint: 'The solid ones, over the towers.', show: { at: 'day' } },
  gull: { name: 'The gulls', group: 'By day', hint: 'They circle the harbour, and startle.', show: { at: 'day', clear: true } },
  balloon: { name: 'The hot-air balloon', group: 'By day', hint: 'Only on calm, dry days.', show: { at: 'day', clear: true, wind: 5 } },
  dolphin: { name: 'Two dolphins', group: 'By day', hint: 'Tap the open sea and wait a breath.' },
  parasol: { name: 'A beach parasol', group: 'By day', hint: 'They open when the sun gets high.', show: { at: 'day', clear: true, wind: 8 } },
  turbine: { name: 'A wind turbine', group: 'In the weather', hint: 'Far right, out in the water.' },
  kite: { name: 'A kite', group: 'In the weather', hint: 'Needs a dry day with some wind.', show: { at: 'day', clear: true, wind: 24 } },
  umbrella: { name: 'An umbrella in the rain', group: 'In the weather', hint: 'What does everyone carry when it pours?', show: { at: 'day', rain: 4, wind: 12 } },
  rainbow: { name: 'A rainbow', group: 'In the weather', hint: 'A low sun and a light shower.', show: { at: 'low', rain: 1.4, wind: 10 } },
  moon: { name: 'The moon', group: 'After dark', hint: 'Showing its real phase.', show: { at: 'night', clear: true } },
  star: { name: 'A shooting star', group: 'After dark', hint: 'Double-tap a dark sky.', show: { at: 'night', clear: true } },
  firefly: { name: 'Fireflies', group: 'After dark', hint: 'Warm, still nights, near the trees.', show: { at: 'night', clear: true, wind: 4 } },
  lantern: { name: 'Paper lanterns', group: 'After dark', hint: 'You will have to let them go yourself.', show: { at: 'night', clear: true, wind: 6 } },
  firework: { name: 'Fireworks', group: 'After dark', hint: 'You will have to light them yourself.', show: { at: 'night', clear: true } },
  visitor: { name: 'Something that is not a bird', group: 'After dark', hint: 'Be awake at three in the morning.', show: { at: 'three', clear: true } },
};

/** One true sentence for each thing, read from the hour on screen. */
export function factFor(id: FindId, w: CityWeather, hour: number, u: Units, moon: string): string {
  const x = w.hours[hour];
  const L = dayLight(w, Math.floor(hour / 24));
  const none = 'The forecast is missing this for the hour shown.';
  if (!x) return none;
  const wind = x.wind === null ? null : `${speed(x.wind, u)} from the ${compass(x.windDir ?? 0)}`;
  switch (id) {
    case 'tower': return x.temp === null ? none : `${deg(x.temp, u)} in the shade${x.feels === null ? '' : `, and it feels like ${deg(x.feels, u)}`}.`;
    case 'boat': return wind ? `Sailing in ${wind}.` : none;
    case 'lighthouse': return x.visibility === null ? none : `From the top you could see about ${km(x.visibility)}.`;
    case 'wheel': return x.gust === null ? none : `Gusts reach ${speed(x.gust, u)}. In this toy city it stops near ${speed(45, u)}.`;
    case 'tram': return x.rainChance === null ? none : `${Math.round(x.rainChance)}% chance of rain while you wait for one.`;
    case 'car': return x.visibility === null ? none : x.visibility < 4000 ? `Lights on. The view fades after ${km(x.visibility)}.` : 'Clear road ahead. Traffic here is imagined, not measured.';
    case 'walker': return x.feels === null ? none : `Out in ${deg(x.feels, u)}. The crowd is imagined from the hour and the weather.`;
    case 'tree': return x.humidity === null ? none : `Leaves in ${Math.round(x.humidity)}% humidity.`;
    case 'sun': return x.uv === null ? none : `UV ${Math.round(x.uv)} right now.${L.sunset === null ? '' : ` It sets at ${clockMinute(L.sunset)}.`}`;
    case 'cloud': return x.cloud === null ? none : `Cloud covers ${Math.round(x.cloud)}% of the real sky.`;
    case 'gull': return wind ? `Riding ${wind}.` : none;
    case 'balloon': return wind ? `Real balloons like very light wind. This is ${wind}.` : none;
    case 'dolphin': return 'Just visiting. No forecast covers them.';
    case 'parasol': return x.uv === null ? none : x.uv >= 3 ? `UV ${Math.round(x.uv)}. Shade is a good idea.` : `UV ${Math.round(x.uv)}. More for show than for shade.`;
    case 'turbine': return wind ? `Turning in ${wind}.` : none;
    case 'kite': return wind ? `Flying in ${wind}.` : none;
    case 'umbrella': return x.rain === null ? none : (x.rain ?? 0) > 0.1 ? `${x.rain} mm in the hour shown.` : 'This rain is pretend. The forecast hour is dry.';
    case 'rainbow': return 'Always opposite the sun, and only when it is below about 42°.';
    case 'moon': return `${moon} on this date.`;
    case 'star': return x.cloud === null ? 'A wish, then.' : `The real sky has ${Math.round(x.cloud)}% cloud.`;
    case 'firefly': return 'They like warm, damp, windless nights. Dark ones too.';
    case 'lantern': return 'Digital ones only. Real ones are a fire risk and hurt wildlife.';
    case 'firework': return 'No smoke, no noise for the dogs, no effect on the AQI.';
    case 'visitor': return 'It asked for the wind speed and left.';
  }
}
