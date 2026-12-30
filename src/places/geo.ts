export interface Spot { lat: number; lon: number }
export type Pt = [number, number];
const R = 6_371_008, rad = Math.PI / 180;

export function metres(a: Spot, b: Spot): number {
  const s = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
/** Metres east and north of an origin. Flat, which is fine across a few kilometres. */
export const local = (o: Spot) => { const kx = R * rad * Math.cos(o.lat * rad), ky = R * rad; return { to: (s: Spot): Pt => [(s.lon - o.lon) * kx, (s.lat - o.lat) * ky], from: ([x, y]: Pt): Spot => ({ lon: o.lon + x / kx, lat: o.lat + y / ky }) }; };
export const bearing = (a: Spot, b: Spot) => { const [x, y] = local(a).to(b); return (Math.atan2(x, y) / rad + 360) % 360; };

export const tileOf = (s: Spot, z: number): Pt => { const n = 2 ** z; return [Math.floor(((s.lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(s.lat * rad)) / Math.PI) / 2) * n)]; };
export const spotOf = (x: number, y: number, z: number): Spot => { const n = 2 ** z; return { lon: (x / n) * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) / rad }; };

export function toSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function toLine(p: Pt, line: Pt[]): number { let d = Infinity; for (let i = 1; i < line.length; i++) d = Math.min(d, toSegment(p, line[i - 1]!, line[i]!)); return d; }
export function inside(p: Pt, ring: Pt[]): boolean {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]!, b = ring[j]!; if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) on = !on; }
  return on;
}
export function areaOf(ring: Pt[]): number { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j]![0] * ring[i]![1] - ring[i]![0] * ring[j]![1]; return Math.abs(s / 2); }

/** Rounded the way people say distances. */
export const walkable = (m: number) => (m < 95 ? 'next to it' : m < 975 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
