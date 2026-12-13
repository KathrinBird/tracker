// Synthetic devices. All Drive requests are intercepted, including OAuth.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://127.0.0.1:4173';
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  headless: true,
  args: ['--disable-gpu'],
});
const files = new Map(), errors = [];
let uploads = 0, authCalls = 0;
const password = 'Synthetic test only!';
async function device() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.context().route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin && url.pathname === '/api/drive') {
      authCalls++;
      assert.equal(req.method(), 'POST');
      assert.equal(req.headers()['x-tracker'], 'drive');
      assert.ok(!req.postData());
      await route.fulfill({ json: { token: 'synthetic', id: 'testing' } });
    } else if (url.origin === origin) await route.continue();
    else if (url.origin === 'https://www.googleapis.com') {
      assert.equal(req.headers().authorization, 'Bearer synthetic');
      const headers = { 'Access-Control-Allow-Origin': origin };
      if (req.method() === 'POST') {
        const body = req.postDataBuffer();
        assert.ok(!body.includes(password) && !body.includes('breakfast-grain'));
        const first = body.indexOf('\r\n\r\n') + 4;
        const meta = JSON.parse(body.subarray(first, body.indexOf('\r\n', first)));
        assert.deepEqual(meta.parents, ['appDataFolder']);
        const file = body.subarray(body.indexOf('\r\n\r\n', first) + 4, body.lastIndexOf('\r\n--'));
        const id = 'copy-' + ++uploads;
        files.set(id, { file, id, name: meta.name, createdTime: new Date().toISOString() });
        await route.fulfill({ headers, json: { id, sha256Checksum: createHash('sha256').update(file).digest('hex') } });
      } else if (url.searchParams.get('spaces') === 'appDataFolder') {
        const records = [...files.values()].map(({ file, ...meta }) => meta);
        await route.fulfill({ headers, json: { files: records } });
      } else {
        const id = url.pathname.split('/').at(-1);
        assert.ok(files.has(id));
        if (req.method() === 'DELETE') {
          files.delete(id);
          await route.fulfill({ headers, status: 204 });
        } else await route.fulfill({ headers, body: files.get(id).file });
      }
    } else {
      errors.push('Unexpected request to ' + url.origin);
      await route.abort();
    }
  });
  return page;
}
const click = (p, action) => p.locator('[data-act="' + action + '"]:visible').first().click();
async function connect(p) {
  await p.goto(origin + '/?drive=connected#settings');
  await p.locator('[data-act="drive-enable"]').waitFor();
}
async function water(p, ml) {
  await p.locator('#nav a[href="#today"]').click();
  await p.locator('[data-act="water"][data-value="' + ml + '"]:visible').first().click();
  await p.waitForFunction((n) => document.querySelector('.water-value').textContent.includes(n), String(ml));
}
async function prefs(p) {
  await p.locator('#nav a[href="#settings"]').click();
  await p.locator('[data-act="settings-tab"][data-value="prefs"]').click();
}
try {
  const p = await device();
  await p.goto(origin);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await water(p, 150);
  await prefs(p);
  await click(p, 'local-history');
  await p.locator('.copy-row').filter({ hasText: 'Днів із записами — 1' }).waitFor();
  assert.equal(authCalls, 0);
  assert.equal(uploads, 0);
  await connect(p);
  assert.equal(uploads, 0);
  await click(p, 'drive-enable');
  await p.fill('[name="password"]', password);
  await p.fill('[name="repeat"]', password);
  await p.click('dialog .primary');
  await p.locator('#drive-status').filter({ hasText: 'Остання копія' }).waitFor();
  assert.equal(uploads, 1);
  await click(p, 'close');
  await p.context().setOffline(true);
  await p.reload();
  await p.locator('#nav').waitFor();
  await p.locator('#nav a[href="#today"]').click();
  await p.locator('[data-act="water"][data-value="250"]:visible').first().click();
  await p.waitForFunction(() => document.querySelector('.water-value').textContent.includes('400'));
  assert.equal(uploads, 1);
  const completed = p.waitForResponse((response) => response.request().method() === 'DELETE');
  await p.context().setOffline(false);
  await completed;
  assert.equal(uploads, 2);
  assert.equal(files.size, 1);
  await p.context().close();

  const other = await device();
  await other.goto(origin);
  await water(other, 500);
  await connect(other);
  await click(other, 'drive-history');
  await click(other, 'drive-restore');
  await other.fill('[name="password"]', 'incorrect');
  await other.click('dialog .primary');
  await other.locator('dialog .error').filter({ hasText: 'пароль' }).waitFor();
  await other.fill('[name="password"]', password);
  await other.click('dialog .primary');
  await click(other, 'restore');
  await other.locator('#nav a[href="#today"]').click();
  await other.waitForFunction(() => document.querySelector('.water-value').textContent.includes('400'));
  assert.equal(uploads, 2);
  await prefs(other);
  await click(other, 'local-history');
  const row = other.locator('.copy-row').filter({ hasText: 'Перед відновленням' });
  await row.locator('button').click();
  await click(other, 'close');
  await click(other, 'local-history');
  await row.locator('button').click();
  await click(other, 'restore');
  await other.locator('#nav a[href="#today"]').click();
  await other.waitForFunction(() => document.querySelector('.water-value').textContent.includes('500'));
  await prefs(other);
  await click(other, 'drive');
  await click(other, 'drive-disconnect');
  await click(other, 'drive-stop');
  const state = await other.evaluate(async () => {
    const { transact, driveSettings } = await import('/js/storage.js');
    return [JSON.stringify(await transact()), await driveSettings()];
  });
  assert.equal(state[1], undefined);
  assert.ok(!state[0].includes(password) && !state[0].includes('testing'));
  assert.deepEqual(errors, []);
  console.log('PASS · local snapshots, opt-in, encrypted upload, offline retry, rotation, new device, restore, disconnect');
} finally {
  await browser.close();
}
