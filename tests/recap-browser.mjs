import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://127.0.0.1:4173';
const output = await mkdtemp(path.join(tmpdir(), 'mht-recap-'));
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ['--disable-gpu'],
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, timezoneId: 'Europe/Lisbon' });
const errors = [], external = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('request', (req) => { if (new URL(req.url()).origin !== origin) external.push(req.url()); });
page.setDefaultTimeout(10000);
const act = (name, id = '') => page.locator('[data-act="' + name + '"]' + (id ? '[data-id="' + id + '"]' : '') + ':visible').first();
const option = (name, value) => page.locator('[data-act="' + name + '"][data-value="' + value + '"]:visible').first();
const clickTab = (name) => page.locator('#nav a[href="#' + name + '"]').click();
const dialog = page.locator('dialog[open]');
const field = (name) => dialog.locator('[name="' + name + '"]');
const screenshot = async (name) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(output, name + '.png') });
};
try {
  await page.clock.setFixedTime(new Date('2026-12-13T09:10:00Z'));
  await page.goto(origin);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await clickTab('settings');
  await option('settings-tab', 'items').click();
  await act('item-new').click();
  await field('name').fill('Magnesium Citrate');
  await field('category').selectOption('breakfast');
  await field('group').selectOption('supplement');
  await field('dose').fill('250 mg');
  await field('start').fill('2026-12-12');
  await dialog.locator('.form-actions .primary').click();
  await dialog.waitFor({ state: 'hidden' });
  await clickTab('today');
  await act('block', 'breakfast').click();
  await page.getByRole('checkbox', { name: 'Magnesium Citrate' }).click();
  await page.locator('.focus-list .row').filter({ hasText: 'Magnesium Citrate' }).waitFor({ state: 'hidden' });
  await clickTab('calendar');
  await option('cal-day', '2026-12-12').click();
  await act('open-day').click();
  await page.locator('[data-fold="cat-breakfast"]:not([open]) summary').click();
  const mag = page.getByRole('checkbox', { name: 'Magnesium Citrate' });
  assert.equal(await mag.getAttribute('aria-checked'), 'false');
  await mag.click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Magnesium Citrate"]').getAttribute('aria-checked') === 'true');
  assert.equal(await page.locator('[data-row="breakfast-carbs"]').count(), 0);
  for (const key of ['protein', 'fiber', 'grain']) {
    await act('entry-menu', 'breakfast-' + key).click();
    await act('meal-present').click();
    await page.locator('[data-row="breakfast-' + key + '"]').filter({ hasText: 'Було без кількості' }).waitFor();
  }
  await page.setViewportSize({ width: 375, height: 825 });
  await page.locator('[data-fold="cat-breakfast"]').evaluate((el) => el.scrollIntoView());
  await screenshot('meal');
  await act('undo').click();
  await page.locator('[data-row="breakfast-grain"].done').waitFor({ state: 'hidden' });
  const grain = page.locator('[data-row="breakfast-grain"]');
  await grain.getByLabel('Готові').check();
  assert.equal(await grain.locator('.dry-target').isVisible(), false);
  await grain.locator('[name="value"]').fill('84');
  await grain.locator('.iconbtn[data-act="entry-menu"]').click();
  assert.ok(await dialog.getByLabel('Готові').isChecked());
  assert.equal(await field('value').inputValue(), '84');
  const result = dialog.locator('.grain-result');
  await field('grainName').fill('Нова крупа');
  assert.match(await result.innerText(), /без перерахунку/);
  await dialog.locator('.grain-reference summary').click();
  await dialog.locator('.grain-reference').getByText('Бурий рис').click();
  assert.match(await result.innerText(), /≈ 28 г/);
  await dialog.getByText('Кіноа триколірна', { exact: true }).click();
  assert.match(await result.innerText(), /≈ 30 г/);
  await field('grainName').fill('кіноа трьохкольорова');
  assert.match(await result.innerText(), /28–34 г/);
  await screenshot('grain-editor');
  await act('meal-present').click();
  await grain.filter({ hasText: 'Було без кількості' }).waitFor();
  assert.equal(await grain.locator('.grain-caption').innerText(), 'кіноа трьохкольорова');
  assert.ok(await grain.getByLabel('Готові').isChecked());
  await grain.locator('input[name="value"]').fill('160');
  assert.match(await grain.locator('.grain-caption').innerText(), /≈ 57 г/);
  await grain.locator('.save-value').click();
  await grain.filter({ hasText: 'Було без кількості' }).waitFor({ state: 'hidden' });
  assert.ok(await grain.getByLabel('Готові').isChecked());
  await screenshot('cooked');
  await page.setViewportSize({ width: 320, height: 720 });
  assert.ok(await grain.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await act('entry-menu', 'breakfast-grain').click();
  assert.equal(await field('grainName').inputValue(), 'кіноа трьохкольорова');
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await dialog.getByLabel('Сухі').check();
  assert.equal(await result.innerText(), '');
  assert.ok(await dialog.locator('.dry-target').isVisible());
  await field('value').fill('55');
  await dialog.locator('.save-value').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await grain.getByLabel('Сухі').isChecked());
  await act('undo').click();
  await grain.locator('[name="grainBasis"][value="cooked"]:checked').waitFor({ state: 'attached' });
  assert.equal(await grain.locator('input[name="value"]').inputValue(), '160');
  await page.setViewportSize({ width: 375, height: 825 });
  const protein = page.locator('[data-row="breakfast-protein"]');
  await protein.locator('input').fill('32');
  await protein.locator('.save-value').click();
  await page.waitForFunction(() => !document.querySelector('[data-row="breakfast-protein"]').textContent.includes('без кількості'));
  await page.context().setOffline(true);
  await page.reload();
  await page.locator('.focus-card').waitFor();
  await page.evaluate(async () => {
    const { transact, readBackup } = await import('/js/storage.js');
    const { writeRecord, plan, shift } = await import('/js/model.js');
    await transact((s) => {
      const first = s.records['2026-12-12'];
      const mg = Object.values(first).find((r) => r.snapshot.name === 'Magnesium Citrate');
      if (!s.records['2026-12-13'][mg.itemId] || !first['breakfast-fiber'].unmeasured ||
          first['breakfast-carbs'] || first['breakfast-protein'].value !== 32 ||
          first['breakfast-grain'].grainBasis !== 'cooked' || first['breakfast-grain'].value !== 160 ||
          first['breakfast-grain'].grain?.name !== 'кіноа трьохкольорова' || first['breakfast-grain'].grain.factor !== 2.8)
        throw Error('Lost meal data');
      for (const year of [2025, 2026]) {
        for (let i = 0; i < 12; i++) {
          const day = shift(year + '-10-01', i);
          const items = plan(s, day).items;
          const write = (id, value, event = day) => writeRecord(s, day, items.find((item) => item.id === id), value, 'done', event);
          write('sleep', year === 2025 ? '02:00' : '00:00', shift(day, 1));
          write('water', 1500);
          if (year === 2026 || i % 4 === 0) write('floss', true);
          if (year === 2026 && i % 3 === 0) write('daylight', true);
        }
      }
      readBackup(s);
    });
  });
  await page.reload();
  await act('recap-open', 'year').click();
  await page.locator('.recap').waitFor();
  await screenshot('annual');
  const story = page.locator('.story:visible');
  await page.locator('[data-story="next"]').click();
  assert.match(await story.innerText(), /12 днів поспіль/);
  await page.keyboard.press('ArrowRight');
  assert.match(await story.innerText(), /Зубна нитка/);
  await page.getByRole('button', { name: 'Коли настає ніч' }).click();
  assert.match(await story.innerText(), /2 год раніше/);
  await screenshot('sleep');
  await page.getByRole('button', { name: 'Добавки у цифрах' }).click();
  assert.match(await story.innerText(), /500 мг/);
  await page.locator('.recap-details summary').first().click();
  await page.setViewportSize({ width: 320, height: 680 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  for (const button of await page.locator('.story-progress button').all()) {
    await button.click();
    assert.ok(await fits(), await story.innerText());
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await option('period', 'season').click();
  assert.match(await page.locator('.recap-nav').innerText(), /Зима 2026–27/);
  await option('recap-step', '-1').click();
  assert.match(await page.locator('.recap-nav').innerText(), /Осінь 2026/);
  await page.evaluate(() => scrollTo(0, 0));
  await screenshot('season');
  await option('period', 'custom').click();
  await page.fill('input[name="from"]', '2026-10-01');
  await page.fill('input[name="to"]', '2026-10-12');
  await page.locator('form[data-form="range"] button').click();
  assert.match(await story.innerText(), /12 днів/);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('PASS · backdated intake, meal edits, offline persistence, recap cards, periods · ' + output);
} finally {
  await browser.close();
}
