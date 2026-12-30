import { expect, open, test } from './helpers';

const FIELDS = { runner: ['On the shore path', 'Sprint'], asthma: ['Under the big tree', 'Clear some room'], parent: ['At the swings', 'Push higher'], commuter: ['Window seat', 'Next stop'], rider: ['Out on the road', 'Wheelie'], worker: ['On site', 'Drop a block'], gardener: ['In the garden', 'Water them'], photographer: ['Waiting for light', 'Take the shot'] } as const;

test('field guide: show me explains the find and remembers it', async ({ page }) => {
  await open(page, '/explore', { motion: 'calm' });
  await page.getByRole('button', { name: /^Field guide/ }).click();
  await page.getByRole('button', { name: 'Show me: The lighthouse' }).click();
  await expect(page.getByText('First find. 1 of 24 in your field guide.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Field guide 1/24' })).toBeVisible();
});

test('play weather is labelled, leaves the advice alone and ends when you leave', async ({ page }) => {
  await open(page);
  const before = await page.locator('#title > .sr').textContent();
  await page.getByRole('link', { name: 'Explore', exact: true }).first().click();
  await page.getByRole('button', { name: 'Rain', exact: true }).click();
  await expect(page.getByText('Play weather, not the forecast')).toBeVisible();
  await page.getByRole('link', { name: 'Now', exact: true }).click();
  await expect(page.locator('#title > .sr')).toHaveText(before!);
  await page.goto('/explore');
  await expect(page.getByText('Play weather, not the forecast')).toHaveCount(0);
});

test('questions open to a reason, and all twelve can be asked', async ({ page }) => {
  await open(page);
  const ask = page.getByRole('region', { name: 'Everyday questions' });
  await expect(ask.getByRole('listitem')).toHaveCount(6);
  await ask.getByRole('button', { name: 'Ask all twelve' }).click();
  await expect(ask.getByRole('listitem')).toHaveCount(12);
  await ask.getByRole('button', { name: /Do I need a jacket/ }).click();
  await expect(ask.getByText(/The coolest it feels is/)).toBeVisible();
});

test('every field has its own live picture that answers its button', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  for (const [id, [title, act]] of Object.entries(FIELDS)) {
    await page.evaluate((p) => { const s = JSON.parse(localStorage.getItem('aura.settings')!); s.state.profile = p; localStorage.setItem('aura.settings', JSON.stringify(s)); }, id);
    await page.reload();
    const field = page.getByRole('region', { name: `${title}, a live picture` });
    await field.getByRole('button', { name: act }).click();
    expect(await field.locator('canvas').evaluate((c: HTMLCanvasElement) => new Set(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data).size)).toBeGreaterThan(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), id).toBeLessThanOrEqual(0);
  }
});

test('without 3D, photo and film say why they cannot run', async ({ page }) => {
  await open(page, '/explore');
  await page.getByRole('button', { name: 'Photo' }).click();
  await expect(page.getByText(/Photos need the 3D city/)).toBeVisible();
  await page.getByRole('button', { name: 'Film my day' }).click();
  await expect(page.getByText(/cannot record the city/)).toBeVisible();
});

test('with 3D: tapping the city answers, and photo and film save files', async ({ page }) => {
  test.setTimeout(100_000);
  await open(page, '/explore', { quality: 'low' });
  await page.locator('[data-tier][data-shown]').waitFor();
  await page.waitForTimeout(2500);
  const note = page.getByText(/in your field guide/);
  for (const [x, y] of [[0.5, 0.45], [0.62, 0.5], [0.4, 0.5], [0.5, 0.55]] as const) { if (await note.count()) break; const v = page.viewportSize()!; await page.mouse.click(v.width * x, v.height * y); await page.waitForTimeout(500); }
  await expect(note).toBeVisible();
  const [photo] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Photo' }).click()]);
  expect(photo.suggestedFilename()).toBe('aura-photo.png');
  const [clip] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Film my day' }).click()]);
  expect(clip.suggestedFilename()).toMatch(/^aura-my-day\.(mp4|webm)$/);
  await clip.saveAs('.shots/film.' + clip.suggestedFilename().split('.').pop());
});
