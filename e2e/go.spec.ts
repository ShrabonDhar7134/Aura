import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, fakeOpenMeteo, headline, open, test } from './helpers';

const file = (n: string) => readFileSync(new URL(`../tests/fixtures/${n}`, import.meta.url));
/** RECORDED on 30 December 2026: one real map tile of Chennai and one real walking route. Wikipedia is a labelled fixture. */
async function realPlaces(page: Page, o: { route?: boolean; map?: boolean } = {}): Promise<void> {
  if (o.map !== false) {
    await page.route(/tiles\.openfreemap\.org\/planet$/, (r) => r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/t/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }));
    await page.route(/tiles\.openfreemap\.org\/t\//, (r) => (r.request().url().endsWith('/14/11845/7591.pbf') ? r.fulfill({ body: file('chennai-tile.pbf'), contentType: 'application/x-protobuf' }) : r.fulfill({ status: 204 })));
  }
  if (o.route !== false) await page.route(/routing\.openstreetmap\.de/, (r) => r.fulfill({ body: file('chennai-route.json'), contentType: 'application/json' }));
  await page.route(/en\.wikipedia\.org/, (r) => r.fulfill({ json: { query: { pages: [{ title: 'Fixture Fort', extract: 'A labelled test entry.', coordinates: [{ lat: 13.0895, lon: 80.2724 }] }] } } }));
}

test('Go names a real place, the way, the plan, the kit and what is near', async ({ page }) => {
  await realPlaces(page); await open(page, '/go');
  await expect(headline(page)).toHaveText(/^Run at .+\.$/);
  const place = page.getByRole('group', { name: /places/i }).getByRole('button').first();
  await expect(place).toBeVisible();
  for (const h of ['Your plan, start to finish', 'Take with you', 'What you can see there', 'Close by', 'What is real here']) await expect(page.getByRole('heading', { name: h })).toBeAttached();
  await expect(page.getByText('Fixture Fort')).toBeAttached();
  await expect(page.getByText(/Our estimate, not a count/)).toBeAttached();
  expect(await page.getByRole('link', { name: 'Navigate in Google Maps' }).getAttribute('href')).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/);
});

test('every kind of person gets places and a plan', async ({ page }) => {
  test.setTimeout(80_000);
  await realPlaces(page);
  for (const profile of ['runner', 'asthma', 'parent', 'commuter', 'rider', 'worker', 'gardener', 'photographer']) {
    await page.addInitScript((p) => localStorage.setItem('aura.settings', JSON.stringify({ state: { welcomed: true, lastDemo: 'clear-dawn', quality: 'off', profile: p }, version: 1 })), profile);
    await page.goto('/go');
    await expect(page.getByRole('heading', { name: 'Your plan, start to finish' }), profile).toBeAttached();
    expect((await headline(page).textContent())!.split(/[.!?]/).filter((s) => s.trim()).length, profile).toBeLessThanOrEqual(2);
  }
});

test('choosing another place changes the answer', async ({ page }) => {
  await realPlaces(page); await open(page, '/go');
  await expect(headline(page)).toHaveText(/^Run at/);
  const was = await headline(page).textContent();
  await page.getByRole('group', { name: /places/i }).getByRole('button').nth(1).click();
  await expect(headline(page)).not.toHaveText(was!);
});

test('Go still helps when routes fail, and says so', async ({ page }) => {
  await realPlaces(page, { route: false }); await open(page, '/go');
  await expect(page.getByText(/roughly/).first()).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Your plan, start to finish' })).toBeAttached();
});

test('without a map there is an honest message and a retry, never a made-up place', async ({ page }) => {
  await realPlaces(page, { map: false }); await open(page, '/go');
  await expect(page.getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your plan, start to finish' })).toHaveCount(0);
});

test('a full Go screen passes axe by day and in rain', async ({ page }) => {
  await realPlaces(page);
  for (const demo of ['clear-dawn', 'monsoon']) {
    await page.addInitScript((d) => localStorage.setItem('aura.settings', JSON.stringify({ state: { welcomed: true, lastDemo: d, quality: 'off', motion: 'calm' }, version: 1 })), demo);
    await page.goto('/go');
    await expect(page.getByRole('heading', { name: 'Close by' })).toBeAttached();
    await page.waitForTimeout(500);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
  }
});

test('Now suggests real places, Globe shows live weather, Breathe shows the air around', async ({ page }) => {
  await fakeOpenMeteo(page); await realPlaces(page);
  // FIXTURE: invented values in Open-Meteo's multi-place shape.
  await page.route(/api\.open-meteo\.com\/v1\/forecast.*current=/, (r) => r.fulfill({ json: Array.from({ length: 40 }, (_, i) => ({ current: { temperature_2m: i, wind_speed_10m: 40 - i, precipitation: 0 } })) }));
  await page.route(/air-quality-api.*current=pm2_5/, (r) => r.fulfill({ json: [30, 10, 40, 40, 40, 40, 40, 40, 40].map((v) => ({ current: { pm2_5: v } })) }));
  await open(page, '/', { lastDemo: undefined, lastCity: null });
  const where = page.getByRole('region', { name: 'Where to run' });
  await where.scrollIntoViewIfNeeded();
  await expect(where.getByRole('listitem')).toHaveCount(3);
  await page.goto('/globe');
  await expect(page.getByText('Hottest')).toBeAttached();
  await page.goto('/breathe');
  await expect(page.getByText(/Cleanest nearby: 60 km north, at 10/)).toBeAttached();
});
