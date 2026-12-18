// Optional end-to-end suite. Uses a fresh browser profile, served production files,
// and only synthetic entries on the loopback origin.
import assert from 'node:assert/strict';
import { verifyUpdate } from './worker-update.mjs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://127.0.0.1:4173',
  profile = await mkdtemp(path.join(tmpdir(), 'mht-test-'));
let context, page;
const errors = [],
  requests = new Set();
async function open() {
  context = await chromium.launchPersistentContext(profile, {
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
    headless: true,
    viewport: { width: 1280, height: 880 },
    timezoneId: 'Europe/Lisbon',
    locale: 'uk-UA',
    acceptDownloads: true,
  });
  page = context.pages()[0] || (await context.newPage());
  page.setDefaultTimeout(15000);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('request', (req) => requests.add(new URL(req.url()).origin));
  await page.clock.setFixedTime(new Date('2026-12-11T07:45:00Z'));
  await page.goto(origin);
  await page.locator('.focus-card').waitFor();
}
const act = (a, id, scope = page) =>
  scope
    .locator('[data-act="' + a + '"]' + (id ? '[data-id="' + id + '"]' : ''))
    .filter({ visible: true })
    .first();
const val = (a, v, scope = page) =>
  scope
    .locator('[data-act="' + a + '"][data-value="' + v + '"]')
    .filter({ visible: true })
    .first();
const row = (id) => page.locator('.focus-list [data-row="' + id + '"]');
const modal = () => page.locator('dialog[open]');
const waitGone = async (locator) => locator.waitFor({ state: 'hidden' });
const navTo = async (tab) => {
  await page.locator('#nav a[href="#' + tab + '"]').click();
  await page.locator('#nav a.active[href="#' + tab + '"]').waitFor();
};
async function editorSave() {
  await modal().locator('.form-actions button.primary').click();
  await waitGone(modal());
}
async function setValue(id, value) {
  const f = page
    .locator('form[data-form="value"][data-id="' + id + '"]')
    .filter({ visible: true })
    .first();
  await f.locator('[name="value"]').fill(value);
  await f.locator('button').click();
}
async function downloadFile(a) {
  const p = page.waitForEvent('download');
  await act(a).click();
  const dl = await p;
  return readFile(await dl.path(), 'utf8');
}
try {
  await open();
  assert.equal(await page.locator('.focus-head h2').innerText(), 'Ранок');
  await page.screenshot({ path: path.join(profile, 'desktop.png') });
  await act('toggle', 'tongue').click();
  await waitGone(row('tongue'));
  await act('undo').click();
  await row('tongue').waitFor();
  await act('toggle', 'tongue').click();
  await waitGone(row('tongue'));
  await context.close();
  await open();
  await waitGone(row('tongue'));
  await page.locator('.focus-foot summary').click();
  await page.locator('.focus-foot [data-row="tongue"]').waitFor();
  await page.locator('.focus-foot summary').click();
  await setValue('wake', '07:42');
  for (const id of ['oil-morning', 'brush-morning', 'warm-water', 'daylight']) {
    await act('toggle', id).click();
    await waitGone(row(id));
  }
  await page.waitForFunction(() => document.querySelector('.focus-head h2')?.textContent === 'Сніданок');
  const grams = row('breakfast-grain').locator('input[name="value"]');
  await grams.fill('5');
  await grams.press('End');
  await grams.press('5');
  assert.equal(await grams.inputValue(), '55');
  await row('breakfast-grain').locator('.save-value').click();
  await row('breakfast-grain').waitFor();
  await val('water', '150').click();
  await val('water', '250').click();
  await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('400'));
  await act('undo-water').click();
  await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('150'));
  await navTo('settings');
  const omega = act('course-edit', 'omega-3');
  await omega.evaluate((button) => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await omega.click();
  await modal().locator('[name="start"]').fill('2026-12-11');
  await modal().locator('[name="confirmed"]').check();
  await editorSave();
  assert.ok(await page.evaluate(async () => {
    const { snapshots, readSnapshot } = await import('/js/storage.js');
    const copy = (await snapshots()).find((x) => x.kind === 'protocol');
    const previous = await readSnapshot(copy.id);
    const course = previous.revisions.at(-1).config.courses.find((x) => x.id === 'omega-3');
    return !course.confirmed && previous.records['2026-12-11'].water.value === 150;
  }));
  await navTo('today');
  await act('block', 'breakfast').click();
  await row('breakfast-omega-3').waitFor();
  await act('toggle', 'breakfast-omega-3').click();
  await waitGone(row('breakfast-omega-3'));
  await act('block', 'lunch').click();
  assert.equal(await row('lunch-omega-3').getByRole('checkbox').getAttribute('aria-checked'), 'false');
  await navTo('calendar');
  await val('calendar-mode', 'table').click();
  await val('group', 'food').click();
  const cell = page.locator('[data-act="matrix-cell"][data-id="breakfast-grain"][data-value="2026-12-11"]');
  assert.equal(await cell.innerText(), '55');
  const prior = page.locator('[data-act="matrix-cell"][data-id="breakfast-grain"][data-value="2026-12-10"]');
  await prior.click();
  await modal().locator('[name="value"]').fill('60');
  await modal().locator('.save-value').click();
  await waitGone(modal());
  assert.equal(await prior.innerText(), '60');
  await navTo('stats');
  await page.locator('select[name="metric"]').selectOption('grain');
  assert.ok((await page.locator('.stat-number').innerText()).includes('57,5'));
  await navTo('settings');
  await val('settings-tab', 'prefs').click();
  const raw = await downloadFile('backup'),
    backup = JSON.parse(raw);
  assert.equal(backup.records['2026-12-11']['breakfast-grain'].value, 55);
  await page.locator('#toast').filter({ hasText: 'Файл резервної копії підготовлено' }).waitFor();
  const csv = await downloadFile('csv');
  assert.ok(csv.includes('Стан круп') && csv.includes('Сухі'));
  assert.ok(csv.includes('2026-12-10'));
  // Restore a genuinely different state; both cancellation and confirmation are observable.
  await navTo('today');
  await val('water', '500').click();
  await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('650'));
  await navTo('settings');
  await val('settings-tab', 'prefs').click();
  const invalid = page.waitForEvent('filechooser');
  await act('import').click();
  await (
    await invalid
  ).setFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"schema":999}') });
  await page.locator('#toast').filter({ hasText: 'не підтримано' }).waitFor();
  assert.equal(await modal().count(), 0);
  const chooser = page.waitForEvent('filechooser');
  await act('import').click();
  await (
    await chooser
  ).setFiles({ name: 'tracker-test.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
  await modal().getByRole('heading', { name: 'Замінити дані на пристрої?' }).waitFor();
  await act('restore').click();
  await waitGone(modal());
  await navTo('today');
  await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('150'));
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date('2026-12-11T07:45:00Z'));
  await other.goto(origin);
  await Promise.all([val('water', '150').click(), val('water', '250', other).click()]);
  await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('550'));
  await other.close();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const devtools = await context.newCDPSession(page);
  const result = await devtools.send('Page.getInstallabilityErrors');
  assert.deepEqual(result.installabilityErrors, []);
  const manifest = await page.evaluate(async () => await (await fetch('/manifest.webmanifest')).json());
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  await context.setOffline(true);
  await page.reload();
  await page.locator('.focus-card').waitFor();
  await val('water', '500').click();
  await page.waitForFunction(() =>
    document.querySelector('.water-value')?.textContent.replace(/\s/g, '').includes('1050'),
  );
  await page.reload();
  await page.waitForFunction(() =>
    document.querySelector('.water-value')?.textContent.replace(/\s/g, '').includes('1050'),
  );
  await context.setOffline(false);
  await page.setViewportSize(devices['iPhone 13'].viewport);
  await page.screenshot({ path: path.join(profile, 'phone-morning.png') });
  for (const tab of ['today', 'calendar', 'stats', 'settings']) {
    await navTo(tab);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow ' + tab,
    );
  }
  await navTo('today');
  await act('block', 'bed').click();
  await page.locator('.focus-head h2').filter({ hasText: 'Перед сном' }).waitFor();
  const sleep = row('sleep');
  await sleep.locator('input').fill('00:32');
  await sleep.locator('select').selectOption('2026-12-12');
  // Keep the save button above the fixed mobile navigation before clicking.
  await sleep.evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await sleep.locator('.save-value').click();
  await waitGone(sleep);
  await page.screenshot({ path: path.join(profile, 'phone.png'), fullPage: true });
  await navTo('settings');
  await val('settings-tab', 'items').click();
  await act('category-new').click();
  await modal().locator('[name="name"]').fill('Моя рутина');
  await modal().locator('[name="chronological"]').uncheck();
  await editorSave();
  await act('item-new').click();
  await modal().locator('[name="name"]').fill('Зразок вибору');
  await modal().locator('[name="category"]').selectOption({ label: 'Моя рутина' });
  await modal().locator('[name="type"]').selectOption('select');
  await modal().locator('[name="options"]').fill('А, Б');
  await editorSave();
  await navTo('today');
  await val('mode', 'all').click();
  const category = page
    .locator('.plan-block')
    .filter({ has: page.locator('summary b', { hasText: 'Моя рутина' }) });
  assert.ok(await category.locator('select').isVisible());
  await category.locator('summary').click();
  await category.locator('select').waitFor({ state: 'hidden' });
  await category.locator('summary').click();
  await category.locator('select').selectOption('Б');
  await category.locator('.save-value').click();
  await category.locator('.row.done').waitFor();
  await page.reload();
  await page.locator('.plan-block [data-row]').first().waitFor();
  await val('mode', 'now').click();
  await page.locator('.focus-card').waitFor();
  await navTo('settings');
  await val('settings-tab', 'protocol').click();
  await act('new-protocol').click();
  await modal().locator('[name="name"]').fill('Тестовий протокол');
  await editorSave();
  await act('course-new').click();
  await modal().locator('[name="name"]').fill('Example course');
  await modal().locator('[name="start"]').fill('2026-12-11');
  await modal().locator('[name="confirmed"]').check();
  await modal().locator('.form-actions button.primary').click();
  await modal().locator('form[data-form="item"]').waitFor();
  await editorSave();
  await page.reload();
  await val('settings-tab', 'prefs').click();
  const verified = JSON.parse(await downloadFile('backup'));
  assert.ok(
    Object.values(verified.records['2026-12-11']).some(
      (r) => r.snapshot.name === 'Зразок вибору' && r.value === 'Б',
    ),
  );
  assert.equal(verified.records['2026-12-11'].sleep.eventDate, '2026-12-12');
  const current = verified.revisions.at(-1).config;
  assert.ok(
    current.items.some(
      (i) => i.name === 'Example course' && i.courseId && i.protocolId === current.protocolId,
    ),
  );
  await verifyUpdate(context, origin);
  assert.deepEqual(errors, []);
  assert.ok(
    [...requests].every((o) => o === origin),
    'Unexpected remote request',
  );
  console.log(
    'PASS · утро, отметка/отмена, перезапуск браузера, история, следующий блок, питание, вода, курс, таблица, статистика, JSON/CSV, офлайн-перезапуск, iPhone viewport, сон, PWA installability, обновление версии',
  );
  console.log('Снимки и временный тестовый профиль: ' + profile);
} catch (error) {
  console.error(
    'Екран під час помилки:',
    await page.title(),
    'Повідомлення:',
    await page.locator('#toast').innerText(),
  );
  throw error;
} finally {
  await context?.close();
}
