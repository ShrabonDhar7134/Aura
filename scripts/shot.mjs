// Usage: node scripts/shot.mjs name [--w 390] [--path /] [--demo clear-dawn] [--profile runner] [--at 14] [--scroll 600] [--calm] [--nogl]
import { chromium } from '@playwright/test';
const a = process.argv.slice(2), name = a[0];
const opt = (k, d) => { const i = a.indexOf(`--${k}`); return i < 0 ? d : a[i + 1]?.startsWith('--') || a[i + 1] === undefined ? true : a[i + 1]; };
const w = +opt('w', 390), h = +opt('h', w < 700 ? 844 : 900);
const base = process.env.BASE ?? 'http://localhost:4173';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: opt('calm') ? 'reduce' : 'no-preference' });
p.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|THREE.Clock/.test(m.text())) console.log(name, m.type(), m.text().slice(0, 300)); });
p.on('pageerror', (e) => console.log(name, 'PAGEERROR', e.message.slice(0, 400)));
const state = { profile: opt('profile', 'runner'), welcomed: true, lastDemo: opt('demo', 'clear-dawn'), quality: opt('nogl') ? 'off' : opt('q', 'medium') };
await p.addInitScript((s) => { if (!localStorage.getItem('aura.settings')) localStorage.setItem('aura.settings', JSON.stringify({ state: s, version: 1 })); }, state);
await p.goto(base + opt('path', '/'));
await p.waitForTimeout(+opt('wait', 3500));
const at = opt('at');
if (at !== undefined) { const s = p.getByRole('slider', { name: /Time of day/ }).first(); await s.focus(); await s.press('Home'); for (let i = 0; i < +at; i++) await s.press('ArrowRight'); await s.blur(); await p.waitForTimeout(2200); }
const sc = opt('scroll'); if (sc) { await p.evaluate((y) => scrollTo(0, y), +sc); await p.waitForTimeout(1500); }
const click = opt('click'); if (click) { await p.getByRole('button', { name: new RegExp(click) }).first().click(); await p.waitForTimeout(1500); }
if (opt('full')) { const H = await p.evaluate(() => document.body.scrollHeight); for (let y = 0; y < H; y += h * 0.7) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(350); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(900); }
await p.screenshot({ path: `.shots/${name}.png`, fullPage: !!opt('full') });
await b.close();
