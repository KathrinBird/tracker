import http from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

// An install creates the cache before it populates it. Await each asynchronous
// probe explicitly before allowing the test to take the device offline.
async function waitForRelease(page, version) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const ready = await page.evaluate(async (n) => {
      const registration = await navigator.serviceWorker.ready;
      const cache = 'my-health-tracker-release-' + n;
      return !registration.installing && !registration.waiting &&
        registration.active?.state === 'activated' &&
        navigator.serviceWorker.controller === registration.active &&
        !(await caches.has('my-health-tracker-release-' + (n - 1))) &&
        !!(await caches.match('/index.html', { cacheName: cache }));
    }, version);
    if (ready) return;
    await delay(100);
  }
  assert.fail('Offline release did not activate: ' + version);
}

// Simulate upgrades on an isolated loopback origin, using the production worker.
export async function verifyUpdate(context, sourceOrigin) {
  let release = 1;
  const server = http.createServer(async (req, res) => {
    try {
      const file = new URL(req.url, sourceOrigin).pathname;
      const response = await fetch(sourceOrigin + file);
      let body = Buffer.from(await response.arrayBuffer());
      if (file === '/sw.js') {
        const worker = body.toString().replace(/my-health-tracker-[a-f0-9]{16}/, 'my-health-tracker-release-' + release);
        // Release 3 models an older worker that did not precache the update UI.
        body = Buffer.from(release === 3 ? worker.replace('"/js/updates.js",', '') : worker);
      }
      res
        .writeHead(response.status, {
          'Content-Type': response.headers.get('content-type'),
          'Cache-Control': 'no-store',
        })
        .end(body);
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  let page = await context.newPage();
  const issues = [];
  const onFail = (r) => { if (r.url().startsWith(url)) issues.push([r.url().slice(url.length), r.failure()?.errorText]); };
  context.on('requestfailed', onFail);
  try {
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.locator('#water-card [data-act="water"][data-value="250"]').click();
    await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('250'));
    release = 2;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await page.locator('#update-notice button').waitFor();
    assert.ok(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting));
    assert.ok(await page.evaluate(() => caches.has('my-health-tracker-release-1')));
    await page.close();
    page = await context.newPage();
    await page.goto(url);
    await waitForRelease(page, 2);
    // Apply without closing the tab, then simulate an older offline bundle
    // without the update control. Neither upgrade should discard the diary.
    await page.locator('.water-value').waitFor();
    release = 3;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await Promise.all([
      page.waitForEvent('load'),
      page.locator('#update-notice button').click(),
    ]);
    await waitForRelease(page, 3);
    await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('250'));
    release = 4;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await waitForRelease(page, 4);
    assert.ok(await page.evaluate(async () => !!(await caches.match('/js/updates.js'))));
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('250'));
  } catch (error) {
    console.error(issues, await page.evaluate(async () => ({
      body: document.body.innerText.slice(0, 100),
      caches: await Promise.all((await caches.keys()).map(async (key) => [key, (await (await caches.open(key)).keys()).length])),
      controller: navigator.serviceWorker.controller?.state,
      ready: (await navigator.serviceWorker.ready).active?.state,
    })));
    throw error;
  } finally {
    context.off('requestfailed', onFail);
    await context.setOffline(false);
    await page.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}
