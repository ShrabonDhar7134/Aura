const half = (h: number) => (((h % 24) + 24) % 24 < 12 ? 'AM' : 'PM');
const twelve = (h: number) => (Math.floor((((h % 24) + 24) % 24)) + 11) % 12 + 1;

/** "7 AM", "noon", "midnight". Whole hours only: the source data is hourly. */
export function clockHour(h: number): string {
  const x = ((Math.round(h) % 24) + 24) % 24;
  return x === 0 ? 'midnight' : x === 12 ? 'noon' : `${twelve(x)} ${half(x)}`;
}

/** Drops AM/PM only when the hour is later today and under 12 hours away, so it cannot be misread. */
export function nearHour(h: number, now: number): string {
  const s = clockHour(h);
  return h - now >= 0 && h - now < 12 && Math.floor(h / 24) === Math.floor(now / 24) ? s.replace(/ [AP]M$/, '') : s;
}

/** "5:28 PM". Only for astronomical times and the user's own clock. */
export function clockMinute(h: number): string {
  const total = Math.round((((h % 24) + 24) % 24) * 60) % 1440;
  const hh = Math.floor(total / 60);
  return `${twelve(hh)}:${String(total % 60).padStart(2, '0')} ${half(hh)}`;
}

export const span = (a: number, b: number) => {
  const [x, y] = [clockHour(a), clockHour(b)];
  return x.slice(-2) === y.slice(-2) && /M$/.test(x) ? `${x.slice(0, -3)} to ${y}` : `${x} to ${y}`;
};

export function duration(hours: number): string {
  const m = Math.max(0, Math.round(hours * 60));
  const [h, r] = [Math.floor(m / 60), m % 60];
  return h === 0 ? `${r} min` : r === 0 ? `${h} h` : `${h} h ${r} min`;
}

export const dayName = (h: number, now: number) => {
  const d = Math.floor(h / 24) - Math.floor(now / 24);
  return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : 'the day after';
};
