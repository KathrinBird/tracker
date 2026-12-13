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
const clickTab = (name) => page.locator('#nav a[href="#' + name + '"]').click();
const checkFit = () => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth);
try {
  await page.clock.setFixedTime(new Date('2025-06-22T09:10:00Z'));
  await page.goto(origin);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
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
  await clickTab('settings');
  await open();
  await dialog.locator('details summary').click();
  const lines = ['2025-06-17 L-Threonate 1', '2025-06-19 L-Threonate 1', '2025-06-21 Citrate 2', '2025-06-22 Citrate 2'];
  await dialog.locator('textarea').fill(lines.join('\n'));
  await dialog.locator('[data-act="mg-fill"]').click();
  assert.equal(await dialog.locator('[name="past"]').inputValue(), '1');
  assert.equal(await dialog.locator('[name="mg-my-mg"]').inputValue(), '300');
  assert.equal(await dialog.locator('[name="start"]').inputValue(), '2025-06-17');
  assert.equal(await dialog.locator('.mg-days :checked').count(), 4);
  await page.screenshot({ path: path.join(output, 'preview.png') });
  assert.equal(await checkFit(), true);
  await page.setViewportSize({ width: 320, height: 700 });
  assert.equal(await checkFit(), true);
  await dialog.locator('.form-actions .primary').click();
  await dialog.waitFor({ state: 'hidden' });
  await clickTab('stats');
  await page.selectOption('select[name="metric"]', 'magnesium');
  const panel = page.locator('.stats-layout > section').first();
  assert.match(await panel.innerText(), /696,7 мг/);
  await panel.locator('summary').click();
  assert.equal(await panel.locator('.fact').count(), 4);
  await page.screenshot({ path: path.join(output, 'stats.png') });
  await page.reload();
  await clickTab('today');
  await page.locator('.mg-card').waitFor();
  assert.match(await page.locator('.mg-card').innerText(), /300 мг/);
  assert.match(await page.locator('.mg-card').innerText(), /3 капсули · 145 мг/);
  await open();
  assert.equal(await dialog.locator('.mg-add').count(), 0);
  await dialog.locator('[data-act="close"]').first().click();
  const stored = await page.evaluate(async () => {
    const { transact, readBackup, readSnapshot, snapshots } = await import('/js/storage.js');
    const { magnesiumSummary } = await import('/js/magnesium.js');
    const s = readBackup(JSON.parse(JSON.stringify(await transact())));
    const prev = await readSnapshot((await snapshots()).find((v) => v.kind === 'protocol').id);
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
