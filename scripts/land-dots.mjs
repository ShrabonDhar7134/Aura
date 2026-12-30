// Turns Natural Earth land (public domain, via world-atlas) into evenly spread dots.
// Output: src/world/land.json, a flat list of [lat, lon, ...] in tenths of a degree.
import fs from 'node:fs';
import { feature } from 'topojson-client';

const topo = JSON.parse(fs.readFileSync(new URL('../node_modules/world-atlas/land-110m.json', import.meta.url)));
const land = feature(topo, topo.objects.land);
const polys = (land.features ?? [land]).flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
  // Fiji straddles the date line; unrolled, it would draw a false strip around the world.
  .filter((p) => { const x = p[0].map((c) => c[0]), y = p[0].map((c) => c[1]); return !(Math.max(...x) - Math.min(...x) > 300 && Math.max(...y) - Math.min(...y) < 8); });
const inRing = (r, x, y) => {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const onLand = (lon, lat) => polys.some((p) => inRing(p[0], lon, lat) && !p.slice(1).some((h) => inRing(h, lon, lat)));

const N = 26000;
const out = [];
for (let i = 0; i < N; i++) {
  const y = 1 - (2 * i + 1) / N;
  const lat = (Math.asin(y) * 180) / Math.PI;
  const lon = ((((i * 137.50776405) % 360) + 540) % 360) - 180;
  if (lat > -84 && onLand(lon, lat)) out.push(Math.round(lat * 10), Math.round(lon * 10));
}
fs.writeFileSync(new URL('../src/world/land.json', import.meta.url), JSON.stringify(out));
console.log(out.length / 2, 'land dots');
