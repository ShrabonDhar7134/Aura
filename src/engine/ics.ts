import type { CityWeather } from '../data/types';
import { epochAt } from './light';

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
const esc = (s: string) => s.replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n');
/** RFC 5545 lines hold at most 75 octets; longer ones continue after a space. */
const fold = (s: string) => {
  const enc = new TextEncoder();
  let out = '';
  let n = 0;
  for (const ch of s) {
    const b = enc.encode(ch).length;
    if (n + b > 74) { out += '\r\n '; n = 1; }
    out += ch;
    n += b;
  }
  return out;
};

export function toIcs(w: CityWeather, start: number, end: number, title: string, note: string, madeAt: number): string {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AURA student concept//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${stamp(epochAt(w, start))}-${w.city.id}@aura.local`, `DTSTAMP:${stamp(madeAt)}`,
    `DTSTART:${stamp(epochAt(w, start))}`, `DTEND:${stamp(epochAt(w, end))}`,
    `SUMMARY:${esc(title)}`, `LOCATION:${esc(w.city.name)}`, `DESCRIPTION:${esc(note)}`, 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}
