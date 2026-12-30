import { useMemo, useRef } from 'react';
import { HEAT, UV } from '../engine';
import { clamp01, lerp, random, useToy } from './useToy';
import css from './Toys.module.css';

/** Every toy is drawn from one number in the forecast, then handed over to your finger. The words beside it carry the meaning. */

function lolly(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) { g.beginPath(); g.roundRect(x - w / 2, y, w, h, [w / 2, w / 2, w * 0.16, w * 0.16]); }

/** An ice lolly that has been out in this hour's heat. Tap for a bite. */
export function Lolly({ feels, curve }: { feels: number; curve: number[] }) {
  const s = useRef({ melt: 0, bites: [] as { x: number; y: number; r: number }[], drops: [] as { x: number; y: number; v: number }[], wob: 0, was: false, next: 1, fresh: 1 });
  const { ref } = useToy(({ g, w, h, t, dt, hand, ink, accent }) => {
    const k = s.current, goal = clamp01((feels - 14) / (HEAT.danger + 4 - 14));
    k.melt = lerp(k.melt, goal, Math.min(1, dt * 2.5)); k.wob *= Math.exp(-dt * 3); k.fresh = Math.min(1, k.fresh + dt * 1.8);
    // The day's heat stands behind it as a hill.
    if (curve.length > 1) {
      const lo = Math.min(...curve), hi = Math.max(...curve);
      g.beginPath(); g.moveTo(0, h);
      const pt = (i: number) => { const j = Math.min(curve.length - 1, Math.max(0, i)); return [(j / (curve.length - 1)) * w, h - 18 - ((curve[j]! - lo) / Math.max(1, hi - lo)) * h * 0.56] as const; };
      g.lineTo(...pt(0));
      for (let i = 0; i < curve.length - 1; i++) { const [p, a, b, n] = [pt(i - 1), pt(i), pt(i + 1), pt(i + 2)]; g.bezierCurveTo(a[0] + (b[0] - p[0]) / 6, a[1] + (b[1] - p[1]) / 6, b[0] - (n[0] - a[0]) / 6, b[1] - (n[1] - a[1]) / 6, b[0], b[1]); }
      g.lineTo(w, h); g.closePath(); g.globalAlpha = 0.22; g.fillStyle = accent; g.fill(); g.globalAlpha = 1;
    }
    const H = Math.min(h * 0.76, w * 1.25), W = H * 0.5, cx = w / 2 + (w > 700 ? w * 0.06 : 0), top = h * 0.08 + (1 - k.fresh) * 60;
    const over = Math.abs(hand.x - cx) < W * 0.62 && hand.y > top && hand.y < top + H;
    if (hand.down && !k.was && over) {
      if (k.bites.length >= 5) { k.bites = []; k.fresh = 0; } else k.bites.push({ x: (hand.x - cx) / W, y: (hand.y - top) / H, r: 0.17 + (k.bites.length % 2) * 0.04 });
      k.wob = 1; navigator.vibrate?.(8);
    }
    k.was = hand.down;
    // Puddle first, then stick, then ice.
    const floor = h - 16, pw = W * (0.35 + k.melt * 1.5);
    g.fillStyle = '#e4344a'; g.beginPath(); g.ellipse(cx, floor, pw, 5 + k.melt * 9, 0, 0, 7); g.fill();
    g.fillStyle = '#ff7f7a'; g.beginPath(); g.ellipse(cx - pw * 0.35, floor - 2, pw * 0.22, 2 + k.melt * 2, 0, 0, 7); g.fill();
    g.save(); g.translate(cx, floor); g.rotate(Math.sin(t * 14) * k.wob * 0.07 + Math.sin(t * 0.8) * 0.012); g.translate(0, top - floor); g.globalAlpha = k.fresh;
    g.fillStyle = '#e3b67c'; g.beginPath(); g.roundRect(-W * 0.09, H * 0.7, W * 0.18, floor - top - H * 0.7, 5); g.fill();
    g.save();
    lolly(g, 0, 0, W, H * 0.86); g.clip();
    // Melting eats the ice from the bottom, in slow fingers.
    const left = H * 0.86 * (1 - k.melt * 0.42);
    g.beginPath(); g.moveTo(-W, -5); g.lineTo(W, -5); g.lineTo(W, left);
    for (let i = 60; i >= -60; i--) { const q = i / 60; g.lineTo(q * W * 0.55, left - 10 + (Math.sin(q * 9.5 + 0.6) + 0.6 * Math.sin(q * 17)) * H * 0.045 * (0.25 + k.melt) + Math.sin(t * 0.8 + q * 6) * 3 * k.melt); }
    g.closePath(); g.clip();
    const bands = [['#ff5a52', 0.4], ['#ffb02e', 0.3], ['#ffe27a', 0.3]] as const; let y = 0;
    for (const [c, p] of bands) { g.fillStyle = c; g.fillRect(-W, y, W * 2, H * p + 2); y += H * 0.86 * p; }
    g.fillStyle = 'rgb(255 255 255 / 0.35)'; g.beginPath(); g.roundRect(-W * 0.33, H * 0.12, W * 0.09, H * 0.4, 9); g.fill();
    g.restore();
    g.globalCompositeOperation = 'destination-out';
    for (const b of k.bites) for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(b.x * W + (i - 1) * b.r * W * 0.62, b.y * H, b.r * W * 0.62, 0, 7); g.fill(); }
    g.restore();
    k.next -= dt * (0.15 + k.melt * 3);
    if (k.next < 0 && k.melt > 0.08) { k.next = 1; k.drops.push({ x: cx + (Math.random() - 0.5) * W * 0.7, y: top + left - 6, v: 0 }); }
    g.fillStyle = '#ff7a4d';
    k.drops = k.drops.filter((d) => { d.v += dt * 760; d.y += d.v * dt; g.beginPath(); g.ellipse(d.x, d.y, 4, 7, 0, 0, 7); g.fill(); return d.y < floor - 4; });
    if (over) { g.strokeStyle = ink; g.lineWidth = 2; g.setLineDash([3, 6]); g.beginPath(); g.arc(hand.x, hand.y, 17, 0, 7); g.stroke(); g.setLineDash([]); }
  }, [feels, curve]);
  return <canvas ref={ref} className={css.toy} aria-hidden="true" />;
}

/** The sun, watching you. It puts its shades on when UV reaches 3 and sleeps when there is none. */
export function SunFace({ uv }: { uv: number }) {
  const s = useRef({ uv: 0, lx: 0, ly: 0, spin: 0, pop: 0, was: false, shade: 0, nap: 1 });
  const { ref } = useToy(({ g, w, h, t, dt, hand, ink }) => {
    const k = s.current, e = Math.min(1, dt * 5);
    k.uv = lerp(k.uv, uv, Math.min(1, dt * 3)); k.shade = lerp(k.shade, uv >= UV.protect ? 1 : 0, e); k.nap = lerp(k.nap, uv < 0.5 && k.pop < 0.1 ? 1 : 0, e); k.pop *= Math.exp(-dt * 2.4);
    const cx = w * 0.5, cy = h * 0.52, R = Math.min(w, h) * 0.24;
    if (hand.down && !k.was && Math.hypot(hand.x - cx, hand.y - cy) < R * 1.5) k.pop = 1;
    k.was = hand.down; k.spin += dt * (0.08 + k.uv * 0.035 + k.pop * 5);
    const a = Math.atan2(hand.y - cy, hand.x - cx), far = hand.in ? 1 : 0;
    k.lx = lerp(k.lx, far ? Math.cos(a) : Math.sin(t * 0.5) * 0.6, e); k.ly = lerp(k.ly, far ? Math.sin(a) : 0.1, e);
    const r = R * (1 + k.pop * 0.16 * Math.sin(t * 26));
    g.lineCap = 'round';
    for (let i = 0; i < 16; i++) { const q = k.spin + (i / 16) * Math.PI * 2, len = R * (0.16 + Math.min(1.1, k.uv / 9) * (i % 2 ? 0.85 : 0.5) + k.pop * 0.3) * (1 + 0.1 * Math.sin(t * 3 + i * 2)); g.strokeStyle = i % 2 ? '#ff7a2f' : '#ffb01f'; g.lineWidth = R * 0.13; g.beginPath(); g.moveTo(cx + Math.cos(q) * r * 1.22, cy + Math.sin(q) * r * 1.22); g.lineTo(cx + Math.cos(q) * (r * 1.22 + len), cy + Math.sin(q) * (r * 1.22 + len)); g.stroke(); }
    g.fillStyle = '#ffc531'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.fillStyle = 'rgb(255 122 60 / 0.4)'; for (const m of [-1, 1]) { g.beginPath(); g.ellipse(cx + m * R * 0.58 + k.lx * 5, cy + R * 0.28 + k.ly * 4, R * 0.15, R * 0.1, 0, 0, 7); g.fill(); }
    const D = '#2b1a0b', ox = k.lx * R * 0.12, oy = k.ly * R * 0.1;
    g.fillStyle = D; g.strokeStyle = D; g.lineWidth = R * 0.075;
    for (const m of [-1, 1]) { const ex = cx + m * R * 0.33 + ox, ey = cy - R * 0.1 + oy, open = (1 - k.nap) * (Math.sin(t * 0.9) > 0.985 ? 0.1 : 1); if (open < 0.3) { g.beginPath(); g.arc(ex, ey, R * 0.12, 0.2, Math.PI - 0.2); g.stroke(); } else { g.beginPath(); g.ellipse(ex, ey, R * 0.085, R * 0.13 * open, 0, 0, 7); g.fill(); } }
    g.beginPath(); if (k.nap > 0.6) g.ellipse(cx + ox, cy + R * 0.34 + oy, R * 0.07, R * (0.07 + 0.03 * Math.sin(t * 1.6)), 0, 0, 7); else g.arc(cx + ox, cy + R * 0.2 + oy, R * (0.24 + k.pop * 0.1), 0.25, Math.PI - 0.25); g.stroke();
    if (k.shade > 0.02) { const y = cy - R * 0.12 + oy - (1 - k.shade) * R * 0.95; g.globalAlpha = k.shade; g.fillStyle = '#1b1f2a'; for (const m of [-1, 1]) { g.beginPath(); g.roundRect(cx + ox + (m < 0 ? -R * 0.66 : R * 0.06), y - R * 0.17, R * 0.6, R * 0.36, [R * 0.06, R * 0.06, R * 0.2, R * 0.2]); g.fill(); } g.fillRect(cx + ox - R * 0.7, y - R * 0.17, R * 1.4, R * 0.08); g.fillStyle = 'rgb(255 255 255 / 0.5)'; g.beginPath(); g.moveTo(cx + ox - R * 0.5, y - R * 0.06); g.lineTo(cx + ox - R * 0.36, y - R * 0.06); g.lineTo(cx + ox - R * 0.5, y + R * 0.12); g.fill(); g.globalAlpha = 1; }
    if (k.nap > 0.6) { g.fillStyle = ink; g.textAlign = 'center'; for (let i = 0; i < 3; i++) { const q = (t * 0.35 + i / 3) % 1; g.globalAlpha = Math.sin(q * Math.PI) * 0.8; g.font = `700 ${R * (0.18 + q * 0.2)}px 'Anybody Variable', sans-serif`; g.fillText('z', cx + R * (1.05 + q * 0.5), cy - R * (0.5 + q * 0.8)); } g.globalAlpha = 1; }
  }, [uv]);
  return <canvas ref={ref} className={css.toy} aria-hidden="true" />;
}

/** Clothes as outlines on a unit square; each hangs from its top edge. */
const WASH: { w: number; h: number; c: string; d: string; s: [number, number][] }[] = [
  { w: 0.95, h: 0.95, c: '#fff4e3', d: '#ff6f52', s: [[0.27, 0], [0.4, 0.07], [0.6, 0.07], [0.73, 0], [1, 0.2], [0.87, 0.42], [0.76, 0.35], [0.76, 1], [0.24, 1], [0.24, 0.35], [0.13, 0.42], [0, 0.2]] },
  { w: 0.68, h: 1.25, c: '#27475f', d: '#ffc94a', s: [[0.05, 0], [0.95, 0], [1, 1], [0.62, 1], [0.5, 0.34], [0.38, 1], [0, 1]] },
  { w: 1.25, h: 1.05, c: '#ffcf4d', d: '#ff8a3c', s: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { w: 0.32, h: 0.62, c: '#e8503f', d: '#fff4e3', s: [[0.1, 0], [0.75, 0], [0.75, 0.6], [1, 0.85], [0.9, 1], [0.45, 1], [0.1, 0.72]] },
  { w: 0.32, h: 0.62, c: '#e8503f', d: '#fff4e3', s: [[0.1, 0], [0.75, 0], [0.75, 0.6], [1, 0.85], [0.9, 1], [0.45, 1], [0.1, 0.72]] },
  { w: 0.9, h: 1.3, c: '#ff9db0', d: '#fff4e3', s: [[0.3, 0], [0.7, 0], [0.72, 0.32], [1, 1], [0, 1], [0.28, 0.32]] },
];
const NX = 5, NY = 6;
interface Cloth { i: number; x: number; p: Float32Array; o: Float32Array; w: number; h: number }

/** A washing line in this hour's wind. Real cloth: brush it. */
export function Washing({ kmh, gust }: { kmh: number; gust: number }) {
  const s = useRef<{ key: string; all: Cloth[] }>({ key: '', all: [] });
  const { ref } = useToy(({ g, w, h, t, dt, hand, ink }) => {
    const u = Math.min(h * 0.42, w * 0.21), sag = (x: number) => h * 0.13 + Math.sin((x / w) * Math.PI) * h * 0.07 + Math.sin(t * 1.7 + x * 0.01) * Math.min(4, kmh * 0.06);
    const key = `${Math.round(w)}x${Math.round(h)}`;
    if (s.current.key !== key) {
      const all: Cloth[] = []; let x = u * 0.22;
      for (let i = 0; x < w - u * 0.3 && i < 24; i++) { const k = WASH[i % WASH.length]!, cw = k.w * u, ch = k.h * u; if (x + cw > w - 6) break; const p = new Float32Array(NX * NY * 2); for (let a = 0; a < NY; a++) for (let b = 0; b < NX; b++) { p[(a * NX + b) * 2] = x + (b / (NX - 1)) * cw; p[(a * NX + b) * 2 + 1] = sag(x) + (a / (NY - 1)) * ch; } all.push({ i: i % WASH.length, x, p, o: p.slice(), w: cw, h: ch }); x += cw + u * 0.16; }
      s.current = { key, all };
    }
    g.strokeStyle = ink; g.lineWidth = 2.5; g.beginPath(); for (let x = 0; x <= w; x += 12) if (x) g.lineTo(x, sag(x)); else g.moveTo(x, sag(x)); g.stroke();
    const step = 1 / 60, times = Math.max(1, Math.min(3, Math.round(dt / step)));
    for (const c of s.current.all) {
      const rx = c.w / (NX - 1), ry = c.h / (NY - 1);
      for (let z = 0; z < times; z++) {
        const T = t + z * step, burst = 0.55 + 0.45 * Math.sin(T * 0.9 + c.x * 0.006) + Math.max(0, Math.sin(T * 0.37 + 1)) ** 6 * (gust - kmh) / Math.max(8, kmh);
        for (let q = NX; q < NX * NY; q++) {
          const i = q * 2, x = c.p[i]!, y = c.p[i + 1]!, ax = kmh * 26 * burst * (0.7 + 0.5 * Math.sin(T * 5 + y * 0.05 + c.x)) , ay = 900 + Math.sin(T * 7 + x * 0.06) * kmh * 13;
          let vx = (x - c.o[i]!) * 0.965, vy = (y - c.o[i + 1]!) * 0.965;
          const d = Math.hypot(x - hand.x, y - hand.y); if (d < 52) { vx += hand.dx * 0.24 * (1 - d / 52); vy += hand.dy * 0.18 * (1 - d / 52); }
          c.o[i] = x; c.o[i + 1] = y; c.p[i] = x + vx + ax * step * step; c.p[i + 1] = y + vy + ay * step * step;
        }
        for (let b = 0; b < NX; b++) { const x = c.x + b * rx; c.p[b * 2] = x; c.p[b * 2 + 1] = sag(x); }
        const tie = (a: number, b: number, rest: number) => { const i = a * 2, j = b * 2, dx = c.p[j]! - c.p[i]!, dy = c.p[j + 1]! - c.p[i + 1]!, d = Math.hypot(dx, dy) || 1, k = ((d - rest) / d) * 0.5, fa = a < NX ? 0 : b < NX ? 2 : 1, fb = b < NX ? 0 : a < NX ? 2 : 1; c.p[i]! += dx * k * fa; c.p[i + 1]! += dy * k * fa; c.p[j]! -= dx * k * fb; c.p[j + 1]! -= dy * k * fb; };
        for (let n = 0; n < 4; n++) for (let a = 0; a < NY; a++) for (let b = 0; b < NX; b++) { const q = a * NX + b; if (b < NX - 1) tie(q, q + 1, rx); if (a < NY - 1) tie(q, q + NX, ry); if (b < NX - 1 && a < NY - 1) tie(q, q + NX + 1, Math.hypot(rx, ry)); }
      }
      const at = (x: number, y: number): [number, number] => { const fx = Math.min(NX - 1.001, x * (NX - 1)), fy = Math.min(NY - 1.001, y * (NY - 1)), a = Math.floor(fy), b = Math.floor(fx), kx = fx - b, ky = fy - a, v = (r: number, q: number, o: number) => c.p[(r * NX + q) * 2 + o]!; return [0, 1].map((o) => lerp(lerp(v(a, b, o), v(a, b + 1, o), kx), lerp(v(a + 1, b, o), v(a + 1, b + 1, o), kx), ky)) as [number, number]; };
      const k = WASH[c.i]!, trace = (pts: [number, number][], close = true) => { g.beginPath(); pts.forEach(([x, y], i) => { const n = pts[(i + 1) % pts.length]!, last = i === pts.length - 1; if (!i) g.moveTo(...at(x, y)); if (last && !close) return; for (let q = 1; q <= 5; q++) g.lineTo(...at(lerp(x, n[0], q / 5), lerp(y, n[1], q / 5))); }); if (close) g.closePath(); };
      trace(k.s); g.fillStyle = k.c; g.fill(); g.save(); g.clip();
      g.strokeStyle = k.d; g.lineWidth = u * 0.075; for (const y of c.i === 0 ? [0.55, 0.68, 0.81] : c.i === 2 ? [0.2, 0.4, 0.6, 0.8] : c.i === 1 ? [0.03] : c.i === 5 ? [0.92] : [0.12, 0.25]) { trace([[0, y], [1, y]], false); g.stroke(); }
      // Folds, from how much each column has been squeezed.
      g.strokeStyle = 'rgb(10 30 40 / 0.13)'; g.lineWidth = u * 0.05; for (const x of [0.3, 0.68]) { trace([[x, 0.12], [x, 1]], false); g.stroke(); }
      g.restore();
      g.fillStyle = '#b9824d'; for (const x of [0.16, 0.84]) { const [px, py] = at(x, 0); g.fillRect(px - 2.5, py - 9, 5, 17); }
    }
  }, [kmh, gust]);
  return <canvas ref={ref} className={css.toy} data-drag aria-hidden="true" />;
}

/** Rain on an umbrella you can move. Dry hours leave it folded; a tap makes it rain for a moment, just for fun. */
export function Brolly({ mm }: { mm: number }) {
  const s = useRef({ x: 0.5, y: 0.52, open: 0, tilt: 0, pretend: 0, was: false, drops: [] as { x: number; y: number; v: number; vx: number; s: number }[] });
  const { ref } = useToy(({ g, w, h, t, dt, hand, ink, accent }) => {
    const k = s.current, e = Math.min(1, dt * 6), R = Math.min(w * 0.3, h * 0.36);
    if (hand.down && !k.was) k.pretend = 2.6; k.was = hand.down; k.pretend = Math.max(0, k.pretend - dt);
    const fall = Math.max(mm, k.pretend > 0.4 ? 5 : 0), tx = hand.in ? hand.x / w : 0.5 + Math.sin(t * 0.4) * 0.03;
    k.tilt = lerp(k.tilt, (tx - k.x) * 1.5, e); k.x = lerp(k.x, tx, e); k.y = lerp(k.y, hand.in ? Math.min(0.62, Math.max(0.42, hand.y / h)) : 0.54, e); k.open = lerp(k.open, fall > 0.15 ? 1 : 0, Math.min(1, dt * 5));
    const cx = k.x * w, cy = k.y * h, n = Math.round(Math.min(130, (fall > 0.05 ? 14 : 0) + fall * 9) * Math.min(1.6, w / 330));
    if (k.drops.length < n) for (let i = 0; i < 4 && k.drops.length < n; i++) k.drops.push({ x: Math.random() * w, y: -20 - Math.random() * h * 0.4, v: h * (1.3 + Math.random() * 0.6), vx: 0, s: 0 });
    g.strokeStyle = accent; g.lineCap = 'round';
    k.drops = k.drops.filter((d) => {
      d.y += d.v * dt; d.x += d.vx * dt; if (d.s) d.v += dt * h * 5;
      const dx = d.x - cx;
      if (!d.s && k.open > 0.5 && Math.abs(dx) < R && d.y > cy - Math.sqrt(R * R - dx * dx) * 0.78) { d.s = 1; d.vx = dx * 1.4 + (Math.random() - 0.5) * 60; d.v = -h * (0.2 + Math.random() * 0.25); }
      g.lineWidth = d.s ? 2.5 : 3; g.globalAlpha = d.s ? 0.8 : 1; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - d.vx * 0.012, d.y - (d.s ? 4 : 15)); g.stroke();
      return d.y < h + 20;
    });
    g.globalAlpha = 1;
    g.save(); g.translate(cx, cy); g.rotate(k.tilt); g.strokeStyle = ink; g.lineWidth = Math.max(3, R * 0.045); g.beginPath(); g.moveTo(0, -R * 0.8); g.lineTo(0, R * 0.92); g.arc(-R * 0.12, R * 0.92, R * 0.12, 0, Math.PI); g.stroke();
    const o = 0.16 + k.open * 0.84, seg = 6, cols = ['#ffcb3d', '#ff5f45'];
    for (let i = 0; i < seg; i++) { const a = -1 + (2 * i) / seg, b = -1 + (2 * (i + 1)) / seg; g.fillStyle = cols[i % 2]!; g.beginPath(); g.moveTo(0, -R * 0.82); g.quadraticCurveTo(a * R * o * 0.95, -R * 0.78, a * R * o, lerp(R * 0.35, 0, k.open)); g.quadraticCurveTo(((a + b) / 2) * R * o, lerp(R * 0.3, -R * 0.13, k.open), b * R * o, lerp(R * 0.35, 0, k.open)); g.quadraticCurveTo(b * R * o * 0.95, -R * 0.78, 0, -R * 0.82); g.fill(); }
    g.restore();
  }, [mm]);
  return <canvas ref={ref} className={css.toy} data-drag aria-hidden="true" />;
}

/** A steamed-up window. Wipe it; damp air steams it again. */
export function Window({ humidity }: { humidity: number }) {
  const s = useRef({ fog: null as HTMLCanvasElement | null, w: 0, h: 0, px: -1, py: -1 });
  const sky = useMemo(() => { const n = random(41); return Array.from({ length: 15 }, (_, i) => ({ x: i / 14, w: 0.05 + n() * 0.05, h: 0.18 + n() * 0.45, c: ['#ff8a5c', '#ffcf5a', '#ffe9c9', '#f0606b'][i % 4]! })); }, []);
  const { ref } = useToy(({ g, w, h, t, dt, hand, ink }) => {
    const k = s.current, damp = clamp01((humidity - 25) / 65);
    g.fillStyle = '#1f7f95'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(w * 0.72, h * 0.34, h * 0.13, 0, 7); g.fill();
    for (const b of sky) { g.fillStyle = b.c; g.fillRect(b.x * w - (b.w * w) / 2, h - b.h * h, b.w * w, h); g.fillStyle = 'rgb(20 50 70 / 0.35)'; for (let y = h - b.h * h + 9; y < h; y += 14) g.fillRect(b.x * w - b.w * w * 0.28, y, b.w * w * 0.56, 5); }
    if (!k.fog || k.w !== w || k.h !== h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d')!; q.fillStyle = '#e9f6f6'; q.fillRect(0, 0, w, h); Object.assign(k, { fog: c, w, h }); }
    const q = k.fog!.getContext('2d')!;
    q.globalCompositeOperation = 'source-over'; q.globalAlpha = dt * 0.12 * damp; q.fillStyle = '#e9f6f6'; q.fillRect(0, 0, w, h); q.globalAlpha = 1;
    if (hand.in) { q.globalCompositeOperation = 'destination-out'; q.lineCap = 'round'; q.lineWidth = Math.min(44, h * 0.24); q.beginPath(); q.moveTo(hand.x - hand.dx, hand.y - hand.dy); q.lineTo(hand.x + 0.1, hand.y); q.stroke(); }
    g.globalAlpha = 0.25 + damp * 0.7; g.drawImage(k.fog!, 0, 0); g.globalAlpha = 0.85; g.fillStyle = '#c9ecef';
    for (let i = 0; i < damp * 16; i++) { const x = ((i * 0.618) % 1) * w, y = (((i * 0.37) % 1) * h + t * (3 + (i % 5) * 4)) % (h + 20); g.beginPath(); g.ellipse(x, y, 2.6, 4 + (i % 3), 0, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.strokeStyle = ink; g.lineWidth = 9; g.strokeRect(0, 0, w, h); g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  }, [humidity]);
  return <canvas ref={ref} className={css.toy} data-drag aria-hidden="true" />;
}

/** A jar of this hour's air: more fine particles, more specks. Swirl it. */
export function Jar({ pm }: { pm: number }) {
  const s = useRef<{ x: number; y: number; vx: number; vy: number; r: number }[]>([]);
  const { ref } = useToy(({ g, w, h, t, dt, hand, ink, accent }) => {
    const H = h * 0.88, W = Math.min(w * 0.72, H * 0.78), x0 = (w - W) / 2, y0 = h * 0.12, n = Math.round(10 + Math.min(1, pm / 200) * 520), all = s.current;
    while (all.length < n) { const a = Math.random(); all.push({ x: Math.random(), y: Math.random(), vx: 0, vy: 0, r: 1.4 + a * a * 4.2 }); }
    if (all.length > n) all.length = n;
    const jar = () => { g.beginPath(); g.roundRect(x0, y0 + H * 0.06, W, H * 0.92, [W * 0.2, W * 0.2, W * 0.13, W * 0.13]); };
    jar(); g.globalAlpha = 0.5; g.fillStyle = '#ffffff'; g.fill(); g.globalAlpha = Math.min(0.55, pm / 260); g.fillStyle = '#b08a4e'; g.fill(); g.globalAlpha = 1;
    g.save(); jar(); g.clip(); g.fillStyle = '#4a3423';
    for (const [i, d] of all.entries()) {
      const px = x0 + d.x * W, py = y0 + H * 0.06 + d.y * H * 0.92, q = Math.hypot(px - hand.x, py - hand.y);
      if (q < 90) { const f = 1 - q / 90; d.vx += (hand.dx * 0.3 - (py - hand.y) * 0.03 * Math.sign(hand.dx || 1) * Math.min(1, Math.abs(hand.dx))) * f; d.vy += (hand.dy * 0.3 + (px - hand.x) * 0.03 * Math.sign(hand.dx || 1) * Math.min(1, Math.abs(hand.dx))) * f; }
      d.vx = d.vx * 0.965 + Math.sin(t * 0.7 + i * 1.7) * 0.05; d.vy = d.vy * 0.965 + Math.cos(t * 0.6 + i * 2.3) * 0.05;
      d.x += (d.vx * dt * 26) / W; d.y += (d.vy * dt * 26) / H;
      if (d.x < 0.02 || d.x > 0.98) { d.vx *= -0.8; d.x = Math.min(0.98, Math.max(0.02, d.x)); } if (d.y < 0.03 || d.y > 0.97) { d.vy *= -0.8; d.y = Math.min(0.97, Math.max(0.03, d.y)); }
      g.beginPath(); g.arc(px, py, d.r, 0, 7); g.fill();
    }
    g.restore();
    jar(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); g.fillStyle = accent; g.beginPath(); g.roundRect(x0 + W * 0.09, y0 - H * 0.055, W * 0.82, H * 0.13, 7); g.fill();
    g.strokeStyle = 'rgb(255 255 255 / 0.8)'; g.lineWidth = W * 0.045; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + W * 0.13, y0 + H * 0.28); g.lineTo(x0 + W * 0.13, y0 + H * 0.6); g.stroke();
  }, [pm]);
  return <canvas ref={ref} className={css.toy} data-drag aria-hidden="true" />;
}
