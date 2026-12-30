import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHENNAI } from '../src/data/cities';
import { parseRing, parseWorld, ringOf, WORLD } from '../src/data/around';
import { demoWeather } from '../src/data/demos';
import { PROFILE_IDS } from '../src/engine';
import { along, busyShare, choose, parseWays } from '../src/places/route';
import { areaOf, bearing, inside, local, metres, spotOf, tileOf, toSegment, walkable } from '../src/places/geo';
import { called, candidates, crowd, pickPlaces } from '../src/places/pick';
import { INSIDE, TASTES } from '../src/places/places.config';
import { bestWindow, makePlan, shopsFor } from '../src/places/plan';
import { parseSights, plain } from '../src/places/sights';
import { readTile, type Area } from '../src/places/tiles';

/** RECORDED: one real OpenFreeMap tile of central Chennai and one real route, saved on 30 December 2026. */
const file = (n: string) => new URL(`./fixtures/${n}`, import.meta.url);
const [X, Y] = tileOf(CHENNAI, 14);
const area: Area = { centre: CHENNAI, reach: 2400, pois: [], green: [], water: [], roads: [], missing: 0 };
readTile(new Uint8Array(readFileSync(file('chennai-tile.pbf'))), X, Y, CHENNAI, area, new Set());
const ways = parseWays(JSON.parse(readFileSync(file('chennai-route.json'), 'utf8')), 'foot');

describe('ground', () => {
  it('measures the Earth correctly', () => {
    expect(metres({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(111_195, -1);
    expect(bearing(CHENNAI, { lat: CHENNAI.lat, lon: CHENNAI.lon + 0.01 })).toBeCloseTo(90, 0);
    const L = local(CHENNAI), s = L.from([500, -300]);
    expect(metres(CHENNAI, s)).toBeCloseTo(Math.hypot(500, 300), 0);
    const [x, y] = tileOf(CHENNAI, 14), a = spotOf(x, y, 14), b = spotOf(x + 1, y + 1, 14);
    expect(a.lon <= CHENNAI.lon && CHENNAI.lon < b.lon && b.lat < CHENNAI.lat && CHENNAI.lat <= a.lat).toBe(true);
  });
  it('knows inside from outside', () => {
    const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    expect(inside([5, 5], sq)).toBe(true); expect(inside([15, 5], sq)).toBe(false); expect(areaOf(sq)).toBe(100); expect(toSegment([5, 3], [0, 0], [10, 0])).toBe(3);
    expect([walkable(40), walkable(130), walkable(1240)]).toEqual(['next to it', '150 m', '1.2 km']);
  });
});

describe('real places', () => {
  it('reads real names, shops and roads from a map tile', () => {
    const names = area.pois.map((p) => p.name);
    expect(area.pois.length).toBeGreaterThan(80);
    expect(names).toContain("People's Park");
    expect(names.some((n) => /Chennai Central/.test(n ?? ''))).toBe(true);
    expect(area.roads.length).toBeGreaterThan(20);
    for (const p of area.pois) expect(metres(CHENNAI, p)).toBeLessThan(4000);
  });
  it('never invents a place: every suggestion exists on the map', () => {
    for (const id of PROFILE_IDS) for (const x of pickPlaces(area, id)) {
      const known = area.pois.some((p) => p.id === x.id || x.name.endsWith(p.name ?? '\0')) || x.kind === 'beach';
      expect(known, `${id}: ${x.name}`).toBe(true);
      expect(x.score).toBeGreaterThanOrEqual(0); expect(x.score).toBeLessThanOrEqual(100);
      expect(Object.keys(TASTES[id].kinds)).toContain(x.kind);
    }
  });
  it('only claims reasons the map supports', () => {
    const x = pickPlaces(area, 'runner')[0]!;
    if (x.reasons.some((r) => r.startsWith('Drinking water'))) expect(x.near.water?.length).toBeGreaterThan(0);
    if (x.reasons.some((r) => r.includes('main road'))) expect(x.road).toBeGreaterThanOrEqual(250);
    if (!x.near.toilets?.length) expect(x.caution).toMatch(/toilets|main road|permission/i);
  });
  it('says when a name is borrowed', () => {
    for (const c of candidates(area, ['playground', 'garden'])) if (!area.pois.find((p) => p.id === c.id)?.name) expect(c.name).toMatch(/ near /);
    expect(called('Viewpoint near Leh Palace')).toBe('the viewpoint near Leh Palace'); expect(called("People's Park")).toBe("People's Park");
  });
  it('estimates crowds in a believable order', () => {
    const x = pickPlaces(area, 'runner')[0]!;
    expect(crowd(x, 18, 0, 90).v).toBeGreaterThan(crowd(x, 13, 2, 90).v);
    expect(crowd(x, 18, 0, 90).v).toBeGreaterThan(crowd(x, 18, 0, 10).v);
    expect(crowd(x, 2, 0, 90).level).toBe(0);
  });
});

describe('real way there', () => {
  it('reads a recorded route', () => {
    expect(ways.length).toBeGreaterThan(0);
    const w = ways[0]!;
    expect(w.metres).toBeGreaterThan(2000); expect(w.steps[0]!.text).toMatch(/^Start/); expect(w.steps.at(-1)!.text).toMatch(/^Arrive/);
    expect(w.steps.some((s) => /Road|Salai|Street/.test(s.text))).toBe(true);
    expect(along(w.line, 0).at).toEqual(w.line[0]); expect(metres(along(w.line, 1).at, w.line.at(-1)!)).toBeLessThan(1);
    const share = busyShare(w.line, area.roads, CHENNAI); expect(share).toBeGreaterThanOrEqual(0); expect(share).toBeLessThanOrEqual(1);
    expect(parseWays({ code: 'NoRoute' }, 'foot')).toEqual([]);
  });
  it('offers a calmer way only when it is worth it', () => {
    const w = ways[0]!, a = { ...w, seconds: 1000, busy: 0.7 };
    expect(choose([a, { ...w, seconds: 1150, busy: 0.3 }]).calm?.busy).toBe(0.3);
    expect(choose([a, { ...w, seconds: 2000, busy: 0.1 }]).calm).toBeNull();
    expect(choose([a, { ...w, seconds: 1050, busy: 0.65 }]).calm).toBeNull();
  });
});

describe('the plan', () => {
  const w = demoWeather('clear-dawn');
  it('is complete for all eight people, in order, and never starts in the past', () => {
    for (const id of PROFILE_IDS) {
      const x = pickPlaces(area, id)[0] ?? pickPlaces(area, 'runner')[0]!, now = 5.3, win = bestWindow(w, id, now, undefined, undefined, 25)!, p = makePlan(w, id, x, win, 25);
      expect(p.leave, id).toBeGreaterThanOrEqual(now - 0.1);
      expect(p.beats.map((b) => b.at)).toEqual([...p.beats.map((b) => b.at)].sort((a, b) => a - b));
      expect(p.carry.length, id).toBeGreaterThan(0); expect(p.after.length).toBeGreaterThan(0);
      expect(JSON.stringify(p)).not.toContain('{place}');
    }
  });
  it('uses indoor steps under a roof', () => {
    const x = { ...pickPlaces(area, 'parent')[0]!, kind: 'museum' as const }, p = makePlan(w, 'parent', x, bestWindow(w, 'parent', 8)!, 10);
    expect(p.beats.map((b) => b.text).join(' ')).not.toContain('slide');
    expect(INSIDE.museum).toBeTruthy();
  });
  it('names shops with a distance, never without', () => {
    const x = pickPlaces(area, 'runner')[0]!;
    for (const s of shopsFor(x, TASTES.runner.carry[0]!.shops)) { expect(s.name).toBeTruthy(); expect(s.m).toBeLessThanOrEqual(700); }
  });
});

describe('sights', () => {
  /** FIXTURE: hand-built in the documented MediaWiki shape. */
  const raw = { query: { pages: [{ title: 'Old Fort', extract: 'A fort.', pageimage: 'Old_Fort.jpg', thumbnail: { source: 'https://upload.wikimedia.org/x.jpg', width: 640, height: 400 }, coordinates: [{ lat: 13.08, lon: 80.27 }] }, { title: 'No text' }] } };
  const credit = { query: { pages: [{ title: 'File:Old Fort.jpg', imageinfo: [{ descriptionurl: 'https://commons.wikimedia.org/wiki/File:Old_Fort.jpg', extmetadata: { Artist: { value: '<a href="x">Asha &amp; Co</a><script>1</script>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] }] } };
  it('credits every photo, and hides one it cannot credit', () => {
    expect(parseSights(raw, credit, CHENNAI)).toHaveLength(1);
    expect(parseSights(raw, credit, CHENNAI)[0]!.photo).toMatchObject({ author: 'Asha & Co 1', licence: 'CC BY-SA 4.0' });
    expect(parseSights(raw, null, CHENNAI)[0]!.photo).toBeNull();
    expect(plain('<b>a</b>&nbsp;b')).toBe('a b');
  });
});

describe('around the world and around you', () => {
  it('reads many places at once and skips gaps', () => {
    const rows = parseWorld([{ current: { temperature_2m: 5, wind_speed_10m: 10, precipitation: 0 } }, { current: {} }], WORLD);
    expect(rows).toHaveLength(1); expect(rows[0]!.city.id).toBe(WORLD[0]!.id);
  });
  it('puts eight points 60 km away', () => {
    const pts = ringOf(CHENNAI); expect(pts).toHaveLength(8);
    for (const p of pts) expect(metres(CHENNAI, p) / 1000).toBeCloseTo(60, 0);
    expect(parseRing([{ current: {} }], pts)).toBeNull();
    expect(parseRing([20, 1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ current: { pm2_5: v } })), pts)?.sides[0]).toMatchObject({ bearing: 0, pm25: 1 });
  });
});
