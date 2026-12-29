import type { KeyboardEvent } from 'react';
import type { CityWeather } from '../data/types';
import { clockHour, tempOf, verdictOf, type Units } from '../engine';
import { clock, maxHour, setTime } from '../store/time';

/** Arrows move an hour, Page keys three, Home and End jump to the day's limits. */
export function timeKeys(e: KeyboardEvent): void {
  const day = Math.floor(clock.h / 24) * 24, h = Math.floor(clock.h);
  const to = { ArrowRight: h + 1, ArrowUp: h + 1, ArrowLeft: h - 1, ArrowDown: h - 1, PageUp: h + 3, PageDown: h - 3, Home: day, End: day + 23 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  setTime(Math.min(maxHour(), Math.max(0, to)));
}

const WORDS = { good: 'good for', fair: 'fair for', hard: 'hard going for', avoid: 'a poor hour for' } as const;
export function describeHour(w: CityWeather, hour: number, u: Units, noun: string, score: number | null): string {
  const f = w.hours[hour]?.feels;
  return [clockHour(hour), f === null || f === undefined ? 'no temperature' : `feels like ${tempOf(f, u)} degrees`, score === null ? 'no advice' : `${WORDS[verdictOf(score)]} ${noun}`].join(', ');
}
