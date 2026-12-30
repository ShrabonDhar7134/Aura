// Lab measurement on an emulated phone: 4x CPU slowdown, 1.6 Mbps down, 150 ms round trip.
// The service worker is blocked: its own downloads bypass the throttle and would flatter the numbers.
// Software rendering makes frame rates meaningless here, so only loading, layout shift and memory are reported.
// Usage: npm run build && npm run preview, then: node scripts/perf.mjs
import { chromium } from '@playwright/test';
const b = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc'] });
const runs = [];
for (let i = 0; i < 5; i++) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const p = await c.newPage(), s = await c.newCDPSession(p);
  await s.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await s.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  await p.addInitScript(() => {
    localStorage.setItem('aura.settings', JSON.stringify({ state: { welcomed: true, lastDemo: 'clear-dawn' }, version: 1 }));
    window.__v = { lcp: 0, cls: 0, long: 0 };
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__v.lcp = e.startTime))).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__v.cls += e.value; })).observe({ type: 'layout-shift', buffered: true });
    const seen = () => { if (document.querySelector('#title > .sr')?.textContent) window.__v.answer = performance.now(); else requestAnimationFrame(seen); };
    requestAnimationFrame(seen);
    new MutationObserver(() => { if (!window.__v.world && document.querySelector('[data-tier][data-shown]')) window.__v.world = performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await p.goto('http://localhost:4173/');
  await p.waitForTimeout(16000);
  runs.push(await p.evaluate(() => ({ ...window.__v, kb: Math.round(performance.getEntriesByType('resource').reduce((a, r) => a + r.transferSize, 0) / 1024) })));
  await c.close();
}
const mid = (k) => { const a = runs.map((r) => r[k] ?? NaN).sort((x, y) => x - y); return a[2]; };
console.log('median of 5:', { answerMs: Math.round(mid('answer')), lcpMs: Math.round(mid('lcp')), worldMs: Math.round(mid('world')), cls: Number(mid('cls').toFixed(4)), transferKB: mid('kb') });

// Memory: walk every screen several times and compare the heap after collection.
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.addInitScript(() => localStorage.setItem('aura.settings', JSON.stringify({ state: { welcomed: true, lastDemo: 'clear-dawn', quality: 'low' }, version: 1 })));
await p.goto('http://localhost:4173/');
await p.waitForTimeout(3000);
const heap = async () => { await p.evaluate(() => window.gc()); await p.waitForTimeout(300); return p.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e5) / 10); };
const go = async () => { for (const u of ['/timeline', '/breathe', '/move', '/globe', '/globe/duel', '/alerts', '/my-aura', '/']) { await p.evaluate((x) => { history.pushState({}, '', x); dispatchEvent(new PopStateEvent('popstate')); }, u); await p.waitForTimeout(500); } };
await go(); const a = await heap();
for (let i = 0; i < 5; i++) await go();
console.log('heap MB after 1 lap and after 6 laps:', a, await heap(), 'canvases:', await p.locator('canvas').count());
await b.close();
