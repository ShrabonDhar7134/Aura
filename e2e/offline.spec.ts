import { expect, fakeOpenMeteo, headline, open, test } from './helpers';

test.use({ serviceWorkers: 'allow' });

test('after one visit the app opens offline and says how old its copy is', async ({ page, context }) => {
  await fakeOpenMeteo(page);
  await open(page, '/', { lastDemo: null });
  await expect(page.getByText(/^Live forecast/)).toBeVisible();
  const said = await headline(page).textContent();
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Age the saved copy so the app has to ask the network again.
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (!k.includes('settings')) { const v = localStorage.getItem(k)!; localStorage.setItem(k, v.replace(/"fetchedAt":(\d+)/g, (_, n) => `"fetchedAt":${Number(n) - 7_200_000}`)); } });
  await page.waitForTimeout(1500);
  await page.unrouteAll();
  await context.setOffline(true);
  await page.goto('/timeline');
  await page.goto('/');
  await expect(page.getByText(/^Offline copy, updated 2 h ago/)).toBeVisible();
  expect(await headline(page).textContent()).toBe(said);
});
