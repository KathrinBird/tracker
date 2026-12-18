import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://127.0.0.1:4173';
const output = await mkdtemp(path.join(tmpdir(), 'mht-protein-'));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true });
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, timezoneId: 'Europe/Lisbon' });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('request', (req) => { if (new URL(req.url()).origin !== origin) errors.push(req.url()); });
const tab = (name) => page.locator('#nav a[href="#' + name + '"]').click();
const dialog = page.locator('dialog[open]');
const field = (name) => dialog.locator('[name="' + name + '"]');
const result = dialog.locator('.food-result');
const save = async () => {
  await dialog.locator('.save-value').click();
  await dialog.waitFor({ state: 'hidden' });
};
const row = page.locator('.focus-list [data-row="breakfast-protein"]');
const previous = () => page.evaluate(async () => {
  const { transact, readBackup } = await import('/js/storage.js');
  const s = readBackup(JSON.parse(JSON.stringify(await transact())));
  return s.records['2025-03-05']['lunch-protein'];
});
try {
  await page.clock.setFixedTime(new Date('2025-03-06T09:10:00Z'));
  await page.goto(origin);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(async () => {
    const { transact } = await import('/js/storage.js');
    const { writeRecord, plan } = await import('/js/model.js');
    await transact((s) => {
      const day = '2025-03-05';
      writeRecord(s, day, plan(s, day).items.find((i) => i.id === 'lunch-protein'), 105);
    });
  });
  await page.context().setOffline(true);
  await page.reload();
  await row.locator('input').fill('120');
  await row.locator('.protein-caption').click();
  assert.equal(await field('grams').inputValue(), '120');
  assert.doesNotMatch(await dialog.innerText(), /сире|сирого/i);
  await field('meatName').fill('Невідомий продукт');
  assert.ok(await dialog.locator('.save-value').isDisabled());
  await field('per100').fill('22');
  assert.match(await result.innerText(), /26,4 г білка/);
  await dialog.locator('.food-reference summary').click();
  await dialog.locator('.food-reference').getByText('Куряче стегно', { exact: false }).click();
  assert.match(await result.innerText(), /29,7 г білка/);
  await save();
  assert.match(await row.innerText(), /Куряче стегно · ≈ 29,7 г білка/);
  await row.locator('input').fill('100');
  assert.match(await row.innerText(), /24,8 г білка/);
  await row.locator('.save-value').click();
  await row.locator('input[value="100"]').waitFor();
  await page.screenshot({ path: path.join(output, 'meal.png') });

  const openPrevious = async () => {
    await row.locator('.iconbtn[data-act="entry-menu"]').click();
    await dialog.getByText('Минулі дні').click();
    await dialog.locator('[data-act="protein-prior"][data-id="lunch-protein"]').click();
  };
  await openPrevious();
  assert.equal(await field('grams').inputValue(), '105');
  await dialog.getByRole('button', { name: 'Куряче філе', exact: true }).click();
  assert.match(await result.innerText(), /32,6 г білка/);
  assert.equal((await previous()).value, 105);
  await page.screenshot({ path: path.join(output, 'recalculate.png') });
  await save();
  assert.equal((await previous()).value, 32.6);
  await page.locator('[data-act="undo"]').click();
  await page.locator('#toast').filter({ hasText: 'скасовано' }).waitFor();
  assert.equal((await previous()).value, 105);
  await page.setViewportSize({ width: 320, height: 715 });
  await page.locator('#search').click();
  await dialog.getByRole('searchbox').fill('білок');
  await dialog.getByText('Білок за минулі дні').click();
  await dialog.locator('[data-act="protein-prior"][data-id="lunch-protein"]').click();
  await field('meatName').fill('грудка куряча');
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await save();
  await page.reload();
  assert.equal((await previous()).meat.grams, 105);
  assert.equal(await row.locator('input').inputValue(), '100');
  await tab('stats');
  await page.locator('select[name="metric"]').selectOption('mealProtein');
  assert.match(await page.locator('.stat-number').innerText(), /28,7/);
  await tab('calendar');
  await page.locator('[data-act="cal-day"][data-value="2025-03-05"]').click();
  await page.getByText('≈ 32,6 г білка', { exact: true }).waitFor();
  await page.locator('[data-act="open-day"]').click();
  const lunch = page.locator('[data-row="lunch-protein"]');
  await lunch.locator('.protein-caption').click();
  assert.equal(await field('grams').inputValue(), '105');
  await dialog.getByLabel('Грами білка').check();
  await field('directProtein').fill('29');
  await save();
  const edited = await previous();
  assert.equal(edited.value, 29);
  assert.equal(edited.meat, undefined);
  assert.deepEqual(errors, []);
  console.log('PASS · cooked meat, history, undo, daily totals, offline reload · ' + output);
} catch (error) {
  console.error(output, errors, await dialog.locator('.error').allTextContents());
  await page.screenshot({ path: path.join(output, 'failed.png') });
  throw error;
} finally {
  await browser.close();
}
