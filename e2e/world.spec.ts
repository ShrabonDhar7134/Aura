import { expect, open, test } from './helpers';

test('the 3D world loads after the answer and draws the city', async ({ page }) => {
  await open(page, '/', { quality: 'low' });
  await expect(page.locator('html')).toHaveAttribute('data-world', '', { timeout: 15_000 });
  await expect(page.locator('[data-tier][data-shown]')).toBeVisible();
});

test('losing WebGL falls back to the flat sky and the answer stays', async ({ page }) => {
  await open(page, '/', { quality: 'low' });
  await page.locator('[data-tier][data-shown] canvas').waitFor();
  await page.evaluate(() => (document.querySelector('canvas')!.getContext('webgl2') as WebGL2RenderingContext).getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.locator('html')).not.toHaveAttribute('data-world', '');
  await expect(page.locator('#title')).toBeVisible();
});

/** Reads real pixels under the headline: darkest and lightest five percent against the text colour. */
for (const demo of ['clear-dawn', 'heatwave', 'monsoon', 'heavy-haze']) {
  test(`headline contrast on rendered pixels, every third hour: ${demo}`, async ({ page }) => {
    test.setTimeout(150_000); // Two software-drawn 3D scenes on a small CI machine.
    const worst: string[] = [];
    await page.addInitScript((d) => localStorage.setItem('aura.settings', JSON.stringify({ state: { welcomed: true, lastDemo: d, quality: 'low', motion: 'calm' }, version: 1 })), demo);
    await page.goto('/');
    await page.locator('[data-tier][data-shown]').waitFor();
    await page.waitForTimeout(1300);
    const sun = page.getByRole('slider', { name: /Time of day/ }).first();
    await sun.focus(); await sun.press('Home');
    for (let h = 0; h < 24; h += 3) {
      await page.waitForTimeout(450);
      const box = (await page.locator('#title').boundingBox())!;
      const ink = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim());
      await page.addStyleTag({ content: '#title, #title ~ * { opacity: 0 !important }' });
      const png = (await page.screenshot({ clip: box })).toString('base64');
      await page.evaluate(() => document.head.lastElementChild!.remove());
      const ratio = await page.evaluate(async ([src, hex]) => {
        const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data, lum = (r: number, gg: number, b: number) => [r, gg, b].map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
        const all: number[] = []; for (let i = 0; i < d.length; i += 28) all.push(lum(d[i]!, d[i + 1]!, d[i + 2]!));
        all.sort((a, b) => a - b);
        const t = lum(...([1, 3, 5].map((i) => parseInt(hex!.slice(i, i + 2), 16)) as [number, number, number]));
        return Math.min(...[0.05, 0.95].map((q) => { const b = all[Math.floor(all.length * q)]!; return (Math.max(b, t) + 0.05) / (Math.min(b, t) + 0.05); }));
      }, [png, ink] as const);
      if (ratio < 4.5) worst.push(`${demo} ${h}:00 ${ratio.toFixed(2)}`);
      await sun.press('PageUp');
    }
    expect(worst).toEqual([]);
  });
}

test('the 3D set plays when you reach it', async ({ page }) => {
  await open(page, '/', { quality: 'low' });
  const set = page.getByRole('region', { name: /live picture/ });
  await set.scrollIntoViewIfNeeded();
  await expect(set.locator('canvas[data-film][data-shown]')).toBeAttached({ timeout: 25_000 });
});
