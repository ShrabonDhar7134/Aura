import { toHex } from '../design/palette';
import { env } from '../world/env';
import { wake } from '../world/stage';
import { isCalm } from '../store/time';
import { resetOrbit, toybox, toys } from '../world/toybox';

export const canFilm = () => typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
export const FILM = { w: 720, h: 1280, ms: 12_000 };
export interface Words { headline: string; clock: string; place: string; label: string }

/** One upright frame: the sky and city from the canvas, the answer in type, and what the data is. */
export function drawFrame(g: CanvasRenderingContext2D, shot: HTMLCanvasElement, t: Words): void {
  const { w: W, h: H } = FILM, k = Math.max(W / shot.width, H / shot.height), dw = shot.width * k, dh = shot.height * k;
  g.drawImage(shot, (W - dw) / 2, (H - dh) / 2, dw, dh);
  g.fillStyle = toHex(env.a.theme.ink); g.textBaseline = 'alphabetic';
  if ('fontStretch' in g) g.fontStretch = 'condensed';
  g.font = "640 92px 'Anybody Variable', sans-serif";
  let line = '', y = 230;
  for (const word of t.headline.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && g.measureText(next).width > W - 104) { g.fillText(line, 52, y); y += 88; line = word; } else line = next; }
  g.fillText(line, 52, y);
  if ('fontStretch' in g) g.fontStretch = 'normal';
  g.font = "600 34px 'Instrument Sans Variable', sans-serif";
  g.fillText(`${t.place}, ${t.clock}`, 54, 108);
  const words = `AURA   ${t.label}`; const n = g.measureText(words).width;
  g.fillStyle = '#062029'; g.beginPath(); g.roundRect(40, H - 112, n + 56, 66, 33); g.fill();
  g.fillStyle = '#f7efe6'; g.fillText(words, 68, H - 67);
}

/** Records while `words` keeps telling it what the page says. Everything stays on this device. */
export async function film(words: () => Words, seconds: (left: number) => void, stop: AbortSignal): Promise<File> {
  const cv = document.createElement('canvas'); cv.width = FILM.w; cv.height = FILM.h;
  const g = cv.getContext('2d')!;
  const type = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x)) ?? '';
  const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), videoBitsPerSecond: 7_000_000 }), parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise<void>((ok, no) => { rec.onstop = () => ok(); rec.onerror = () => no(new Error('recorder')); });
  const t0 = performance.now();
  let raf = 0, cue = 0.1;
  const tick = (t: number) => {
    const shot = toybox.photo?.();
    if (shot) drawFrame(g, shot, words());
    wake(300);
    // One slow sweep around the city. Night ends with fireworks, and every tower jumps.
    const p = (t - t0) / FILM.ms;
    if (!isCalm()) { const k = p * p * (3 - 2 * p); Object.assign(toybox.orbit, { az: -0.42 + k * 0.86, el: 0.13 + 0.07 * Math.sin(p * Math.PI), far: 47 - 9 * k, x: 1, y: 7, z: 0 }); }
    if (p > cue) { if (cue < 0.7) toybox.show?.('tower'); else toys.firework?.(); cue = cue < 0.3 ? 0.36 : cue < 0.7 ? 0.8 : cue + 0.02; }
    seconds(Math.max(0, Math.ceil((FILM.ms - (t - t0)) / 1000)));
    if (stop.aborted || t - t0 >= FILM.ms) rec.stop(); else raf = requestAnimationFrame(tick);
  };
  toybox.filming = true;
  rec.start(500);
  raf = requestAnimationFrame(tick);
  try { await done; } finally { toybox.filming = false; resetOrbit(); cancelAnimationFrame(raf); stream.getTracks().forEach((k) => k.stop()); }
  if (stop.aborted) throw new DOMException('Stopped', 'AbortError');
  const kind = (type || 'video/webm').split(';')[0]!;
  return new File(parts, `aura-my-day.${kind.endsWith('mp4') ? 'mp4' : 'webm'}`, { type: kind });
}

export function save(file: File): void {
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
}
