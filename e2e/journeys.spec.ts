import { expect, fakeOpenMeteo, headline, open, SCREENS, test } from './helpers';

test('one answer, with reasons that explain themselves', async ({ page }) => {
  await open(page);
  await expect(headline(page)).toHaveText(/^Run before 9\. The heat wins after that\.$/);
  await page.getByRole('button', { name: /Feels like/ }).click();
  await expect(page.locator('#why p')).toContainText(/feel/i);
});

test('runner and asthma get different pages from identical data', async ({ page }) => {
  await open(page);
  const first = page.locator('ol > li').first();
  await expect(first).toHaveAttribute('id', 'm-heat');
  const before = await headline(page).textContent();
  await page.getByRole('button', { name: /^Profile: Runner/ }).click();
  await page.getByRole('menuitemradio', { name: 'Asthma' }).click();
  await expect(first).toHaveAttribute('id', 'm-air');
  expect(await headline(page).textContent()).not.toBe(before);
});

test('dragging the sun changes the hour, the number and the advice', async ({ page }) => {
  await open(page);
  const sun = page.getByRole('slider', { name: /Time of day/ }).first();
  const box = (await sun.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(200, 380, { steps: 8 });
  await page.mouse.up();
  await expect(headline(page)).toHaveText(/Too hot|take it easy/);
  await page.getByRole('button', { name: 'Now', exact: true }).click();
  await expect(headline(page)).toHaveText(/^Run before 9/);
});

test('Play My Day runs, changes the headline and pauses', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Play my day' }).click();
  await expect(headline(page)).not.toHaveText(/^Run before 9/);
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) { seen.add((await headline(page).textContent())!); await page.waitForTimeout(700); }
  expect(seen.size).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const held = await headline(page).textContent();
  await page.waitForTimeout(1500);
  expect(await headline(page).textContent()).toBe(held);
});

test('keyboard only: dial, sun and command menu', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: /^Search/ }).fill('what if');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/move#lab$/);
  await expect(page.locator('#lab')).toBeFocused();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: /^Search/ }).fill('photog');
  await page.keyboard.press('Enter');
  const orb = page.getByRole('button', { name: /^Profile: Photographer/ });
  await orb.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'Photographer' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Profile: Runner/ })).toBeFocused();
});

test('a slow screen never steals focus from someone already acting', async ({ page }) => {
  await open(page);
  await page.route(/assets\/Timeline-.*\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, 900)); await r.continue(); });
  await page.getByRole('link', { name: 'Timeline' }).click();
  await page.getByRole('button', { name: /^Profile: Runner/ }).press('Enter');
  await expect(page.locator('#title')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.getByRole('menuitemradio', { name: 'Runner' })).toBeFocused();
});

test('every feature is one search away', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+k');
  for (const [q, name] of [['play', 'Play my day'], ['simulation', 'What If Lab'], ['duel', 'City Duel'], ['postcard', 'Sky Postcard'], ['journal', 'Sky Journal'], ['umbrella', 'Pack for it'], ['calendar', 'Plan it'], ['golden', 'Light Chaser'], ['ambience', 'Turn sound on'], ['tour', 'Start the guided tour'], ['video', 'Film my day'], ['secrets', 'Field guide'], ['jacket', 'Can I'], ['heatwave', 'Heatwave']] as const) {
    await page.getByRole('combobox', { name: /^Search/ }).fill(q);
    await expect(page.getByRole('option', { name: new RegExp(name) }).first()).toBeVisible();
  }
});

test('deep links, Back and focus on the new heading', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Timeline' }).click();
  await expect(page).toHaveURL(/\/timeline$/);
  await expect(page.locator('#title')).toBeFocused();
  await expect(page).toHaveTitle('Timeline, AURA');
  await page.goBack();
  await expect(headline(page)).toHaveText(/^Run before 9/);
  for (const s of SCREENS) { await page.goto(s); await expect(page.locator('#title')).toBeVisible(); }
  await page.goto('/nowhere');
  await expect(headline(page)).toHaveText('Nothing but sky here.');
});

test('Move answers a sentence and exports a calendar file', async ({ page }) => {
  await open(page, '/move');
  await page.getByLabel('Activity').selectOption('ride');
  await page.getByLabel('Duration').selectOption('90');
  await expect(headline(page)).toHaveText(/^Ride at/);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Plan it at/ }).first().click()]);
  expect(file.suggestedFilename()).toBe('aura-ride-90-min.ics');
  const text = (await (await file.createReadStream()).toArray()).join('');
  expect(text).toContain('BEGIN:VEVENT');
  expect(text).toContain('demo data');
});

test('What If Lab is labelled, changes advice and undoes itself', async ({ page }) => {
  await open(page, '/move');
  await page.getByRole('button', { name: 'Cloudburst' }).click();
  await expect(page.getByText('Simulation, not the forecast')).toBeVisible();
  await expect(page.locator('#lab h2 > .sr')).toHaveText(/rain/i);
  await expect(page.locator('header').getByText('Simulation')).toBeVisible();
  await page.getByRole('link', { name: 'Now' }).click();
  await expect(headline(page)).toHaveText(/^Run before 9/);
});

test('City Duel gives a verdict and moves its divider by keyboard', async ({ page }) => {
  await open(page, '/globe/duel');
  await expect(headline(page)).toHaveText('Chennai wins for running.');
  const bar = page.getByRole('slider', { name: 'Sky divider' });
  await page.waitForTimeout(1300);
  await bar.press('ArrowRight');
  await expect(bar).toHaveAttribute('aria-valuenow', '55');
  await expect(page.getByText(/both skies are invented/)).toBeVisible();
});

test('homepage layers move by button and by drag, and are remembered', async ({ page }) => {
  await open(page, '/my-aura');
  await page.getByRole('button', { name: 'Move Air up' }).click();
  const names = () => page.locator('ol[aria-label^="Homepage"] > li button:first-of-type').allTextContents();
  expect((await names())[0]).toBe('Air');
  const grip = page.locator('ol[aria-label^="Homepage"] > li').nth(4).locator('span').first();
  await grip.scrollIntoViewIfNeeded();
  const b = (await grip.boundingBox())!;
  const was = await names();
  await page.mouse.move(b.x + 20, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y - 60, { steps: 12 });
  await page.mouse.up();
  expect(await names()).not.toEqual(was);
  await page.reload();
  await page.getByRole('link', { name: 'Now' }).click();
  await expect(page.locator('ol > li').first()).toHaveAttribute('id', 'm-air');
});

test('postcard downloads and the journal keeps a labelled day', async ({ page }) => {
  await open(page, '/my-aura');
  const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  expect(png.suggestedFilename()).toBe('aura-chennai.png');
  await page.getByRole('button', { name: 'Lovely' }).click();
  await page.reload();
  await page.getByRole('button', { name: /Lovely, demo/ }).click();
  await expect(page.getByText(/\(demo data\)/)).toBeVisible();
});

test('the tour moves through screens and gives settings back', async ({ page }) => {
  await open(page, '/my-aura', { profile: 'commuter', lastDemo: 'monsoon' });
  await page.getByRole('button', { name: 'Start the tour' }).click();
  await expect(page.getByText('One question, one answer')).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Profile: Commuter/ })).toBeVisible();
  await expect(page.getByText('Demo scenario: Monsoon')).toBeVisible();
});

test('first visit answers at once, then asks two questions only if invited', async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto('/');
  await expect(page.getByText(/Answering for a runner in Chennai/)).toBeVisible();
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await page.getByRole('button', { name: /How is the air today/ }).click();
  await page.getByRole('button', { name: 'Stay in Chennai' }).click();
  await expect(page.getByRole('button', { name: /^Profile: Asthma/ })).toBeVisible();
  await expect(page.getByText(/^Live forecast/)).toBeVisible();
});

test('fixture forecast: search finds a town, air can fail alone', async ({ page }) => {
  await fakeOpenMeteo(page, { air: false });
  await open(page, '/globe', { lastDemo: null });
  await page.getByLabel('Go to a city').fill('Tiruv');
  await page.getByRole('button', { name: /^Tiruvallur/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/breathe');
  await expect(headline(page)).toHaveText('No air data for this place yet.');
});

test('no network and no saved copy: honest, with a way on', async ({ page }) => {
  await fakeOpenMeteo(page, { fail: true });
  await open(page, '/', { lastDemo: null });
  await expect(headline(page)).toHaveText(/still real/);
  await page.getByRole('button', { name: 'Explore a demo day' }).click();
  await expect(headline(page)).toHaveText(/^Run before 9/);
});

test('location is asked for only after a tap, and refusal is handled', async ({ page, context }) => {
  await context.clearPermissions();
  await open(page, '/globe');
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText(/Location is off for this site/)).toBeVisible();
});
