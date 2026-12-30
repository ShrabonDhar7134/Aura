import type { ProfileId } from '../engine';
import type { Frame } from './useToy';
import { clamp01, lerp, random } from './useToy';

/** What a live picture may know: the hour's light and weather, and how recently it was touched (1 fading to 0). */
export interface Scene { f: Frame; night: number; rain: number; wind: number; feels: number; pm: number; cloud: number; visibility: number; top: string; hor: string; sun: string; kick: number; clicks: number; run: number; mem: Record<string, number> }
type P = [number, number];
type Draw = (s: Scene) => void;

const N = Array.from({ length: 200 }, random(91));
const r = (i: number) => N[((Math.floor(i) % 200) + 200) % 200]!;
const SKIN = '#a96b45', DARK = '#1d2b33';

/** Night dims painted things without turning them grey. */
const dim = (c: string, n: number, by = 0.62) => `color-mix(in oklab, ${c}, #0b1f33 ${Math.round(n * by * 100)}%)`;
const limb = (g: CanvasRenderingContext2D, c: string, w: number, ...p: P[]) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const dot = (g: CanvasRenderingContext2D, c: string, x: number, y: number, a: number, b = a, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); };
const box = (g: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number, q: number | number[] = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, q); g.fill(); };
/** Two-bone limb: hip or shoulder, bend and foot, from angles measured from straight down. */
const reach = (x: number, y: number, a: number, b: number, l: number): [P, P, P] => { const k: P = [x + Math.sin(a) * l, y + Math.cos(a) * l]; return [[x, y], k, [k[0] + Math.sin(b) * l, k[1] + Math.cos(b) * l]]; };
const strip = (n: number, gap: number, shift: number, w: number, f: (x: number, i: number) => void) => { const first = Math.floor(shift / gap) - 1; for (let i = first; i < first + Math.ceil(w / gap) + n; i++) f(i * gap - shift, i); };

function sky({ f: { g, w, h, t }, night, cloud, sun, top, hor, wind }: Scene, ground: number) {
  const s = g.createLinearGradient(0, 0, 0, ground); s.addColorStop(0, top); s.addColorStop(1, hor); g.fillStyle = s; g.fillRect(0, 0, w, h);
  if (night > 0.5) { g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { g.globalAlpha = (night - 0.5) * (0.6 + 0.4 * Math.sin(t * 2 + i)) * (1 - cloud * 0.8); g.fillRect(r(i) * w, r(i + 70) * ground * 0.7, 2, 2); } g.globalAlpha = 1; dot(g, '#f3efdf', w * 0.8, h * 0.2, h * 0.055); dot(g, top, w * 0.8 + h * 0.024, h * 0.185, h * 0.05); }
  else { g.globalAlpha = 0.35; dot(g, sun, w * 0.8, h * 0.24, h * 0.13); g.globalAlpha = 1; dot(g, sun, w * 0.8, h * 0.24, h * 0.085); }
  const cs = 2 + Math.round(cloud * 5);
  g.globalAlpha = 0.85; for (let i = 0; i < cs; i++) { const x = ((r(i + 20) * w * 1.4 + t * (4 + wind * 0.5)) % (w * 1.4)) - w * 0.2, y = h * (0.1 + r(i + 30) * 0.24), z = h * (0.03 + r(i + 40) * 0.025), c = dim('#ffffff', night, 0.8); dot(g, c, x, y, z * 2.4, z * 0.8); dot(g, c, x - z, y - z * 0.6, z); dot(g, c, x + z * 0.6, y - z * 0.8, z * 1.25); } g.globalAlpha = 1;
}
function skyline({ f: { g, w, h }, night }: Scene, base: number, shift: number, c: string, size = 1) {
  strip(3, 46 * size, shift, w, (x, i) => { const b = h * (0.09 + r(i * 3) ** 2 * 0.24) * size, bw = 40 * size; g.fillStyle = c; g.fillRect(x, base - b, bw, b); g.fillStyle = night > 0.4 ? '#ffd790' : 'rgb(255 255 255 / 0.28)'; for (let y = base - b + 8; y < base - 8; y += 13) for (let q = 0; q < 3; q++) if (r(i * 7 + y + q * 5) > (night > 0.4 ? 0.45 : 0.3)) g.fillRect(x + 7 * size + q * 11 * size, y, 4.5 * size, 6); });
}
function weather({ f: { g, w, h, t }, rain, wind }: Scene) {
  if (rain < 0.1) return;
  g.strokeStyle = 'rgb(235 247 255 / 0.65)'; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i < Math.min(130, 26 + rain * 13); i++) { const v = 1.2 + r(i) * 0.6, y = ((r(i + 9) + t * v) % 1) * (h + 40) - 20, x = ((r(i + 50) * 1.3 + t * wind * 0.004) % 1.3) * w - y * wind * 0.004; g.moveTo(x, y); g.lineTo(x - wind * 0.18, y - 16); } g.stroke();
}
/** Head, hair and a small face looking right. */
function head(g: CanvasRenderingContext2D, x: number, y: number, z: number, hair: string, skin = SKIN) { dot(g, hair, x - z * 0.14, y - z * 0.16, z * 1.06); dot(g, skin, x + z * 0.1, y + z * 0.08, z * 0.94, z * 0.92); g.fillStyle = hair; g.beginPath(); g.arc(x - z * 0.05, y - z * 0.12, z * 1.03, Math.PI * 0.86, Math.PI * 1.86); g.quadraticCurveTo(x, y - z * 0.2, x - z * 0.7, y + z * 0.4); g.fill(); dot(g, DARK, x + z * 0.6, y + z * 0.06, z * 0.09, z * 0.13); }
const palm = (g: CanvasRenderingContext2D, x: number, y: number, s: number, lean: number, c: string, bark: string) => { g.strokeStyle = bark; g.lineWidth = s * 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.02, y - s * 0.6, x + lean * s, y - s); g.stroke(); for (let i = 0; i < 7; i++) { const a = -Math.PI + (i / 6) * Math.PI + lean * 0.5; g.fillStyle = c; g.beginPath(); g.moveTo(x + lean * s, y - s); g.quadraticCurveTo(x + lean * s + Math.cos(a) * s * 0.36, y - s + Math.sin(a) * s * 0.42 - s * 0.1, x + lean * s + Math.cos(a) * s * 0.52, y - s + Math.sin(a) * s * 0.18 + s * 0.12); g.quadraticCurveTo(x + lean * s + Math.cos(a) * s * 0.28, y - s + Math.sin(a) * s * 0.24, x + lean * s, y - s); g.fill(); } };

const runner: Draw = (s) => {
  const { f: { g, w, h, t }, night, wind, kick, run, feels, hor } = s, base = h * 0.8, sea = h * 0.6;
  sky(s, sea); skyline(s, sea, run * 5, `color-mix(in oklab, ${hor}, ${DARK} 28%)`, 0.8);
  box(g, dim('#1d8fa3', night), 0, sea, w, h); g.strokeStyle = 'rgb(255 255 255 / 0.5)'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 16; i++) { const x = ((r(i) * w * 1.2 - run * 9) % (w * 1.2) + w * 1.2) % (w * 1.2) - 40, y = sea + 9 + r(i + 5) * h * 0.09; g.moveTo(x, y); g.lineTo(x + 16 + r(i) * 26, y); } g.stroke();
  box(g, dim('#f3d08a', night), 0, h * 0.7, w, h); box(g, dim('#e2614a', night), 0, h * 0.765, w, h * 0.12); box(g, dim('#fff0dc', night), 0, h * 0.822, w, 3);
  box(g, dim('#76a65b', night), 0, h * 0.885, w, h);
  strip(4, 310, run * 60, w, (x, i) => palm(g, x, h * 0.775, h * (0.42 + r(i) * 0.14), 0.05 + r(i + 3) * 0.1 + wind * 0.004 + Math.sin(t * 1.4 + i) * wind * 0.0009, dim(i % 2 ? '#2f8f62' : '#44a36c', night), dim('#8a5f3c', night)));
  const z = h * 0.115, a = run * 5.2, bob = Math.abs(Math.sin(a)) * z * 0.22, x = w * (w > 700 ? 0.58 : 0.5), hip: P = [x, base - z * 2.06 - bob], sh: P = [x + z * 0.24, hip[1] - z * 1.12];
  g.globalAlpha = 0.22; dot(g, DARK, x, base + 5, z * 0.95, z * 0.13); g.globalAlpha = 1;
  const leg = (q: number, c: string) => { const m = Math.sin(a + q), up = Math.max(0, Math.cos(a + q)), [p, k, e] = reach(hip[0], hip[1], m * 0.95 + 0.12, m * 0.72 - 0.35 - up * 1.35, z * 1.02); limb(g, c, z * 0.36, p, k); limb(g, dim(SKIN, night, 0.4), z * 0.29, k, e); limb(g, dim('#fff4e2', night, 0.4), z * 0.27, [e[0] - z * 0.02, e[1]], [e[0] + z * 0.32, e[1] + (m < 0 ? z * 0.13 : 0)]); };
  const arm = (q: number, c: string) => { const m = Math.sin(a + q), [p, k, e] = reach(sh[0], sh[1] + z * 0.12, m * 1.05, m * 1.05 + 1.5, z * 0.62); limb(g, c, z * 0.25, p, k, e); };
  arm(0, dim('#7f4c30', night, 0.4)); leg(Math.PI, dim('#173a5e', night, 0.4)); limb(g, dim('#ffd23f', night, 0.35), z * 0.78, [hip[0], hip[1] - z * 0.12], [sh[0], sh[1] + z * 0.2]); leg(0, dim('#23558a', night, 0.4)); arm(Math.PI, dim(SKIN, night, 0.35));
  const hx = sh[0] + z * 0.2, hy = sh[1] - z * 0.62; head(g, hx, hy, z * 0.46, '#2a1b16'); limb(g, '#ff5a45', z * 0.13, [hx - z * 0.46, hy - z * 0.1], [hx + z * 0.4, hy - z * 0.24]);
  limb(g, '#2a1b16', z * 0.2, [hx - z * 0.5, hy], [hx - z * 0.95, hy + z * 0.12 + Math.sin(a * 2) * z * 0.2]);
  if (feels > 29) { g.fillStyle = '#d9f3ff'; for (let i = 0; i < 3; i++) { const q = (t * 1.3 + i / 3) % 1; dot(g, '#d9f3ff', hx - z * (0.6 + q), hy - z * 0.4 + q * z, z * 0.06, z * 0.1); } }
  // The dog keeps up. It always keeps up.
  const dx = x - z * 3.3 + kick * z * 1.1, dy = base - z * 0.66 - Math.abs(Math.sin(a + 0.7)) * z * 0.28, d = dim('#c9803f', night, 0.4);
  for (const [o, q] of [[-0.5, 0], [-0.4, 2.2], [0.42, 1.2], [0.52, 3.6]] as const) limb(g, d, z * 0.16, [dx + o * z, dy + z * 0.1], [dx + o * z + Math.sin(a * 1.3 + q) * z * 0.42, dy + z * 0.62]);
  limb(g, d, z * 0.46, [dx - z * 0.46, dy], [dx + z * 0.46, dy - z * 0.04]); limb(g, d, z * 0.15, [dx - z * 0.6, dy - z * 0.1], [dx - z * 1, dy - z * 0.48 + Math.sin(t * 16) * z * 0.18]); dot(g, d, dx + z * 0.8, dy - z * 0.36, z * 0.32, z * 0.28); limb(g, d, z * 0.19, [dx + z * 0.95, dy - z * 0.3], [dx + z * 1.14, dy - z * 0.28]); dot(g, '#7d4520', dx + z * 0.62, dy - z * 0.42, z * 0.12, z * 0.25, 0.4 + Math.sin(a) * 0.4); dot(g, DARK, dx + z * 1.22, dy - z * 0.33, z * 0.07); limb(g, '#ff7f8c', z * 0.08, [dx + z * 1.06, dy - z * 0.17], [dx + z * 0.98, dy + z * 0.02]);
  weather(s);
};

const asthma: Draw = (s) => {
  const { f: { g, w, h, t, hand }, night, wind, pm, kick } = s, base = h * 0.8, breath = (Math.sin(t * 0.8) + 1) / 2;
  sky(s, base); dot(g, dim('#a9cf8d', night), w * 0.16, h * 1.02, w * 0.5, h * 0.4); dot(g, dim('#8dbb76', night), w * 0.8, h * 1.08, w * 0.56, h * 0.42); box(g, dim('#7dab66', night), 0, base, w, h);
  const tx = w * 0.27, lean = Math.sin(t * 0.8) * wind * 0.12;
  limb(g, dim('#7a5238', night), h * 0.06, [tx, base + 6], [tx + lean * 0.3, h * 0.42]); limb(g, dim('#7a5238', night), h * 0.03, [tx, h * 0.56], [tx + h * 0.13 + lean * 0.4, h * 0.38]);
  for (let i = 0; i < 13; i++) { const a = i * 2.4, q = Math.sqrt(i / 13) * h * 0.21; dot(g, dim(['#4b9660', '#5dab6b', '#77bd76'][i % 3]!, night), tx + Math.cos(a) * q * 1.25 + lean * (1 + r(i)), h * 0.31 + Math.sin(a) * q * 0.85, h * (0.085 + r(i) * 0.03)); }
  const z = h * 0.12, x = w * 0.58, y = base - z * 0.35;
  // The ring grows and settles at an easy pace; the dots are this hour's particles.
  g.strokeStyle = 'rgb(255 255 255 / 0.75)'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.globalAlpha = 0.75 - i * 0.22; g.beginPath(); g.arc(x + z * 0.1, y - z * 1.2, z * (2 + breath * 0.8 + i * 0.5 + kick * 1.6), 0, 7); g.stroke(); } g.globalAlpha = 1;
  g.globalAlpha = 0.2; dot(g, DARK, x + z * 0.3, base + 4, z * 1.9, z * 0.17); g.globalAlpha = 1;
  limb(g, dim('#2f6c86', night, 0.4), z * 0.5, [x - z * 0.1, y], [x + z * 1.15, y - z * 0.1], [x + z * 0.2, y + z * 0.12]); limb(g, dim('#2f6c86', night, 0.4), z * 0.48, [x, y], [x - z * 0.95, y - z * 0.05], [x + z * 0.6, y + z * 0.16]);
  limb(g, dim('#ff8464', night, 0.35), z * (0.92 + breath * 0.12), [x, y - z * 0.35], [x + z * 0.05, y - z * 1.15]); limb(g, dim('#ff8464', night, 0.35), z * 0.3, [x + z * 0.12, y - z * 1.2], [x + z * 0.72, y - z * 0.6]); limb(g, dim(SKIN, night, 0.35), z * 0.25, [x + z * 0.72, y - z * 0.6], [x + z * 1, y - z * 0.22]);
  head(g, x + z * 0.12, y - z * (2.02 + breath * 0.06), z * 0.52, '#2a1b16'); limb(g, '#2a1b16', z * 0.42, [x - z * 0.32, y - z * 1.95], [x - z * 0.42, y - z * 1.1]);
  const n = Math.round(16 + clamp01(pm / 180) * 260);
  for (let i = 0; i < n; i++) { let px = ((r(i) + t * (0.008 + wind * 0.0011) * (0.5 + r(i + 40))) % 1.1) * w - w * 0.05, py = (0.08 + r(i + 80 + (i / 200) * 7) * 0.76) * h + Math.sin(t * 0.8 + i) * 9; const cx = x + z * 0.1, cy = y - z * 1.2, d = Math.hypot(px - cx, py - cy) || 1, R = z * (2.1 + breath * 0.8 + kick * 3); if (d < R) { px = cx + ((px - cx) / d) * R; py = cy + ((py - cy) / d) * R; } if (hand.in) { const q = Math.hypot(px - hand.x, py - hand.y) || 1; if (q < 60) { px += ((px - hand.x) / q) * (60 - q); py += ((py - hand.y) / q) * (60 - q); } } g.globalAlpha = 0.75; dot(g, i % 6 ? dim('#6b4a2a', night, 0) : '#fff6d0', px, py, 1.6 + r(i + 11) * 2.6); }
  g.globalAlpha = 1; weather(s);
};

const parent: Draw = (s) => {
  const { f: { g, w, h, t, dt }, night, kick, mem, wind } = s, base = h * 0.82;
  sky(s, base); skyline(s, base - h * 0.05, 40, dim('#9db9b1', night), 0.7); dot(g, dim('#90bf72', night), w * 0.35, h * 1.06, w * 0.7, h * 0.36); box(g, dim('#83b368', night), 0, base, w, h);
  // A real pendulum: a push adds speed, air takes it away.
  mem.a ??= 0.5; mem.v ??= 0; if (kick > 0.97 && mem.last !== s.clicks) { mem.last = s.clicks; mem.v! += mem.v! >= 0 ? 2.1 : -2.1; }
  mem.v! += -7.5 * Math.sin(mem.a!) * dt; mem.a! += mem.v! * dt; const energy = mem.v! ** 2 / 2 + 7.5 * (1 - Math.cos(mem.a!)); mem.v! *= energy > 1.1 ? 1 - dt * 0.22 : 1 + dt * 0.12; mem.a = Math.max(-1.45, Math.min(1.45, mem.a!));
  const L = h * 0.5, x = w * 0.54, y = h * 0.2, sx = x + Math.sin(mem.a) * L, sy = y + Math.cos(mem.a) * L, fr = dim('#e0553c', night, 0.45);
  for (const m of [-1, 1]) limb(g, fr, h * 0.026, [x + m * h * 0.42, base + 4], [x + m * h * 0.27, y - 6]); limb(g, fr, h * 0.03, [x - h * 0.29, y - 4], [x + h * 0.29, y - 4]);
  const z = h * 0.085, c = Math.cos(mem.a), q = Math.sin(mem.a), at = (a: number, b: number): P => [sx + a * z * c + b * z * q, sy - a * z * q + b * z * c];
  // Parent, ready behind.
  const px = x - h * 0.52, hb = base - h * 0.2, near = Math.max(0, -mem.a) * 0.7;
  limb(g, dim('#2d4a66', night, 0.4), z * 0.46, [px, hb], [px - z * 0.3, base]); limb(g, dim('#345a7d', night, 0.4), z * 0.46, [px, hb], [px + z * 0.42, base]); limb(g, dim('#2a9d8f', night, 0.35), z * 0.95, [px, hb - z * 0.2], [px + z * 0.16, hb - z * 1.3]); head(g, px + z * 0.3, hb - z * 2.25, z * 0.6, '#40302a', '#8d5a3b'); for (const o of [0, 0.25]) limb(g, dim('#8d5a3b', night, 0.35), z * 0.28, [px + z * 0.25, hb - z * 1.25], [px + z * (1.1 + near), hb - z * (1.15 + o)]);
  limb(g, dim('#4d5b60', night), 3, [x, y], at(0.1, -0.4)); box(g, dim('#ffc53a', night, 0.4), 0, 0, 0, 0); limb(g, dim('#ffc53a', night, 0.35), z * 0.22, at(-0.7, 0.05), at(0.75, 0.05));
  const kickL = mem.v! > 0 ? 0.9 : -0.35; limb(g, dim('#4d3b8f', night, 0.35), z * 0.42, at(0, -0.2), at(0.85, -0.18), at(0.95 + kickL * 0.6, 0.65 - Math.abs(kickL) * 0.3)); limb(g, dim('#ff7bab', night, 0.3), z * 0.78, at(0, -0.4), at(-0.05, -1.05)); limb(g, dim(SKIN, night, 0.3), z * 0.24, at(0.05, -1.05), at(0.35, -1.5), at(0.1, -1.95));
  const [hx, hy] = at(0.02, -1.95); head(g, hx, hy, z * 0.58, '#2a1b16'); limb(g, '#2a1b16', z * 0.24, [hx - z * 0.5, hy], [hx - z * 0.75 - mem.v! * z * 0.12, hy + z * 0.35]);
  // A kite, when there is wind for one.
  if (wind > 9 && s.rain < 0.2 && night < 0.5) { const kx = w * 0.18 + Math.sin(t * 0.8) * 22, ky = h * 0.24 + Math.sin(t * 1.3) * 12; g.strokeStyle = 'rgb(255 255 255 / 0.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(kx, ky); g.quadraticCurveTo(w * 0.05, h * 0.6, -10, base); g.stroke(); g.save(); g.translate(kx, ky); g.rotate(0.4 + Math.sin(t * 2) * 0.15); g.fillStyle = '#ff5f45'; g.beginPath(); g.moveTo(0, -26); g.lineTo(18, 0); g.lineTo(0, 32); g.lineTo(-18, 0); g.fill(); g.restore(); }
  weather(s);
};

const commuter: Draw = (s) => {
  const { f: { g, w, h, t }, night, run, hor, kick } = s, n = w > 700 ? 3 : 2, gap = 16, pad = w * 0.045, ww = (w - pad * 2 - gap * (n - 1)) / n, wy = h * 0.12, wh = h * 0.52, shake = Math.sin(run * 11) * (0.8 + kick * 2.5);
  // Outside first, then the carriage painted around it.
  sky(s, h * 0.6); skyline(s, h * 0.66, run * 26, `color-mix(in oklab, ${hor}, ${DARK} 32%)`, 1.1); skyline(s, h * 0.7, run * 80, dim('#4c7f83', night), 0.8); strip(3, 210, run * 240, w, (x) => box(g, dim('#39525a', night), x, h * 0.1, 9, h)); weather(s);
  g.save(); g.translate(0, shake); const wall = dim('#f3e2c4', night, 0.45);
  g.fillStyle = wall; g.beginPath(); g.rect(-5, -9, w + 10, h + 20); for (let i = 0; i < n; i++) g.roundRect(pad + i * (ww + gap), wy, ww, wh, 26); g.fill('evenodd');
  g.lineWidth = 6; g.strokeStyle = dim('#c9b083', night, 0.45); for (let i = 0; i < n; i++) { g.beginPath(); g.roundRect(pad + i * (ww + gap), wy, ww, wh, 26); g.stroke(); }
  box(g, dim('#d94f3a', night, 0.4), 0, h * 0.7, w, h * 0.035); limb(g, dim('#7d8c8f', night, 0.4), 7, [0, h * 0.055], [w, h * 0.055]);
  for (let i = 0; i < (n === 3 ? 7 : 4); i++) { const x = (i + 0.5) * (w / (n === 3 ? 7 : 4)), a = Math.sin(t * 1.9 + i * 0.5) * 0.09 + Math.sin(run * 3) * 0.05 + kick * 0.25; g.save(); g.translate(x, h * 0.055); g.rotate(a); limb(g, dim('#5a6a6e', night, 0.4), 5, [0, 0], [0, h * 0.085]); g.strokeStyle = dim('#ffb629', night, 0.3); g.lineWidth = 7; g.beginPath(); g.arc(0, h * 0.125, h * 0.034, 0, 7); g.stroke(); g.restore(); }
  box(g, dim('#2f7f86', night, 0.4), -10, h * 0.79, w + 20, h * 0.4, 16);
  const z = h * 0.12, sit = (x: number, coat: string, hair: string, skin: string, what: number) => { const y = h * 0.86, nod = Math.sin(t * 1.4 + x) * 2 + (what === 2 ? Math.max(0, Math.sin(t * 0.7)) * 7 : 0); limb(g, dim(coat, night, 0.35), z * 1.15, [x, y + z * 0.5], [x, y - z * 0.62]); head(g, x, y - z * 1.7 + nod, z * 0.58, hair, skin);
    if (what === 0) { box(g, DARK, x + z * 0.42, y - z * 0.72, z * 0.34, z * 0.56, 4); box(g, '#aee9ff', x + z * 0.46, y - z * 0.67, z * 0.26, z * 0.44, 2); limb(g, dim(skin, night, 0.3), z * 0.25, [x - z * 0.1, y - z * 0.1], [x + z * 0.52, y - z * 0.22]); }
    if (what === 1) { box(g, dim('#fff6e3', night, 0.3), x + z * 0.25, y - z * 0.75, z * 0.92, z * 0.72, 3); g.fillStyle = '#9aa5a8'; for (let q = 0; q < 4; q++) g.fillRect(x + z * 0.36, y - z * (0.62 - q * 0.14), z * 0.68, 2.5); }
    if (what === 2) { g.strokeStyle = '#ff5a45'; g.lineWidth = z * 0.12; g.beginPath(); g.arc(x - z * 0.05, y - z * 1.75 + nod, z * 0.68, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); dot(g, '#ff5a45', x - z * 0.1, y - z * 1.62 + nod, z * 0.17, z * 0.24); } };
  if (n === 3) { sit(w * 0.4, '#ffb629', '#40302a', '#8d5a3b', 1); sit(w * 0.6, '#ef6a4c', '#2a1b16', SKIN, 0); sit(w * 0.82, '#7a5bb0', '#1d1512', '#6b4128', 2); } else { sit(w * 0.3, '#ef6a4c', '#2a1b16', SKIN, 0); sit(w * 0.72, '#7a5bb0', '#1d1512', '#6b4128', 2); }
  g.restore();
};

const rider: Draw = (s) => {
  const { f: { g, w, h, t }, night, run, kick, rain, wind, hor } = s, base = h * 0.82;
  sky(s, h * 0.66); skyline(s, h * 0.66, run * 8, `color-mix(in oklab, ${hor}, ${DARK} 26%)`, 1.2); dot(g, dim('#7fb06a', night), w * 0.2, h * 0.88, w * 0.6, h * 0.24); dot(g, dim('#6ea160', night), w * 0.85, h * 0.9, w * 0.5, h * 0.25);
  box(g, dim('#46545c', night), 0, h * 0.74, w, h); strip(3, 120, run * 130, w, (x) => box(g, '#f6e6bd', x, h * 0.89, 62, 6, 3)); strip(3, 420, run * 130, w, (x) => { limb(g, dim('#39454b', night), 7, [x, h * 0.75], [x, h * 0.2], [x + 50, h * 0.17]); if (night > 0.4) { g.fillStyle = 'rgb(255 214 130 / 0.2)'; g.beginPath(); g.moveTo(x + 42, h * 0.18); g.lineTo(x - 25, base); g.lineTo(x + 115, base); g.fill(); dot(g, '#ffe2a0', x + 50, h * 0.18, 8); } });
  const R = h * 0.105, x = w * 0.46, bump = Math.sin(run * 7) * 1.6;
  g.globalAlpha = 0.25; dot(g, DARK, x + R, base + 4, R * 2.5, 7); g.globalAlpha = 1;
  // Tap: a small wheelie, turning about the back wheel.
  g.save(); g.translate(x - R * 0.45, base); g.rotate(-Math.sin(Math.min(1, kick * 1.6) * Math.PI * 0.5) * 0.42 * (kick > 0.03 ? 1 : 0)); g.translate(-x + R * 0.45, -base + bump);
  const back: P = [x - R * 0.45, base - R], front: P = [x + R * 2.6, base - R], body = dim('#e8452f', night, 0.35);
  for (const [cx, cy] of [back, front]) { g.strokeStyle = '#1a2226'; g.lineWidth = R * 0.32; g.beginPath(); g.arc(cx, cy, R * 0.84, 0, 7); g.stroke(); g.strokeStyle = '#c3cdd0'; g.lineWidth = 2.5; for (let i = 0; i < 5; i++) { const a = run * 12 + (i * Math.PI * 2) / 5; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66); g.stroke(); } }
  limb(g, '#6d7c82', R * 0.16, front, [x + R * 1.95, base - R * 2.7]); limb(g, body, R * 0.55, [back[0] + R * 0.1, back[1] - R * 0.62], [x + R * 0.9, base - R * 0.62], [x + R * 1.72, base - R * 1.5]); limb(g, body, R * 0.4, [x + R * 1.72, base - R * 1.4], [x + R * 1.95, base - R * 2.35]); limb(g, body, R * 0.24, [front[0] - R * 0.78, front[1] - R * 0.82], [front[0] + R * 0.45, front[1] - R * 0.98]); limb(g, dim('#3a2a22', night, 0.3), R * 0.4, [x - R * 0.75, base - R * 1.92], [x + R * 0.6, base - R * 1.88]); limb(g, '#2b3438', R * 0.13, [x + R * 1.95, base - R * 2.7], [x + R * 1.62, base - R * 2.95]); dot(g, '#fff0bd', x + R * 2.16, base - R * 2.3, R * 0.2);
  if (night > 0.3 || rain > 0.5) { const q = g.createLinearGradient(x + R * 2.2, 0, x + R * 8, 0); q.addColorStop(0, 'rgb(255 236 170 / 0.55)'); q.addColorStop(1, 'rgb(255 236 170 / 0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x + R * 2.2, base - R * 2.35); g.lineTo(x + R * 8, base - R * 2.6); g.lineTo(x + R * 8, base); g.fill(); }
  const coat = dim(rain > 0.2 ? '#ffd23f' : '#2a8c82', night, 0.35), hip: P = [x - R * 0.1, base - R * 2.1], sh: P = [x + R * 0.42, base - R * 3.55]; limb(g, dim('#22395a', night, 0.35), R * 0.5, hip, [x + R * 1.05, base - R * 1.9], [x + R * 0.95, base - R * 0.72]); limb(g, '#1a2226', R * 0.3, [x + R * 0.9, base - R * 0.66], [x + R * 1.25, base - R * 0.62]); limb(g, coat, R * 0.86, hip, sh); limb(g, coat, R * 0.34, [sh[0] + R * 0.1, sh[1] + R * 0.25], [x + R * 1.1, base - R * 2.65], [x + R * 1.62, base - R * 2.9]);
  dot(g, dim('#ffb629', night, 0.3), sh[0] + R * 0.28, sh[1] - R * 0.72, R * 0.66); limb(g, '#1b2b36', R * 0.34, [sh[0] + R * 0.5, sh[1] - R * 0.72], [sh[0] + R * 0.8, sh[1] - R * 0.66]);
  g.strokeStyle = dim('#ff5a45', night, 0.3); g.lineWidth = R * 0.24; g.lineCap = 'round'; g.beginPath(); g.moveTo(sh[0], sh[1] - R * 0.2); for (let i = 1; i < 14; i++) g.lineTo(sh[0] - i * R * 0.17, sh[1] - R * 0.2 + Math.sin(t * 13 - i * 0.6) * i * (0.5 + wind * 0.03 + kick)); g.stroke(); g.restore();
  if (rain > 0.2) { g.fillStyle = 'rgb(225 242 250 / 0.7)'; for (let i = 0; i < 12; i++) { const q = (t * 2 + i / 12) % 1; dot(g, 'rgb(225 242 250 / 0.7)', x - R * (0.6 + q * 2.6), base - Math.sin(q * 3) * R * (0.4 + r(i) * 0.7), 3); } }
  weather(s);
};

const worker: Draw = (s) => {
  const { f: { g, w, h, t, dt, hand }, night, mem, clicks, feels, sun } = s, base = h * 0.86, B = h * 0.085, cx = w * 0.62;
  sky(s, base); skyline(s, base, 90, dim('#c9a98a', night), 1); box(g, dim('#c58b52', night), 0, base, w, h); strip(2, 34, 0, w, (x, i) => dot(g, dim('#a8713d', night), x + r(i) * 20, base + 12 + r(i + 4) * h * 0.09, 5, 3));
  // Tap drops a block. The tower keeps up to seven, then the shift starts again.
  const n = (clicks % 8) + 1; if (mem.n !== n) { mem.n = n; mem.fall = 0; } mem.fall = Math.min(1, (mem.fall ?? 1) + dt * 1.7);
  const col = ['#f0563d', '#ffc13a', '#2f9c95', '#f4e5cf', '#4d7fb3', '#ff8f6b', '#8fc77a', '#d16aa0'];
  mem.hx = lerp(mem.hx ?? cx, hand.in ? Math.min(w * 0.88, Math.max(w * 0.34, hand.x)) : cx + Math.sin(t * 0.5) * w * 0.1, Math.min(1, dt * 3));
  for (let i = 0; i < n; i++) { const top = i === n - 1, k = top ? mem.fall : 1, e = k < 0.7 ? (k / 0.7) ** 2 : 1 - Math.sin(((k - 0.7) / 0.3) * Math.PI) * 0.05, y = lerp(h * 0.24, base - B * (i + 1), e), x = lerp(top ? mem.hx : cx, cx, clamp01(k * 2)) + (i % 2 ? 5 : -4); box(g, dim(col[i]!, night, 0.45), x - B * 1.05, y, B * 2.1, B - 2, 3); g.fillStyle = 'rgb(20 30 40 / 0.22)'; for (let q = 0; q < 3; q++) g.fillRect(x - B * 0.78 + q * B * 0.6, y + B * 0.24, B * 0.32, B * 0.46); }
  const tx = w * 0.9, cr = dim('#ffb01f', night, 0.4), jy = h * 0.11; for (const o of [0, B * 0.5]) limb(g, cr, 5, [tx + o, base], [tx + o, jy - B * 0.4]); g.strokeStyle = cr; g.lineWidth = 3; g.beginPath(); for (let y = base; y > jy; y -= B * 0.55) { g.moveTo(tx, y); g.lineTo(tx + B * 0.5, y - B * 0.55); } g.stroke(); limb(g, cr, 6, [w * 0.26, jy], [w + 10, jy]); limb(g, cr, 3, [w * 0.3, jy], [tx + B * 0.25, jy - B * 0.9], [w + 10, jy]);
  limb(g, dim('#39454b', night), 2.5, [mem.hx, jy], [mem.hx, h * 0.2]); g.strokeStyle = dim('#39454b', night); g.lineWidth = 5; g.beginPath(); g.arc(mem.hx, h * 0.222, 8, -Math.PI * 0.5, Math.PI * 0.75); g.stroke();
  // The person in charge.
  const z = h * 0.12, x = w * 0.22, y = base, point = Math.atan2(h * 0.25 - (y - z * 3.2), mem.hx - x);
  limb(g, dim('#2c4a6b', night, 0.35), z * 0.44, [x - z * 0.2, y - z * 1.7], [x - z * 0.35, y - 4]); limb(g, dim('#2c4a6b', night, 0.35), z * 0.44, [x + z * 0.2, y - z * 1.7], [x + z * 0.4, y - 4]); limb(g, dim('#ff8a1f', night, 0.25), z * 1.02, [x, y - z * 1.9], [x, y - z * 2.75]); for (const o of [-0.24, 0.24]) limb(g, '#fff6a8', z * 0.13, [x + o * z, y - z * 1.6], [x + o * z, y - z * 3]); limb(g, '#fff6a8', z * 0.13, [x - z * 0.48, y - z * 2.05], [x + z * 0.48, y - z * 2.05]);
  limb(g, dim(SKIN, night, 0.3), z * 0.28, [x + z * 0.4, y - z * 2.85], [x + z * 0.4 + Math.cos(point) * z * 1.35, y - z * 2.85 + Math.sin(point) * z * 1.35]); limb(g, dim(SKIN, night, 0.3), z * 0.28, [x - z * 0.44, y - z * 2.85], [x - z * 0.85, y - z * 2.2], [x - z * 0.4, y - z * 1.9]); head(g, x + z * 0.06, y - z * 3.85, z * 0.56, '#2a1b16'); g.fillStyle = dim('#ffd23f', night, 0.25); g.beginPath(); g.arc(x, y - z * 4.02, z * 0.68, Math.PI, 0); g.fill(); limb(g, dim('#ffd23f', night, 0.25), z * 0.17, [x - z * 0.66, y - z * 4], [x + z * 0.98, y - z * 4]);
  if (feels > 32) { g.strokeStyle = sun; g.lineWidth = 3; g.globalAlpha = 0.6; for (let i = 0; i < 4; i++) { g.beginPath(); for (let q = 0; q < 9; q++) { const yy = base - 8 - q * 7, xx = w * (0.36 + i * 0.05) + Math.sin(q * 0.9 + t * 3 + i) * 4; if (q) g.lineTo(xx, yy); else g.moveTo(xx, yy); } g.stroke(); } g.globalAlpha = 1; }
  weather(s);
};

const gardener: Draw = (s) => {
  const { f: { g, w, h, t, dt, hand }, night, mem, clicks, rain, wind, kick } = s, base = h * 0.74;
  sky(s, base); dot(g, dim('#9cc98a', night), w * 0.7, h * 0.92, w * 0.6, h * 0.34); limb(g, dim('#fff2dc', night), 6, [0, base - h * 0.1], [w, base - h * 0.1]); strip(3, 38, 0, w, (x) => { box(g, dim('#fff2dc', night), x, base - h * 0.16, 15, h * 0.2, [8, 8, 0, 0]); });
  box(g, dim('#8a5a3a', night), 0, base, w, h); box(g, dim('#6f452b', night), 0, base + h * 0.13, w, h);
  // Each tap waters the whole bed, and everything grows a stage.
  if (mem.c !== clicks) { mem.c = clicks; mem.goal = clicks === 0 ? 0.6 : 0.35 + ((clicks + 1) % 5) * 0.22; } mem.grow = lerp(mem.grow ?? 0.1, mem.goal! + Math.min(0.15, rain * 0.02), Math.min(1, dt * 1.6));
  const m = Math.floor(w / (w > 700 ? 84 : 58)), gap = w / m, cs = ['#ff5f45', '#ffc531', '#ff8fb6', '#fff3e0', '#8d6bd8'];
  for (let i = 0; i < m; i++) { const x = gap * (i + 0.5), k = mem.grow * (0.7 + r(i) * 0.5), H = h * 0.42 * k, sway = Math.sin(t * 1.5 + i * 0.7) * (3 + wind * 0.45) * k + (hand.in && Math.abs(hand.x - x) < 60 ? hand.dx * 0.5 : 0), top: P = [x + sway, base - H];
    dot(g, dim('#5b371f', night), x, base + 3, gap * 0.36, 7); g.strokeStyle = dim('#3f8f4e', night, 0.5); g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x, base - H * 0.5, ...top); g.stroke(); for (const e of [-1, 1]) dot(g, dim('#54a75f', night, 0.5), x + sway * 0.3 + e * 13 * k, base - H * (0.36 + (e > 0 ? 0.14 : 0)), 15 * k, 6 * k, e * -0.5);
    const q = h * 0.068 * clamp01((k - 0.25) * 1.5) * (0.85 + r(i + 8) * 0.35); if (q > 1) { const c = dim(cs[i % 5]!, night, 0.4), petals = [6, 9, 5, 8][i % 4]!; for (let p = 0; p < petals; p++) { const a = (p / petals) * Math.PI * 2 + i + t * 0.05; dot(g, c, top[0] + Math.cos(a) * q * 0.72, top[1] + Math.sin(a) * q * 0.72, q * 0.5, q * 0.34, a); } dot(g, dim(i % 5 === 1 ? '#7a4a1c' : '#ffb01f', night, 0.4), top[0], top[1], q * 0.42); } }
  // The can follows your finger and tips when you tap.
  mem.x = lerp(mem.x ?? w * 0.6, hand.in ? hand.x : w * (0.55 + Math.sin(t * 0.35) * 0.18), Math.min(1, dt * 3)); mem.y = lerp(mem.y ?? h * 0.2, hand.in ? Math.min(h * 0.32, hand.y) : h * 0.18, Math.min(1, dt * 3)); const z = h * 0.1, tip = kick > 0.05 ? 0.62 * Math.min(1, kick * 3) : 0.06;
  if (kick > 0.12) { g.strokeStyle = '#d7f1fb'; g.lineWidth = 3; for (let i = 0; i < 16; i++) { const q = (t * 1.6 + r(i)) % 1, x = mem.x - z * 1.75 - r(i + 6) * z * 0.9 - q * 14, y = mem.y + z * 0.4 + q * (base - mem.y); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 11); g.stroke(); } }
  g.save(); g.translate(mem.x, mem.y); g.rotate(-tip); const can = dim('#2f8fa0', night, 0.35); g.strokeStyle = can; g.lineWidth = z * 0.16; g.beginPath(); g.arc(z * 0.55, 0, z * 0.6, -1.4, 1.4); g.stroke(); limb(g, can, z * 0.24, [-z * 0.5, z * 0.3], [-z * 1.45, -z * 0.42]); limb(g, can, z * 0.3, [-z * 1.6, -z * 0.2], [-z * 1.34, -z * 0.68]); box(g, can, -z * 0.62, -z * 0.52, z * 1.24, z * 1.16, [7, 7, 14, 14]); box(g, dim('#ffc531', night, 0.3), -z * 0.62, -z * 0.02, z * 1.24, z * 0.2); g.restore();
  if (night < 0.5 && rain < 0.3) for (let i = 0; i < 3; i++) { const x = w * (0.5 + 0.42 * Math.sin(t * 0.31 + i * 2.1)), y = h * (0.4 + 0.14 * Math.sin(t * 0.9 + i * 3)); g.globalAlpha = 0.75; for (const e of [-1, 1]) dot(g, '#fff', x + e * 3, y - 8, 5, 8 * Math.abs(Math.sin(t * 34)) + 2, e * 0.5); g.globalAlpha = 1; dot(g, '#ffc21f', x, y, 9, 6.5); limb(g, DARK, 2.6, [x - 2, y - 5], [x - 2, y + 5]); limb(g, DARK, 2.6, [x + 3, y - 4], [x + 3, y + 4]); }
  weather(s);
};

const photographer: Draw = (s) => {
  const { f: { g, w, h, t }, night, kick, top, hor, sun, clicks } = s, base = h * 0.8;
  const land = (q: CanvasRenderingContext2D, x: number, y: number, W: number, H: number) => { q.fillStyle = `color-mix(in oklab, ${hor}, ${DARK} 22%)`; q.beginPath(); q.moveTo(x, y + H); q.lineTo(x, y + H * 0.62); q.lineTo(x + W * 0.24, y + H * 0.36); q.lineTo(x + W * 0.42, y + H * 0.58); q.lineTo(x + W * 0.66, y + H * 0.28); q.lineTo(x + W, y + H * 0.64); q.lineTo(x + W, y + H); q.fill(); q.fillStyle = `color-mix(in oklab, ${top}, ${DARK} 45%)`; q.beginPath(); q.moveTo(x, y + H); q.lineTo(x, y + H * 0.76); q.quadraticCurveTo(x + W * 0.35, y + H * 0.6, x + W * 0.6, y + H * 0.78); q.quadraticCurveTo(x + W * 0.8, y + H * 0.88, x + W, y + H * 0.74); q.lineTo(x + W, y + H); q.fill(); };
  sky(s, base); land(g, 0, h * 0.2, w, h * 0.65); box(g, dim('#5f7d56', night), 0, base, w, h);
  g.strokeStyle = 'rgb(255 255 255 / 0.45)'; g.lineWidth = 2.5; for (let i = 0; i < 4; i++) { const x = ((t * 18 + i * 80) % (w * 1.2)) - 40, y = h * (0.16 + r(i) * 0.12) + Math.sin(t + i) * 6, f = Math.sin(t * 7 + i) * 6; g.beginPath(); g.moveTo(x - 11, y - f); g.quadraticCurveTo(x - 4, y - 3, x, y + 2); g.quadraticCurveTo(x + 4, y - 3, x + 11, y - f); g.stroke(); }
  const z = h * 0.12, x = w * 0.24, y = base + h * 0.03, cx = x + z * 1.75, cy = y - z * 3.35, metal = dim('#2b3438', night, 0.3);
  for (const o of [-0.75, 0.05, 0.8]) limb(g, metal, 5, [cx, cy + z * 0.4], [cx + o * z, y + 4]);
  limb(g, dim('#3b3f63', night, 0.35), z * 0.46, [x, y - z * 1.8], [x - z * 0.45, y]); limb(g, dim('#484d78', night, 0.35), z * 0.46, [x, y - z * 1.8], [x + z * 0.4, y]); limb(g, dim('#e8604a', night, 0.3), z * 1.02, [x, y - z * 2], [x + z * 0.3, y - z * 2.95]); limb(g, dim(SKIN, night, 0.3), z * 0.27, [x + z * 0.45, y - z * 2.9], [x + z * 1, y - z * 2.45], [cx - z * 0.35, cy + z * 0.15]); head(g, x + z * 0.72, y - z * 3.85, z * 0.54, '#40302a', '#8d5a3b'); g.fillStyle = dim('#2f8f8b', night, 0.3); g.beginPath(); g.ellipse(x + z * 0.6, y - z * 4.2, z * 0.62, z * 0.34, -0.1, Math.PI, 0); g.fill(); box(g, metal, cx - z * 0.45, cy - z * 0.38, z * 0.95, z * 0.74, 6); box(g, metal, cx + z * 0.45, cy - z * 0.25, z * 0.5, z * 0.48, 4); dot(g, '#9adcf0', cx + z * 0.97, cy, z * 0.08, z * 0.2);
  // Tap: the shot develops as this hour's real light.
  if (clicks > 0) { const k = 1 - kick, e = 1 - (1 - clamp01(k * 2.2)) ** 3, W = Math.min(h * 0.36, w * 0.34), px = w * (w > 700 ? 0.68 : 0.72), py = lerp(h * 1.1, h * 0.42, e); g.save(); g.translate(px, py); g.rotate(-0.07 + (clicks % 3) * 0.07 + (1 - e) * 0.5); box(g, 'rgb(10 25 35 / 0.25)', -W / 2 + 6, -W / 2 + 9, W, W * 1.18, 4); box(g, '#fffaf0', -W / 2, -W / 2, W, W * 1.18, 4); const i = W * 0.86, q = g.createLinearGradient(0, -i / 2, 0, i / 2); q.addColorStop(0, top); q.addColorStop(1, hor); g.save(); g.beginPath(); g.rect(-i / 2, -W * 0.43, i, i); g.clip(); g.fillStyle = q; g.fillRect(-i / 2, -W * 0.43, i, i); if (night < 0.5) dot(g, sun, i * 0.2, -W * 0.18, i * 0.09); land(g, -i / 2, -W * 0.43, i, i); g.globalAlpha = 1 - clamp01((k - 0.35) * 1.8); g.fillStyle = '#4d5350'; g.fillRect(-i / 2, -W * 0.43, i, i); g.restore(); g.globalAlpha = 1; g.restore(); }
  if (kick > 0.93) { g.globalAlpha = (kick - 0.93) * 11; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  weather(s);
};

export const SCENES: Record<ProfileId, { draw: Draw; act: string; title: string; pace: number }> = {
  runner: { draw: runner, act: 'Sprint', title: 'On the shore path', pace: 1 },
  asthma: { draw: asthma, act: 'Clear some room', title: 'Under the big tree', pace: 0.4 },
  parent: { draw: parent, act: 'Push higher', title: 'At the swings', pace: 0.4 },
  commuter: { draw: commuter, act: 'Next stop', title: 'Window seat', pace: 1 },
  rider: { draw: rider, act: 'Wheelie', title: 'Out on the road', pace: 1.3 },
  worker: { draw: worker, act: 'Drop a block', title: 'On site', pace: 0.4 },
  gardener: { draw: gardener, act: 'Water them', title: 'In the garden', pace: 0.4 },
  photographer: { draw: photographer, act: 'Take the shot', title: 'Waiting for light', pace: 0.4 },
};
