import { culprit, verdictOf, type Factor, type Scored, type Verdict } from './score';

export interface Window { start: number; end: number; score: number; verdict: Verdict; worst: Factor | null; hours: Scored[] }

/**
 * Averages the score over the chosen duration. Windows start on the hour, because the data is hourly.
 * A window that touches a capped hour cannot score above that cap.
 */
export function windows(scored: Scored[], minutes: number, from: number, to: number, range: [number, number]): Window[] {
  const need = minutes / 60;
  const n = Math.ceil(need);
  const out: Window[] = [];
  for (let h = Math.max(0, Math.floor(from)); h + n <= Math.min(to, scored.length); h++) {
    const hod = h % 24;
    if (hod < range[0] || hod + n > range[1]) continue;
    const part = scored.slice(h, h + n);
    if (part.some((s) => s.score === null)) continue;
    let sum = 0;
    part.forEach((s, i) => (sum += s.score! * Math.min(1, need - i)));
    const caps = part.flatMap((s) => (s.cap ? [s.cap.max] : []));
    const score = Math.round(Math.min(sum / need, ...caps));
    const low = part.reduce((a, b) => (b.score! < a.score! ? b : a));
    out.push({ start: h, end: h + need, score, verdict: verdictOf(score), worst: culprit(low), hours: part });
  }
  return out;
}

/** Best first; earlier wins a tie. With `apart`, windows never overlap so three options are really different. */
export function rank(ws: Window[], count = Infinity, apart = false): Window[] {
  const out: Window[] = [];
  for (const w of [...ws].sort((a, b) => b.score - a.score || a.start - b.start)) {
    if (out.length >= count) break;
    if (!apart || out.every((o) => Math.abs(o.start - w.start) >= Math.max(3, Math.ceil(w.end - w.start)))) out.push(w);
  }
  return out;
}
