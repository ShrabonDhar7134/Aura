import { expect, test as base, type Page } from '@playwright/test';

/** Any console error fails the test, on every screen. */
export const test = base.extend<{ quiet: void }>({
  quiet: [async ({ page }, use) => {
    const bad: string[] = [];
    page.on('pageerror', (e) => bad.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) bad.push(m.text()); });
    // Nothing leaves the test machine. A test that needs an answer registers its own, which wins.
    await page.route((u) => u.hostname !== 'localhost', (r) => r.abort());
    await use();
    expect(bad).toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function open(page: Page, path = '/', state: Record<string, unknown> = {}): Promise<void> {
  await page.addInitScript((s) => { if (!localStorage.getItem('aura.settings')) localStorage.setItem('aura.settings', JSON.stringify({ state: s, version: 1 })); }, { welcomed: true, lastDemo: 'clear-dawn', quality: 'off', ...state });
  await page.goto(path);
  await expect(page.locator('#title')).toBeVisible();
}
export const headline = (page: Page) => page.locator('#title > .sr');
export const SCREENS = ['/', '/go', '/timeline', '/breathe', '/move', '/globe', '/globe/duel', '/alerts', '/my-aura', '/explore'];

/** Labelled fixture in Open-Meteo's response shape. Values are invented; only the format is real. */
export async function fakeOpenMeteo(page: Page, opts: { air?: boolean; fail?: boolean } = {}): Promise<void> {
  const d0 = new Date(); d0.setUTCHours(0, 0, 0, 0);
  const time = Array.from({ length: 72 }, (_, i) => new Date(+d0 + i * 3_600_000).toISOString().slice(0, 16));
  const col = (f: (h: number) => number) => time.map((_, i) => f(i % 24));
  const wave = (h: number) => Math.sin(((h - 8) / 24) * 2 * Math.PI);
  await page.route(/api\.open-meteo\.com\/v1\/forecast/, (r) => (opts.fail ? r.abort() : r.fulfill({ json: { utc_offset_seconds: 19800, timezone: 'Asia/Kolkata', hourly: { time, temperature_2m: col((h) => 28 + 4 * wave(h)), apparent_temperature: col((h) => 30 + 6 * wave(h)), relative_humidity_2m: col(() => 70), precipitation: col(() => 0), precipitation_probability: col(() => 5), weather_code: col(() => 1), cloud_cover: col(() => 20), visibility: col(() => 12000), wind_speed_10m: col(() => 12), wind_direction_10m: col(() => 90), wind_gusts_10m: col(() => 20), uv_index: col((h) => Math.max(0, 8 * wave(h + 2))) } } })));
  await page.route(/air-quality-api\.open-meteo\.com/, (r) => (opts.fail || opts.air === false ? r.abort() : r.fulfill({ json: { utc_offset_seconds: 19800, timezone: 'Asia/Kolkata', hourly: { time, us_aqi: col(() => 70), pm2_5: col((h) => 20 + 5 * wave(h)), pm10: col(() => 40), ozone: col(() => 50), nitrogen_dioxide: col(() => 15) } } })));
  await page.route(/api\.met\.no/, (r) => r.abort());
  await page.route(/geocoding-api\.open-meteo\.com/, (r) => (opts.fail ? r.abort() : r.fulfill({ json: { results: [{ id: 1, name: 'Tiruvallur', latitude: 13.14, longitude: 79.91, admin1: 'Tamil Nadu', country: 'India' }] } })));
}
