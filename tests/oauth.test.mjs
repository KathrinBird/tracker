import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import handler from '../api/drive.js';

const origin = 'https://tracker.example';
const endpoint = origin + '/api/drive';
const request = (action, cookie = '', source = origin) => handler.fetch(new Request(endpoint + '?action=' + action, {
  method: 'POST', headers: { origin: source, 'X-Tracker': 'drive', cookie },
}));
const cookieOf = (res, name) => res.headers.getSetCookie().find((s) => s.startsWith(name + '='));
const callback = (state, cookie) => handler.fetch(new Request(endpoint + '?code=demo&state=' + state, {
  headers: { cookie },
}));

test('OAuth перевіряє джерело, стан, PKCE і зберігає refresh token лише у захищеному cookie', async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    for (const key of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']) {
      if (saved[key] == null) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
  delete process.env.GOOGLE_CLIENT_SECRET;
  assert.equal((await request('start')).status, 503);
  process.env.GOOGLE_CLIENT_ID = 'synthetic-id';
  process.env.GOOGLE_CLIENT_SECRET = 'synthetic-secret';
  assert.equal((await request('start', '', 'https://other.example')).status, 403);
  assert.equal((await request('token')).status, 401);
  const start = await request('start');
  const url = new URL((await start.json()).url);
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('redirect_uri'), endpoint);
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.appdata');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.ok(!url.href.includes(process.env.GOOGLE_CLIENT_SECRET));
  const pending = cookieOf(start, '__Host-mht-flow').split(';')[0];
  const state = url.searchParams.get('state');
  assert.match((await callback('other', pending)).headers.get('location'), /failed/);
  assert.match((await callback(state, '')).headers.get('location'), /failed/);
  const refresh = 'synthetic-refresh-token';
  let expired = false;
  const google = t.mock.method(globalThis, 'fetch', async (target, { body }) => {
    assert.equal(target, 'https://oauth2.googleapis.com/token');
    if (body.get('grant_type') === 'authorization_code') {
      const verifier = body.get('code_verifier');
      assert.equal(createHash('sha256').update(verifier).digest('base64url'), url.searchParams.get('code_challenge'));
      return Response.json({ refresh_token: refresh, access_token: 'short' });
    }
    assert.equal(body.get('refresh_token'), refresh);
    if (expired) return Response.json({ error: 'invalid_grant' }, { status: 400 });
    return Response.json({ access_token: 'new-access' });
  });
  const result = await callback(state, pending);
  assert.equal(result.status, 303);
  assert.match(result.headers.get('location'), /connected/);
  const session = cookieOf(result, '__Host-mht-drive');
  assert.match(session, /Secure; HttpOnly; SameSite=Strict/);
  assert.ok(!session.includes(refresh));
  const cookie = session.split(';')[0];
  const access = await request('token', cookie);
  assert.match(access.headers.get('cache-control'), /no-store/);
  const data = await access.json();
  assert.equal(data.token, 'new-access');
  assert.ok(!JSON.stringify(data).includes(refresh));
  assert.equal((await request('token', cookie + 'abc')).status, 401);
  assert.equal(google.mock.callCount(), 2);
  expired = true;
  assert.equal((await request('token', cookie)).status, 401);
  assert.match(cookieOf(await request('disconnect', cookie), '__Host-mht-drive'), /Max-Age=0/);
});
