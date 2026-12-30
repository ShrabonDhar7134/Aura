import { mix, skyColours, skyMood, themeAt, toHex, toLab, typeFor } from '../design/palette';
import { dayLight, scoreAll, rulesFor, sunAt, type ProfileId, type Sens } from '../engine';
import type { CityWeather } from '../data/types';

export const CARD = { w: 1080, h: 1350 };
const rng = (seed: number) => { let r = (seed % 2147483646) + 1; return () => (r = (r * 16807) % 2147483647) / 2147483647; };

export interface CardInput { w: CityWeather; hour: number; headline: string; profile: ProfileId; sens: Sens; date: string; sim: boolean; seed: number }

/**
 * One day as a core sample. The sky is the chosen hour; below the city lie 24 layers, midnight at the bottom,
 * each in its own hour's colour and as thick as that hour suits you. The seed only changes the hand that draws it.
 */
export function drawCard(cv: HTMLCanvasElement, { w, hour, headline, profile, sens, date, sim, seed }: CardInput): void {
  const { w: W, h: H } = CARD;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!, n = rng(seed * 7919 + hour);
  const day = Math.floor(hour / 24) * 24, x = w.hours[hour]!;
  const alt = sunAt(w, hour + 0.5).altitude, morning = hour % 24 < 12;
  const t = themeAt({ altitude: alt, morning, ...skyMood(x) });
  const HZ = 800;

  const sky = g.createLinearGradient(0, 0, 0, HZ);
  for (let i = 0; i <= 10; i++) sky.addColorStop(i / 10, toHex(mix(t.top, t.horizon, (i / 10) ** 2)));
  g.fillStyle = sky; g.fillRect(0, 0, W, HZ + 60);

  const L = dayLight(w, day / 24), rise = L.sunrise ?? day + 6, set = L.sunset ?? day + 18;
  const k = Math.min(1.08, Math.max(-0.08, (hour + 0.5 - rise) / (set - rise)));
  const sx = 170 + k * (W - 340), sy = HZ - 40 - Math.sin(Math.max(0, Math.min(1, k)) * Math.PI) * 170;
  if (alt < -4) { g.fillStyle = toHex(t.ink); for (let i = 0; i < 90; i++) { g.globalAlpha = 0.25 + n() * 0.6; g.fillRect(n() * W, n() * HZ * 0.8, 3, 3); } g.globalAlpha = 1; }
  // Rings around the sun, like contour lines of warmth.
  for (let i = 6; i > 0; i--) { g.globalAlpha = 0.09; g.fillStyle = toHex(t.sun); g.beginPath(); g.arc(sx, sy, 78 + i * i * 9, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = toHex(t.sun); g.beginPath(); g.arc(sx, sy, 78, 0, 7); g.fill();

  if ((x.rain ?? 0) > 0.1) { g.strokeStyle = toHex(t.ink); g.globalAlpha = 0.3; g.lineWidth = 3; for (let i = 0; i < 40 + (x.rain ?? 0) * 22; i++) { const a = n() * W, b = n() * HZ; g.beginPath(); g.moveTo(a, b); g.lineTo(a - 9, b + 40); g.stroke(); } g.globalAlpha = 1; }
  if ((x.wind ?? 0) > 14) { g.strokeStyle = toHex(t.ink); g.globalAlpha = 0.28; g.lineWidth = 3; for (let i = 0; i < 9; i++) { const y = 380 + n() * 330, a = n() * W * 0.6; g.beginPath(); g.moveTo(a, y); g.bezierCurveTo(a + 130, y - 40, a + 260, y + 44, a + 420, y - 6); g.stroke(); } g.globalAlpha = 1; }

  // The city: three rows of paper, darker towards the front.
  const lit = alt < 2;
  for (let row = 0; row < 3; row++) {
    const c = mix(mix(t.horizon, t.dark ? t.ink : t.top, 0.25), toLab('#0b2430'), 0.22 + row * 0.27);
    for (let a = -30; a < W; ) {
      const bw = 34 + n() * 46, mid = Math.exp(-(((a - 690) / 190) ** 2)), h = 40 + n() * 70 + mid * (90 + n() * 210) * (1 - row * 0.3) - row * 12;
      g.fillStyle = toHex(c); g.fillRect(a, HZ - h, bw, h + 60);
      if (lit) { g.fillStyle = '#ffd59a'; for (let yy = HZ - h + 14; yy < HZ - 16; yy += 20) for (let xx = a + 8; xx < a + bw - 10; xx += 15) if (n() > 0.62) g.fillRect(xx, yy, 6, 9); }
      a += bw + 3;
    }
  }

  const scored = scoreAll(w, rulesFor(profile, sens)).slice(day, day + 24);
  const raw = scored.map((s) => 7 + ((s.score ?? 0) / 100) * 30), total = raw.reduce((a, b) => a + b, 0), room = H - HZ;
  let y = HZ, prev = Array.from({ length: 13 }, () => HZ + (n() - 0.5) * 22);
  for (let h = 23; h >= 0; h--) {
    const s = w.hours[day + h]!, a = sunAt(w, day + h + 0.5).altitude, c = skyColours({ altitude: a, morning: h < 12, ...skyMood(s) });
    g.fillStyle = toHex(mix(c.top, c.horizon, 0.35 + (h % 2) * 0.4));
    g.beginPath(); g.moveTo(0, H); g.lineTo(0, prev[0]!);
    for (let i = 1; i < 13; i++) { const px = ((i - 1) / 12) * W, qx = (i / 12) * W; g.bezierCurveTo(px + 45, prev[i - 1]!, qx - 45, prev[i]!, qx, prev[i]!); }
    g.lineTo(W, H); g.fill();
    const th = (raw[h]! / total) * room;
    if (h === hour % 24) { g.fillStyle = toHex(t.sun); g.strokeStyle = '#0b2430'; g.lineWidth = 5; g.beginPath(); g.arc(W - 76, y + th / 2, 17, 0, 7); g.fill(); g.stroke(); }
    y += th; prev = prev.map((v) => v + th + (n() - 0.5) * 7 + (y - th - v) * 0.12);
  }

  const { wght } = typeFor(x.feels, x.wind);
  g.fillStyle = toHex(t.ink); g.textBaseline = 'alphabetic';
  g.font = `${Math.round(wght)} 104px 'Anybody Variable', sans-serif`;
  let line = '', ty = 170;
  for (const word of headline.split(' ')) { const next = line ? `${line} ${word}` : word; if (g.measureText(next).width > W - 150 && line) { g.fillText(line, 70, ty); ty += 104; line = word; } else line = next; }
  g.fillText(line, 70, ty);
  g.font = "600 32px 'Instrument Sans Variable', sans-serif";
  g.fillText(`${w.city.name}, ${date}`, 74, 72);
  const label = sim ? 'Simulation' : w.source === 'demo' ? 'Demo data' : 'Data: Open-Meteo, CAMS';
  const tw = g.measureText(`AURA   ${label}`).width;
  g.fillStyle = '#0b2430'; g.fillRect(0, H - 62, tw + 100, 62);
  g.fillStyle = '#f7efe6'; g.fillText(`AURA   ${label}`, 50, H - 20);
}
