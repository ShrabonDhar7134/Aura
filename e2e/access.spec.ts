import AxeBuilder from '@axe-core/playwright';
import { expect, open, SCREENS, test } from './helpers';

for (const path of SCREENS) {
  test(`axe finds nothing on ${path}`, async ({ page }) => {
    for (const demo of ['clear-dawn', 'monsoon']) {
      await page.addInitScript((d) => localStorage.setItem('aura.settings', JSON.stringify({ state: { welcomed: true, lastDemo: d, quality: 'off', motion: 'calm' }, version: 1 })), demo);
      await page.goto(path);
      await expect(page.locator('#title')).toBeVisible();
      await page.waitForTimeout(400);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
    }
  });

  test(`nothing spills sideways at 320 px on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, path);
    await page.waitForTimeout(300);
    const wide = await page.evaluate(() => {
      const scroller = (e: Element | null): boolean => !!e && e !== document.body && (/(auto|scroll)/.test(getComputedStyle(e).overflowX) || scroller(e.parentElement));
      return [...document.querySelectorAll('main :is(p, button, h1, h2, h3, a, input, select, table), nav *, header *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1) && !scroller(e) && !e.closest('[aria-hidden=true], [inert]'); }).map((e) => `${e.tagName} ${e.textContent?.slice(0, 30)}`);
    });
    expect(wide).toEqual([]);
  });

  test(`targets are at least 44 px or well spaced on ${path}`, async ({ page }) => {
    await open(page, path);
    const small = await page.evaluate(() => [...document.querySelectorAll('button, a[href], [role=slider], select, input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest('[inert]') && !(e.tagName === 'A' && getComputedStyle(e).display === 'inline') && (r.width < 40 || r.height < 43.5); }).map((e) => `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    expect(small).toEqual([]);
  });
}

test('dialogs pass axe too', async ({ page }) => {
  await open(page, '/', { motion: 'calm' });
  const check = async () => { await page.waitForTimeout(300); expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]); };
  await page.getByRole('button', { name: 'Search everything' }).click(); await check(); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'More' }).click(); await check(); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Profile:/ }).click(); await check();
});

test('calm mode moves nothing by itself and removes the pause button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('data-calm', '');
  await expect(page.getByRole('button', { name: /sky still/ })).toHaveCount(0);
  await page.waitForTimeout(500);
  const a = await page.screenshot(); await page.waitForTimeout(900);
  expect((await page.screenshot()).equals(a)).toBe(true);
});

test('coloured layers stay readable day and night, for every kind of person', async ({ page }) => {
  test.setTimeout(80_000);
  for (const profile of ['runner', 'parent', 'gardener', 'photographer']) {
    await page.addInitScript((p) => localStorage.setItem('aura.settings', JSON.stringify({ state: { welcomed: true, lastDemo: 'clear-dawn', quality: 'off', motion: 'calm', profile: p }, version: 1 })), profile);
    await page.goto('/');
    const sun = page.getByRole('slider', { name: /Time of day/ }).first();
    for (const h of [13, 22]) {
      await sun.focus(); await sun.press('Home'); for (let i = 0; i < h; i++) await sun.press('ArrowRight');
      await page.waitForTimeout(350);
      const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      expect(violations.flatMap((v) => v.nodes.map((n) => `${profile} ${h}: ${n.target.join(' ')} ${n.any[0]?.message}`))).toEqual([]);
    }
  }
});
