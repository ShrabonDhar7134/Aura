/**
 * Records one real session of the live app (weather, air, map tiles, routes, satellite pictures) for the offline preview.
 * Usage: npm run preview, then: node scripts/tape.mjs [firstJob] [lastJob]. Runs add to showcase/tape/index.json.
 */
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const OUT = 'showcase/tape', [a = '0', z = '99'] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const book = `${OUT}/index.json`, tape = existsSync(book) ? JSON.parse(readFileSync(book, 'utf8')) : { at: Date.now(), files: {} };
const C = (id, name, region, lat, lon) => ({ id, name, region, lat, lon });
const maps = [C('chennai', 'Chennai', 'Tamil Nadu, India', 13.0827, 80.2707), C('kolkata', 'Kolkata', 'West Bengal, India', 22.5726, 88.3639), C('bengaluru', 'Bengaluru', 'Karnataka, India', 12.9716, 77.5946), C('leh', 'Leh', 'Ladakh, India', 34.1526, 77.5771)];
const skies = [C('delhi', 'Delhi', 'India', 28.6139, 77.209), C('london', 'London', 'United Kingdom', 51.5072, -0.1276), C('tokyo', 'Tokyo', 'Japan', 35.6762, 139.6503), C('reykjavik', 'Reykjavík', 'Iceland', 64.1466, -21.9426)];
const who = ['runner', 'photographer', 'parent', 'rider', 'commuter', 'asthma', 'worker', 'gardener'];
const jobs = [...maps.flatMap((city) => who.map((profile, i) => ({ city, profile, path: '/go', extra: i === 0 }))), ...[...maps, ...skies].map((city) => ({ city, profile: 'asthma', path: '/breathe' })), { city: maps[0], profile: 'runner', path: '/globe', quality: 'low' }].slice(+a, +z);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(process.env.HTTPS_PROXY && { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } }) });
const saving = [];
const run = async (j) => {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 900 }, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('response', (r) => {
    const url = r.url(); if (!/^https:/.test(url) || r.status() !== 200 || tape.files[url]) return;
    const type = r.headers()['content-type'] ?? '', ext = /json/.test(type) ? 'json' : /jpe?g/.test(type) ? 'jpg' : /png/.test(type) ? 'png' : 'bin';
    saving.push(r.body().then((b) => { const f = `${createHash('sha1').update(url).digest('hex').slice(0, 14)}.${ext}`; writeFileSync(`${OUT}/${f}`, b); tape.files[url] = f; }).catch(() => {}));
  });
  await p.addInitScript((s) => localStorage.setItem('aura.settings', JSON.stringify({ state: s, version: 1 })), { welcomed: true, profile: j.profile, city: j.city, quality: j.quality ?? 'off' });
  await p.goto(`http://localhost:4173${j.path}`); await p.waitForTimeout(j.path === '/go' ? 13_000 : 7000);
  if (j.extra) {
    const tap = (n) => p.getByRole('button', { name: n }).first().click({ timeout: 4000 }).catch(() => {});
    await tap('Satellite picture'); await p.waitForTimeout(4000); await tap('Satellite picture'); await tap('Follow the way'); await p.waitForTimeout(9000);
    await p.locator('[role=group][aria-label*="laces"] button').nth(1).click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(8000);
  }
  await ctx.close(); console.log(j.city.id, j.profile, j.path);
};
const queue = [...jobs]; await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await run(queue.shift()); }));
await Promise.all(saving); await browser.close();
writeFileSync(book, JSON.stringify(tape, null, 0)); console.log(Object.keys(tape.files).length, 'files');
