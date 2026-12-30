import type { ProfileId } from '../engine';
import { inside, metres, toLine, toSegment, walkable, type Pt, type Spot } from './geo';
import { RUSH, TASTES, type Spotkind } from './places.config';
import type { Area, Kind, Poi, Road, Shape } from './tiles';

export interface Near { poi: Poi; m: number }
export interface Place extends Spot {
  id: string; kind: Spotkind; name: string; p: Pt;
  /** Straight-line metres from you. */
  m: number;
  /** Share of the 250 m around it that is green on the map, 0 to 1. */
  green: number;
  /** Metres to a main road and to open water. Infinity when none is in the area. */
  road: number; shore: number;
  near: Partial<Record<Kind, Near[]>>;
  /** Shops, stalls and cafes within 400 m, which draw people. */
  bustle: number;
}
export interface Pick extends Place { score: number; reasons: string[]; caution: string | null }

const MAIN = /^(motorway|trunk|primary|secondary)$/;
const KIND_WORD: Record<Spotkind, string> = {
  park: 'Park', garden: 'Garden', playground: 'Playground', sports: 'Sports centre', stadium: 'Stadium', track: 'Running track', zoo: 'Zoo', museum: 'Museum', library: 'Library', gallery: 'Gallery', cinema: 'Cinema', monument: 'Landmark', viewpoint: 'Viewpoint', worship: 'Place of worship', castle: 'Historic site',
  water: 'Drinking water', toilets: 'Toilets', cafe: 'Café', food: 'Food', ice: 'Ice cream', bakery: 'Bakery', grocery: 'Shop', market: 'Market', sportshop: 'Sports shop', bikeshop: 'Bike shop', gardenshop: 'Plant shop', hardware: 'Hardware shop', pharmacy: 'Pharmacy', hospital: 'Clinic or hospital', fuel: 'Fuel', bus: 'Bus stop', rail: 'Station', shelter: 'Shelter', beach: 'Beach',
};
/** A borrowed name reads as a phrase: "the viewpoint near Maramma Temple". */
export const called = (name: string) => (/^(The beach|[A-Z][a-z ]+ near )/.test(name) ? `${name.startsWith('The ') ? 't' : `the ${name[0]!.toLowerCase()}`}${name.slice(1)}` : name);
export const kindWord = (k: Spotkind) => KIND_WORD[k];

const box = (pts: Pt[]) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d] as const; };
type Boxed<T> = T & { b: ReturnType<typeof box> };
const outBy = ([x, y]: Pt, [a, b, c, d]: ReturnType<typeof box>) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d));

/** Everything about a spot that the map can tell. */
export function survey(area: Area) {
  const green: Boxed<Shape>[] = area.green.map((s) => ({ ...s, b: box(s.ring) })), water: Boxed<Shape>[] = area.water.filter((s) => s.area > 2500).map((s) => ({ ...s, b: box(s.ring) }));
  const roads: Boxed<Road>[] = area.roads.filter((r) => MAIN.test(r.cls)).map((r) => ({ ...r, b: box(r.line) }));
  const toRoad = (p: Pt) => { let d = Infinity; for (const r of roads) if (outBy(p, r.b) < d) d = Math.min(d, toLine(p, r.line)); return d; };
  const toShore = (p: Pt) => { let d = Infinity; for (const s of water) { if (outBy(p, s.b) >= d) continue; if (inside(p, s.ring)) return 0; for (let i = 0, j = s.ring.length - 1; i < s.ring.length; j = i++) d = Math.min(d, toSegment(p, s.ring[j]!, s.ring[i]!)); } return d; };
  const isGreen = (p: Pt) => green.some((s) => outBy(p, s.b) === 0 && inside(p, s.ring));
  /** A sunflower of 48 sample points within 250 m. */
  const greenery = (p: Pt) => { let n = 0; for (let i = 0; i < 48; i++) { const r = 250 * Math.sqrt((i + 0.5) / 48), a = i * 2.39996; if (isGreen([p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)])) n++; } return n / 48; };
  const gap = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const around = (p: Pt, reach = 700) => {
    const out: Partial<Record<Kind, Near[]>> = {};
    for (const poi of area.pois) { const m = gap(p, poi.p); if (m <= reach && m > 0) (out[poi.kind] ??= []).push({ poi, m }); }
    for (const l of Object.values(out)) l.sort((a, b) => a.m - b.m || (a.poi.name ? -1 : 1));
    return out;
  };
  const look = (s: Spot & { p: Pt; id: string; kind: Spotkind; name: string }): Place => {
    const near = around(s.p);
    const bustle = (['cafe', 'food', 'market', 'grocery', 'ice', 'bakery', 'rail'] as Kind[]).reduce((n, k) => n + (near[k]?.filter((x) => x.m <= 400).length ?? 0), 0);
    return { ...s, m: Math.hypot(...s.p), green: greenery(s.p), road: toRoad(s.p), shore: toShore(s.p), near, bustle };
  };
  return { look, around, toRoad };
}

/** Turns map objects into places a person could be sent to. Unnamed ones borrow a name from a neighbour, and say so. */
export function candidates(area: Area, kinds: Spotkind[]): (Spot & { p: Pt; id: string; kind: Spotkind; name: string })[] {
  const named = area.pois.filter((x) => x.name), out: (Spot & { p: Pt; id: string; kind: Spotkind; name: string })[] = [];
  const by = (p: Pt) => named.filter((x) => ['park', 'monument', 'museum', 'rail', 'worship', 'stadium', 'library'].includes(x.kind)).map((x) => ({ x, m: Math.hypot(x.p[0] - p[0], x.p[1] - p[1]) })).sort((a, b) => a.m - b.m)[0];
  for (const q of area.pois) {
    if (!kinds.includes(q.kind)) continue;
    const n = q.name ? null : by(q.p);
    if (!q.name && (!['playground', 'viewpoint', 'garden', 'track', 'shelter'].includes(q.kind) || !n || n.m > 450)) continue;
    const { id, kind, lat, lon, p } = q;
    // A name can be a building inside another place of the same name. Keep one.
    const name = q.name ?? `${KIND_WORD[kind]} near ${n!.x.name}`;
    if (out.some((o) => o.name === name && Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 900)) continue;
    out.push({ id, kind, lat, lon, p, name });
  }
  if (kinds.includes('beach')) {
    // A beach is an area with no label in the tiles, so its nearest edge to you stands for it.
    const spots = area.green.filter((s) => s.cls === 'beach' && s.area > 8000).flatMap((s) => { const c = s.ring.reduce((a, b) => (Math.hypot(...b) < Math.hypot(...a) ? b : a)); return [{ p: c, area: s.area }]; }).sort((a, b) => Math.hypot(...a.p) - Math.hypot(...b.p));
    const kx = area.centre, kept: Pt[] = [];
    for (const { p } of spots) {
      if (kept.length >= 3 || kept.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1200)) continue;
      const n = by(p);
      kept.push(p);
      const lat = kx.lat + p[1] / 111_194.9, lon = kx.lon + p[0] / (111_194.9 * Math.cos((kx.lat * Math.PI) / 180));
      out.push({ id: `beach:${lat.toFixed(4)},${lon.toFixed(4)}`, kind: 'beach', lat, lon, p, name: n && n.m < 900 ? `Beach near ${n.x.name}` : 'The beach' });
    }
  }
  return out;
}

const within = (m: number, [lo, hi]: [number, number]) => (m < lo ? 0.6 + 0.4 * (m / Math.max(1, lo)) : m <= hi ? 1 : Math.max(0, 1 - (m - hi) / hi));
const LIKE: Partial<Record<Kind, string>> = { water: 'Drinking water', toilets: 'Toilets', ice: 'Ice cream', pharmacy: 'A pharmacy', cafe: 'A café', fuel: 'Fuel', shelter: 'A shelter', hospital: 'A clinic or hospital', hardware: 'A hardware shop', market: 'A market', grocery: 'A shop', food: 'Food', bikeshop: 'A bike shop', rail: 'A station' };

export function judge(x: Place, profile: ProfileId): Pick {
  const t = TASTES[profile], like = t.kinds[x.kind] ?? 0.2;
  const calm = Math.min(1, x.road / 300), shore = Math.max(0, 1 - x.shore / 600), help = t.near.length ? t.near.filter((k) => x.near[k]?.length).length / t.near.length : 0;
  const parts = [[like, 2.2], [within(x.m, t.far), 1.6], [Math.min(1, x.green * 1.6), t.green], [calm, t.quiet], [shore, t.water], [help, 0.8]] as const;
  const score = Math.round((100 * parts.reduce((s, [v, w]) => s + v * w, 0)) / parts.reduce((s, [, w]) => s + w, 0));
  const reasons: string[] = [];
  if (t.quiet > 0 && x.road >= 250 && x.road < Infinity) reasons.push(`${walkable(x.road)} from the nearest main road`);
  if (t.green > 0 && x.green >= 0.45) reasons.push('Mostly green around it'); else if (t.green > 0 && x.green >= 0.2) reasons.push('Some green around it');
  if (t.water > 0 && x.shore <= 350) reasons.push(x.shore < 95 ? 'By the water' : `Water ${walkable(x.shore)} away`);
  for (const k of t.near) { const n = x.near[k]?.[0]; if (n && LIKE[k] && reasons.length < 4) reasons.push(`${LIKE[k]} ${n.m < 95 ? 'right there' : `${walkable(n.m)} away`}`); }
  const caution = t.quiet > 0.5 && x.road < 80 ? 'Close to a main road, so expect traffic air' : x.kind === 'stadium' || x.kind === 'sports' ? 'You may need permission or a ticket to enter' : t.near.includes('toilets') && !x.near.toilets?.length ? 'No toilets on the map within 700 m' : null;
  return { ...x, score, reasons, caution };
}

/** The best few places, never two of them side by side. */
export function pickPlaces(area: Area, profile: ProfileId, indoors = false, count = 6): Pick[] {
  const t = TASTES[profile], s = survey(area), kinds = (indoors ? t.inside : (Object.keys(t.kinds) as Spotkind[]));
  const soon = candidates(area, kinds).filter((c) => Math.hypot(...c.p) <= Math.max(t.far[1] * 1.8, 2200));
  // Look closely only at the likeliest few dozen, so a dense city stays quick on a phone.
  const list = soon.sort((a, b) => (t.kinds[b.kind] ?? 0.4) * within(Math.hypot(...b.p), t.far) - (t.kinds[a.kind] ?? 0.4) * within(Math.hypot(...a.p), t.far)).slice(0, 36).map((c) => judge(s.look(c), profile)).sort((a, b) => b.score - a.score || a.m - b.m);
  const out: Pick[] = [];
  for (const x of list) { if (out.length >= count) break; if (out.every((o) => Math.hypot(o.p[0] - x.p[0], o.p[1] - x.p[1]) > 180)) out.push(x); }
  return out;
}

export interface Crowd { /** 0 to about 1. */ v: number; level: 0 | 1 | 2; word: 'Usually quiet' | 'Some people' | 'Usually busy'; why: string }
/** An ESTIMATE from the hour, the day, the weather and what is nearby. No free live source of crowd counts exists. */
export function crowd(x: Pick | Place, hod: number, weekday: number, comfort: number | null): Crowd {
  const type = x.kind === 'rail' ? 'transit' : ['museum', 'monument', 'castle', 'zoo', 'viewpoint', 'gallery', 'library', 'cinema'].includes(x.kind) ? 'visit' : ['market', 'gardenshop', 'cafe', 'food'].includes(x.kind) ? 'shop' : 'open';
  const weekend = weekday === 0 || weekday === 6, h = Math.floor(hod) % 24, base = RUSH[type][h]!;
  const day = type === 'transit' ? (weekend ? 0.6 : 1) : weekend ? 1.3 : 0.9, place = 0.75 + Math.min(0.45, x.bustle / 60), sky = type === 'transit' || comfort === null ? 1 : 0.55 + 0.5 * (comfort / 100);
  const v = base * day * place * sky, level = v < 0.3 ? 0 : v < 0.62 ? 1 : 2;
  const why = [base >= 0.6 ? 'a popular hour' : base <= 0.25 ? 'an off-peak hour' : 'an average hour', weekend ? 'a weekend' : 'a weekday', x.bustle >= 15 ? 'many shops and stalls close by' : x.bustle >= 4 ? 'a few shops close by' : 'little else close by'];
  return { v, level, word: (['Usually quiet', 'Some people', 'Usually busy'] as const)[level], why: `${why[0]}, ${why[1]}, ${why[2]}` };
}
export const distanceTo = (a: Spot, b: Spot) => metres(a, b);
