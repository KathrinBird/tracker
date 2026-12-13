// OAuth only. The browser sends encrypted files directly to Drive.
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

const scope = 'https://www.googleapis.com/auth/drive.appdata';
const flow = '__Host-mht-flow';
const session = '__Host-mht-drive';
const random = () => randomBytes(32).toString('base64url');

function setCookie(headers, key, name, data, seconds) {
  let value = '';
  if (data) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(name));
    const body = JSON.stringify({ ...data, expires: Date.now() + seconds * 1000 });
    value = Buffer.concat([iv, cipher.update(body), cipher.final(), cipher.getAuthTag()]).toString('base64url');
  }
  headers.append('Set-Cookie', name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=' +
    (name === flow ? 'Lax' : 'Strict') + '; Max-Age=' + seconds);
}

function readCookie(request, key, name) {
  const part = request.headers.get('cookie')?.split(/;\s*/).find((s) => s.startsWith(name + '='));
  if (!part) return null;
  try {
    const bytes = Buffer.from(part.slice(name.length + 1), 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(name));
    decipher.setAuthTag(bytes.subarray(-16));
    const data = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]));
    return data.expires > Date.now() ? data : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request) {
    const headers = new Headers({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' });
    const reply = (status, data = {}) => Response.json(data, { headers, status });
    const url = new URL(request.url);
    const callback = request.method === 'GET';
    if (!callback && (request.method !== 'POST' || request.headers.get('origin') !== url.origin ||
        request.headers.get('X-Tracker') !== 'drive')) return reply(403);

    const client_id = process.env.GOOGLE_CLIENT_ID?.trim();
    const client_secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!client_id || !client_secret) return reply(503, { error: 'unconfigured' });
    const redirect_uri = url.origin + '/api/drive';
    const key = hkdfSync('sha256', client_secret, client_id, 'mht-cookie-v1:' + url.origin, 32);
    const redirect = (result) => {
      headers.set('Location', '/?drive=' + result + '#settings');
      return new Response(null, { status: 303, headers });
    };
    const tokens = async (grant) => {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        body: new URLSearchParams({ client_id, client_secret, ...grant }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      if (data.error === 'invalid_grant') return null;
      if (!res.ok || !data.access_token || (data.scope && !data.scope.split(' ').includes(scope)))
        throw Error('OAuth');
      return data;
    };

    try {
      if (callback) {
        const pending = readCookie(request, key, flow);
        if (!pending || pending.state !== url.searchParams.get('state')) return redirect('failed');
        setCookie(headers, key, flow, null, 0);
        const code = url.searchParams.get('code');
        if (!code) return redirect('cancelled');
        const result = await tokens({
          grant_type: 'authorization_code', redirect_uri, code, code_verifier: pending.verifier,
        });
        if (!result?.refresh_token) return redirect('failed');
        setCookie(headers, key, session, { refresh: result.refresh_token, id: random() }, 180 * 86400);
        return redirect('connected');
      }

      const action = url.searchParams.get('action');
      if (action === 'start') {
        const state = random(), verifier = random();
        setCookie(headers, key, flow, { state, verifier }, 600);
        const query = new URLSearchParams({
          client_id, redirect_uri, scope, state,
          response_type: 'code', access_type: 'offline', prompt: 'select_account consent',
          code_challenge_method: 'S256',
          code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        });
        return reply(200, { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + query });
      }
      if (action === 'disconnect') {
        setCookie(headers, key, session, null, 0);
        setCookie(headers, key, flow, null, 0);
        return reply(200);
      }
      if (action !== 'token') return reply(400);
      const current = readCookie(request, key, session);
      if (!current) return reply(401);
      const result = await tokens({ grant_type: 'refresh_token', refresh_token: current.refresh });
      if (!result) return reply(401);
      if (result.refresh_token)
        setCookie(headers, key, session, { ...current, refresh: result.refresh_token }, 180 * 86400);
      return reply(200, { token: result.access_token, id: current.id });
    } catch {
      return callback ? redirect('failed') : reply(502);
    }
  },
};
