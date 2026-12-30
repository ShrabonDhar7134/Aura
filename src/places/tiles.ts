import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { areaOf, local, spotOf, tileOf, type Pt, type Spot } from './geo';

/** Everything AURA reads from the map, in metres from the centre. The source is OpenStreetMap, through OpenFreeMap's tiles. */
export type Kind = 'park' | 'garden' | 'playground' | 'sports' | 'stadium' | 'track' | 'zoo' | 'museum' | 'library' | 'gallery' | 'cinema' | 'monument' | 'viewpoint' | 'worship' | 'castle'
  | 'water' | 'toilets' | 'cafe' | 'food' | 'ice' | 'bakery' | 'grocery' | 'market' | 'sportshop' | 'bikeshop' | 'gardenshop' | 'hardware' | 'pharmacy' | 'hospital' | 'fuel' | 'bus' | 'rail' | 'shelter';
export interface Poi extends Spot { id: string; kind: Kind; name: string | null; rank: number; p: Pt }
export interface Shape { cls: string; ring: Pt[]; area: number }
export interface Road { cls: string; line: Pt[] }
export interface Area { centre: Spot; reach: number; pois: Poi[]; green: Shape[]; water: Shape[]; roads: Road[]; /** Tiles that did not arrive. */ missing: number }

const TILEJSON = 'https://tiles.openfreemap.org/planet';
const Z = 14;

const KINDS: Record<string, Kind> = {
  'park/park': 'park', 'garden/garden': 'garden', 'playground/playground': 'playground', 'sports_centre/sports_centre': 'sports', 'stadium/stadium': 'stadium', 'stadium/track': 'track', 'pitch/athletics': 'track', 'pitch/running': 'track', 'track/track': 'track',
  'zoo/zoo': 'zoo', 'museum/museum': 'museum', 'library/library': 'library', 'art_gallery/gallery': 'gallery', 'art_gallery/arts_centre': 'gallery', 'cinema/cinema': 'cinema', 'monument/monument': 'monument', 'attraction/viewpoint': 'viewpoint', 'viewpoint/viewpoint': 'viewpoint', 'information/viewpoint': 'viewpoint', 'attraction/attraction': 'monument', 'castle/castle': 'castle', 'castle/ruins': 'castle',
  'drinking_water/drinking_water': 'water', 'toilets/toilets': 'toilets', 'cafe/cafe': 'cafe', 'restaurant/restaurant': 'food', 'fast_food/fast_food': 'food', 'ice_cream/ice_cream': 'ice', 'bakery/bakery': 'bakery', 'shop/bakery': 'bakery',
  'grocery/supermarket': 'grocery', 'shop/convenience': 'grocery', 'grocery/convenience': 'grocery', 'shop/general': 'grocery', 'shop/beverages': 'grocery', 'shop/kiosk': 'grocery', 'shop/greengrocer': 'market', 'grocery/greengrocer': 'market', 'grocery/marketplace': 'market', 'shop/marketplace': 'market',
  'shop/sports': 'sportshop', 'bicycle/bicycle': 'bikeshop', 'shop/bicycle': 'bikeshop', 'bicycle_rental/bicycle_rental': 'bikeshop', 'shop/motorcycle': 'bikeshop', 'shop/garden_centre': 'gardenshop', 'shop/florist': 'gardenshop', 'shop/hardware': 'hardware', 'shop/doityourself': 'hardware',
  'pharmacy/pharmacy': 'pharmacy', 'shop/chemist': 'pharmacy', 'hospital/hospital': 'hospital', 'hospital/clinic': 'hospital', 'fuel/fuel': 'fuel', 'bus/bus_stop': 'bus', 'bus/bus_station': 'bus', 'shelter/shelter': 'shelter',
};
const kindOf = (cls: string, sub: string): Kind | null => (cls === 'place_of_worship' ? 'worship' : cls === 'railway' && sub !== 'subway_entrance' ? 'rail' : (KINDS[`${cls}/${sub}`] ?? null));
/** Private pools, closed names and the like are not places to send someone. */
const SKIP = /\b(private|closed|demolished|construction|staff only|parking|cemetery|graveyard|artificial|decorations?|decorators?)\b/i;

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Reads one tile into `into`. Pure, so it can be tested on recorded tiles. */
export function readTile(bytes: Uint8Array, x: number, y: number, centre: Spot, into: Area, seen: Set<string>): void {
  const t = new VectorTile(new PbfReader(bytes)), L = local(centre);
  const at = (f: VectorTileFeature, px: number, py: number) => spotOf(x + px / f.extent, y + py / f.extent, Z);
  const rings = (f: VectorTileFeature): Pt[][] => f.loadGeometry().map((r) => r.map((q) => L.to(at(f, q.x, q.y))));
  const each = (name: string, fn: (f: VectorTileFeature) => void) => { const l = t.layers[name]; for (let i = 0; i < (l?.length ?? 0); i++) fn(l!.feature(i)); };
  each('poi', (f) => {
    const p = f.properties, kind = kindOf(String(p.class), String(p.subclass)), g = f.loadGeometry()[0]?.[0];
    if (!kind || !g || g.x < 0 || g.y < 0 || g.x >= f.extent || g.y >= f.extent) return;
    const name = text(p['name:en']) ?? text(p.name_en) ?? text(p.name), s = at(f, g.x, g.y);
    if (name && SKIP.test(name)) return;
    const id = `${kind}:${name ?? ''}:${s.lat.toFixed(4)},${s.lon.toFixed(4)}`;
    if (seen.has(id)) return;
    seen.add(id);
    into.pois.push({ ...s, id, kind, name, rank: Number(p.rank ?? 30), p: L.to(s) });
  });
  const shapes = (layer: string, out: Shape[], ok: (cls: string, sub: string) => boolean) => each(layer, (f) => {
    const cls = String(f.properties.class), sub = String(f.properties.subclass ?? '');
    if (f.type !== 3 || !ok(cls, sub)) return;
    for (const ring of rings(f)) { const area = areaOf(ring); if (area > 60) out.push({ cls: sub || cls, ring, area }); }
  });
  shapes('landcover', into.green, (c, s) => c === 'wood' || (c === 'grass' && s !== 'golf_course') || s === 'beach');
  shapes('water', into.water, (c) => c !== 'swimming_pool' && c !== 'pool');
  each('transportation', (f) => {
    const cls = String(f.properties.class);
    if (f.type === 2 && /^(motorway|trunk|primary|secondary|path|track)$/.test(cls)) for (const line of rings(f)) into.roads.push({ cls, line });
  });
}

let template: Promise<string> | null = null;
/** The tile address changes with each weekly build, so it is read once per visit. */
const tileUrl = () => (template ??= fetch(TILEJSON, { signal: AbortSignal.timeout(12_000) }).then(async (r) => { if (!r.ok) throw new Error(`tiles ${r.status}`); return String(((await r.json()) as { tiles: string[] }).tiles[0]); }).catch((e: unknown) => { template = null; throw e; }));

const areas = new Map<string, Promise<Area>>();
/** Nine tiles around a point: at least one tile, about 2.4 km near the equator, in every direction. */
export function loadArea(centre: Spot): Promise<Area> {
  const [x, y] = tileOf(centre, Z), key = `${x},${y}`;
  const hit = areas.get(key);
  if (hit) return hit;
  const job = (async () => {
    const url = await tileUrl(), a = spotOf(x, y, Z), into: Area = { centre, reach: Math.abs(local(centre).to({ lat: centre.lat, lon: a.lon + 360 / 2 ** Z })[0] - local(centre).to({ lat: centre.lat, lon: a.lon })[0]), pois: [], green: [], water: [], roads: [], missing: 0 }, seen = new Set<string>();
    const all = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [x + i, y + j] as const));
    const got = await Promise.allSettled(all.map(async ([i, j]) => { const r = await fetch(url.replace('{z}', String(Z)).replace('{x}', String(i)).replace('{y}', String(j)), { signal: AbortSignal.timeout(20_000) }); if (r.status === 204 || r.status === 404) return null; if (!r.ok) throw new Error(String(r.status)); return new Uint8Array(await r.arrayBuffer()); }));
    got.forEach((g, k) => { if (g.status === 'rejected') into.missing++; else if (g.value?.length) readTile(g.value, all[k]![0], all[k]![1], centre, into, seen); });
    if (into.missing === all.length) throw new Error('no tiles');
    return into;
  })();
  areas.set(key, job);
  job.catch(() => areas.delete(key));
  if (areas.size > 4) areas.delete(areas.keys().next().value!);
  return job;
}
