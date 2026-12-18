import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://127.0.0.1:4173';
const output = await mkdtemp(path.join(tmpdir(), 'mht-mg-'));
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ['--disable-gpu'],
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, timezoneId: 'Europe/Lisbon' });
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('request', (req) => { if (new URL(req.url()).origin !== origin) errors.push(req.url()); });
page.setDefaultTimeout(5000);
const dialog = page.locator('dialog[open]');
const open = () => page.locator('[data-act="magnesium"]').first().click();
const close = () => dialog.locator('[data-act="close"]').first().click();
const shortcut = () => page.getByRole('button', { name: 'Магній за тиждень', exact: true }).click();
const checkToday = async () => {
  await page.locator('.modebar').waitFor();
  assert.equal(await page.locator('#app [data-act="mg-week"], #app [data-act="add-product"], #app .mg-card').count(), 0);
  assert.equal(await page.getByText('Магній за день', { exact: true }).count(), 0);
};
const draft = '#week=2025-06-16.0101000.0000022';
const clickTab = (name) => page.locator('#nav a[href="#' + name + '"]').click();
const checkFit = () => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth);
try {
  await page.clock.setFixedTime(new Date('2025-06-22T09:10:00Z'));
  await page.goto(origin);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await checkToday();
  await clickTab('settings');
  await shortcut();
  await dialog.getByText('Вставити записи за тиждень').waitFor();
  await close();
  await page.goto(origin + '/' + draft);
  await dialog.getByText(/Тут порожній щоденник/).waitFor();
  await dialog.locator('.primary').click();
  assert.ok(await dialog.isVisible());
  await close();
  await page.evaluate(async () => {
    const { transact } = await import('/js/storage.js');
    const { editConfig, writeRecord } = await import('/js/model.js');
    await transact((s) => {
      const item = { id: 'my-mg', category: 'breakfast', name: 'Магній цитрат', type: 'check',
        dose: '300', group: 'supplement', courseId: 'course', protocolId: 'p1' };
      editConfig(s, '2025-06-22', (c) => {
        c.courses.push({ id: 'course', name: item.name, protocolId: 'p1', confirmed: true, months: 0,
          start: '2025-06-21', doseChanges: [] });
        c.items.push(item);
      });
      writeRecord(s, '2025-06-22', item, true);
    });
  });
  await page.context().setOffline(true);
  await page.reload();
  await checkToday();
  await page.locator('.modebar + .day-links + .focus-card').waitFor();
  await page.screenshot({ path: path.join(output, 'home.png') });
  await page.locator('#search').click();
  await dialog.locator('input[type="search"]').fill('магній');
  await dialog.getByRole('checkbox', { name: 'Магній цитрат', checked: true }).waitFor();
  await dialog.locator('[data-act="mg-week"]').click();
  await dialog.locator('[name="threonate"][value="2025-06-17"]').check();
  assert.match(await dialog.locator('output').innerText(), /48,3 мг/);
  await close();
  await clickTab('calendar');
  await page.locator('[data-act="add-product"]').waitFor();
  await shortcut();
  await close();
  await clickTab('settings');
  await page.screenshot({ path: path.join(output, 'settings.png') });
  await open();
  await dialog.locator('[data-act="mg-week-paste"]').click();
  const lines = ['2025-06-17 L-Threonate 1', '2025-06-19 L-Threonate 1', '2025-06-21 Citrate 2', '2025-06-22 Citrate 2'];
  await dialog.locator('textarea').fill(lines.join('\n'));
  await dialog.locator('[data-act="week-fill"]').click();
  assert.equal(await dialog.locator('[name="threonate-n"]').inputValue(), '1');
  assert.equal(await dialog.locator('[name="citrate-n"]').inputValue(), '2');
  assert.equal(await dialog.locator('.mg-days :checked').count(), 4);
  await close();
  await page.goto(origin + '/' + draft);
  await dialog.locator('output').waitFor();
  assert.ok(!page.url().includes('week='));
  assert.match(await dialog.locator('output').innerText(), /696,7 мг/);
  assert.equal(await dialog.locator('.mg-days :checked').count(), 4);
  assert.equal(await page.evaluate(async () => {
    const { transact } = await import('/js/storage.js');
    return Object.keys((await transact()).records).length;
  }), 1);
  await page.screenshot({ path: path.join(output, 'preview.png') });
  assert.equal(await checkFit(), true);
  await page.setViewportSize({ width: 320, height: 700 });
  assert.equal(await checkFit(), true);
  await dialog.locator('.primary').click();
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForURL(/#stats$/);
  assert.equal(await page.locator('select[name="metric"]').inputValue(), 'magnesium');
  const panel = page.locator('.stats-layout > section').first();
  assert.match(await panel.innerText(), /696,7 мг/);
  await panel.locator('summary').click();
  assert.equal(await panel.locator('.fact').count(), 4);
  await page.screenshot({ path: path.join(output, 'stats.png') });
  await page.reload();
  await clickTab('today');
  await checkToday();
  await page.locator('[data-act="mode"][data-value="all"]').click();
  await checkToday();
  await page.locator('[data-act="filter"][data-value="supplement"]').click();
  const untimed = page.locator('[data-fold="cat-day"]');
  assert.ok(await untimed.evaluate((el) => el.open));
  assert.match(await untimed.innerText(), /3 капсули · 145 мг/);
  const intake = (checked) => untimed.getByRole('checkbox', { name: 'Magnesium L-Threonate', checked });
  await intake(false).click();
  await intake(true).waitFor();
  await clickTab('stats');
  await page.locator('select[name="metric"]').selectOption('magnesium');
  assert.match(await panel.innerText(), /841,7 мг/);
  await panel.locator('summary').click();
  assert.match(await panel.locator('.fact').last().innerText(), /445 мг/);
  await clickTab('today');
  await intake(true).click();
  await intake(false).waitFor();
  await clickTab('settings');
  await open();
  assert.equal(await dialog.locator('.mg-add').count(), 0);
  await dialog.locator('[data-act="mg-week-paste"]').click();
  await dialog.locator('textarea').waitFor();
  await close();
  await page.locator('[data-act="add-product"]').click();
  assert.equal(await dialog.locator('[name="group"]').inputValue(), 'supplement');
  await dialog.locator('input[name="name"]').fill('Example Supplement');
  await dialog.locator('[name="start"]').fill('2025-06-17');
  await dialog.locator('[name="taken"]').check();
  await dialog.locator('.primary').click();
  await page.getByRole('checkbox', { name: 'Example Supplement', checked: true }).waitFor();
  const stored = await page.evaluate(async () => {
    const { transact, readBackup, readSnapshot, snapshots } = await import('/js/storage.js');
    const { magnesiumSummary } = await import('/js/magnesium.js');
    const s = readBackup(JSON.parse(JSON.stringify(await transact())));
    const prev = await readSnapshot((await snapshots()).filter((v) => v.kind === 'protocol').at(-1).id);
    return { previous: Object.keys(prev.records).length, annotated: s.records['2025-06-22']['my-mg'].magnesiumMg,
      total: magnesiumSummary(s, Object.keys(s.records)).mg.toFixed(1), count: Object.keys(s.records).length };
  });
  assert.deepEqual(stored, { previous: 1, annotated: 300, total: '696.7', count: 4 });
  assert.deepEqual(errors, []);
  console.log('PASS · local magnesium draft, snapshots, mobile layout, offline stats · ' + output);
} catch (err) {
  console.error(output, errors, await dialog.locator('.error').allTextContents());
  throw err;
} finally {
  await browser.close();
}
