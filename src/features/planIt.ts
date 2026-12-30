import type { CityWeather } from '../data/types';
import { toIcs, type Window } from '../engine';

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Plan It: a window becomes a standard calendar file. Demo and simulated plans say so in the title. */
export function savePlan(w: CityWeather, win: Window, title: string, why: string): void {
  const demo = w.source === 'demo';
  const note = `${why} AURA rated this window ${win.score} of 100 from ${demo ? 'demo data' : 'a forecast, which can change'}. General information, not medical or safety advice.`;
  const ics = toIcs(w, win.start, win.end, demo ? `${title} (AURA demo data)` : title, note, Date.now());
  download(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `aura-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`);
}
