/** Contact sheet of the 3D sets at fixed moments. ?who=a,b&w=390&h=375&alt=40&az=120&rain=0&cloud=.3&vis=16000&pm=30&t=2&act=0.6 */
import { Stage } from '../../src/cast/Stage';
import { skyMood, themeAt } from '../../src/design/palette';
import type { ProfileId } from '../../src/engine';
const q = new URLSearchParams(location.search), n = (k: string, d: number) => Number(q.get(k) ?? d), W = n('w', 390), H = n('h', 375), who = (q.get('who') ?? 'runner').split(','), cols = n('cols', 4);
const out = document.getElementById('o') as HTMLCanvasElement; out.width = W * Math.min(cols, who.length); out.height = H * Math.ceil(who.length / cols); const g = out.getContext('2d')!;
const rain = n('rain', 0), cloud = n('cloud', 0.3), visibility = n('vis', 16000), pm25 = n('pm', 30), altitude = n('alt', 38), azimuth = n('az', 125), mood = skyMood({ rain, cloud: cloud * 100, pm25, visibility });
const e = { theme: themeAt({ altitude, morning: azimuth < 180, ...mood }), altitude, azimuth, cloud, rain, wind: n('wind', 9), visibility, pm25 };
for (const [i, id] of who.entries()) {
  const c = document.createElement('canvas'), s = new Stage(c, id as ProfileId, !!n('low', 0)); await s.ready; s.resize(W, H); await new Promise((r) => setTimeout(r, 350));
  for (let k = 0; k < n('t', 1.5) * 25; k++) s.step(0.04, e);
  if (q.has('act')) { s.act(); s.step(0.04, e); s.frame(0.001, e); for (let k = 0; k < n('act', 0.6) * 25; k++) s.step(0.04, e); }
  const t0 = performance.now(); s.frame(0.001, e); g.drawImage(c, (i % cols) * W, Math.floor(i / cols) * H, W, H); console.log(id, s.stats, Math.round(performance.now() - t0), 'ms'); s.dispose();
}
document.title = 'done';
