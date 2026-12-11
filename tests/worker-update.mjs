import http from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';

// Two releases on a separate loopback origin, using the production worker and assets.
// The server changes only the cache version, never the running preview or its data.
export async function verifyUpdate(context, sourceOrigin) {
  let release = 1;
  const server = http.createServer(async (req, res) => {
    try {
      const file = new URL(req.url, sourceOrigin).pathname;
      const response = await fetch(sourceOrigin + file);
      let body = Buffer.from(await response.arrayBuffer());
      if (file === '/sw.js') {
        body = Buffer.from(
          body.toString().replace(/my-health-tracker-[a-f0-9]{16}/, 'my-health-tracker-release-' + release),
        );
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
  try {
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.locator('[data-act="water"][data-value="250"]').click();
    await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('250'));
    release = 2;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting);
    assert.ok(await page.evaluate(() => caches.has('my-health-tracker-release-1')));
    await page.close();
    page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(
      async () =>
        !(await caches.has('my-health-tracker-release-1')) &&
        (await caches.has('my-health-tracker-release-2')),
    );
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('.water-value')?.textContent.includes('250'));
  } finally {
    await context.setOffline(false);
    await page.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}
