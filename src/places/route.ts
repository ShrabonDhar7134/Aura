import { bearing, local, toSegment, type Pt, type Spot } from './geo';
import type { By } from './places.config';
import type { Road } from './tiles';

export interface Step { text: string; m: number }
export interface Way { by: By; line: Spot[]; metres: number; seconds: number; steps: Step[]; /** Share of the way within 25 m of a main road, 0 to 1. Null when unknown. */ busy: number | null }

const HOST = 'https://routing.openstreetmap.de';
const CAR: Record<By, string> = { foot: 'routed-foot', bike: 'routed-bike', car: 'routed-car' };
export const routeUrl = (a: Spot, b: Spot, by: By) => `${HOST}/${CAR[by]}/route/v1/driving/${a.lon.toFixed(5)},${a.lat.toFixed(5)};${b.lon.toFixed(5)},${b.lat.toFixed(5)}?overview=full&geometries=geojson&steps=true&alternatives=2`;

interface RawStep { distance?: number; name?: string; maneuver?: { type?: string; modifier?: string; exit?: number } }
function say(s: RawStep): string {
  const on = s.name ? ` ${s.name}` : '', t = s.maneuver?.type ?? '', m = (s.maneuver?.modifier ?? '').replace('uturn', 'around');
  if (t === 'depart') return on ? `Start on${on}` : 'Start';
  if (t === 'arrive') return m === 'left' || m === 'right' ? `Arrive. It is on your ${m}` : 'Arrive';
  if (t.includes('roundabout') || t === 'rotary') return `At the roundabout, take exit ${s.maneuver?.exit ?? 1}${on && ` to${on}`}`;
  if (m === 'straight' || t === 'new name' || !m) return `Carry on${on && ` along${on}`}`;
  return `${m.startsWith('slight') ? `Bear ${m.slice(7)}` : m.startsWith('sharp') ? `Turn sharply ${m.slice(6)}` : `Turn ${m}`}${on && ` into${on}`}`;
}

export function parseWays(raw: unknown, by: By): Way[] {
  const rs = (raw as { code?: string; routes?: unknown[] } | null)?.code === 'Ok' ? ((raw as { routes?: unknown[] }).routes ?? []) : [];
  return rs.flatMap((r) => {
    const x = r as { distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] }; legs?: { steps?: RawStep[] }[] }, c = x.geometry?.coordinates;
    if (!c || c.length < 2 || typeof x.distance !== 'number' || typeof x.duration !== 'number') return [];
    const steps: Step[] = [];
    for (const s of x.legs?.flatMap((l) => l.steps ?? []) ?? []) {
      const text = say(s), m = s.distance ?? 0, last = steps.at(-1);
      // Unnamed paths come as many tiny pieces. Join what reads the same.
      if (last && (last.text === text || (text === 'Carry on' && last.text !== 'Start'))) last.m += m; else steps.push({ text, m });
    }
    return [{ by, line: c.map(([lon, lat]) => ({ lon, lat })), metres: x.distance, seconds: x.duration, steps, busy: null }];
  });
}

/** How much of a way follows main roads, sampled every 30 m. */
export function busyShare(line: Spot[], roads: Road[], o: Spot): number {
  const L = local(o), pts = line.map(L.to), main: [Pt, Pt][] = roads.filter((r) => /^(motorway|trunk|primary|secondary)$/.test(r.cls)).flatMap((r) => r.line.slice(1).map((b, i): [Pt, Pt] => [r.line[i]!, b]));
  let near = 0, all = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 30));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, p: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; all += len / n; if (main.some(([c, d]) => Math.min(c[0], d[0]) - 25 < p[0] && Math.max(c[0], d[0]) + 25 > p[0] && Math.min(c[1], d[1]) - 25 < p[1] && Math.max(c[1], d[1]) + 25 > p[1] && toSegment(p, c, d) < 25)) near += len / n; }
  }
  return all ? near / all : 0;
}

export async function findWays(a: Spot, b: Spot, by: By, roads: Road[], centre: Spot, signal?: AbortSignal): Promise<Way[]> {
  const stop = AbortSignal.timeout(15_000), r = await fetch(routeUrl(a, b, by), { signal: signal ? AbortSignal.any([signal, stop]) : stop });
  if (!r.ok) throw new Error(`route ${r.status}`);
  const ways = parseWays(await r.json(), by).map((w) => ({ ...w, busy: busyShare(w.line, roads, centre) }));
  if (!ways.length) throw new Error('no route');
  return ways;
}
/** The shortest way, and a calmer one when it really is calmer and not much longer. */
export function choose(ways: Way[]): { quick: Way; calm: Way | null } {
  const quick = ways.reduce((a, b) => (b.seconds < a.seconds ? b : a)), calm = ways.reduce((a, b) => ((b.busy ?? 1) < (a.busy ?? 1) ? b : a));
  return { quick, calm: calm !== quick && (quick.busy ?? 0) - (calm.busy ?? 0) >= 0.12 && calm.seconds <= quick.seconds * 1.4 ? calm : null };
}

/** Position and heading a share of the way along a line. */
export function along(line: Spot[], share: number): { at: Spot; heading: number } {
  const L = local(line[0]!), pts = line.map(L.to), seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1])), all = seg.reduce((a, b) => a + b, 0);
  let left = Math.max(0, Math.min(1, share)) * all, i = 0;
  while (i < seg.length - 1 && left > seg[i]!) left -= seg[i++]!;
  const t = seg[i] ? Math.min(1, left / seg[i]!) : 0, a = line[i]!, b = line[i + 1]!;
  return { at: { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t }, heading: bearing(a, b) };
}
