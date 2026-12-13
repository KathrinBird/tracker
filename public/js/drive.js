import { validDate } from './model.js';
import { readBackup } from './storage.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const bytes = (length) => crypto.getRandomValues(new Uint8Array(length));
const api = 'https://www.googleapis.com';
const files = '/drive/v3/files';
const reconnect = 'Підключіть Google Drive знову.';
const unavailable = 'Google Drive недоступний. Перевірте з’єднання та повторіть спробу.';
const unconfigured = 'Для цього сайту ще не налаштовано Google Drive. Перевірте налаштування OAuth у Vercel.';

async function derive(password, salt, usage) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    material, { name: 'AES-GCM', length: 256 }, false, [usage],
  );
}

export async function encryptionKeys(password) {
  if (password.length < 12) throw Error('Введіть щонайменше 12 символів.');
  const salt = bytes(16);
  // Only an encryption key is stored on the device. Restore always needs the password.
  return { salt, key: await derive(password, salt, 'encrypt') };
}

async function transform(data, stream) {
  return new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer();
}

export async function encryptBackup(state, { key, salt }) {
  const iv = bytes(12);
  let plain = encoder.encode(JSON.stringify(readBackup(state)));
  const gzip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  if (gzip) plain = await transform(plain, new CompressionStream('gzip'));
  const header = new Uint8Array([...encoder.encode(gzip ? 'MHTZ' : 'MHT1'), ...salt, ...iv]);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, plain);
  return new Blob([header, cipher], { type: 'application/octet-stream' });
}

export async function decryptBackup(file, password) {
  const header = new Uint8Array(file, 0, Math.min(32, file.byteLength));
  const format = decoder.decode(header.subarray(0, 4));
  if (file.byteLength < 48 || !['MHTZ', 'MHT1'].includes(format)) throw Error('Невідомий формат копії.');
  if (format === 'MHTZ' && typeof DecompressionStream === 'undefined')
    throw Error('Оновіть браузер, щоб розпакувати копію.');
  const key = await derive(password, header.subarray(4, 20), 'decrypt');
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: header.subarray(20), additionalData: header }, key, file.slice(32),
    );
  } catch {
    throw Error('Неправильний пароль або пошкоджена копія.');
  }
  if (format === 'MHTZ') plain = await transform(plain, new DecompressionStream('gzip'));
  return readBackup(JSON.parse(decoder.decode(plain)));
}

export async function authorize(action) {
  const response = await fetch('/api/drive?action=' + action, {
    method: 'POST', headers: { 'X-Tracker': 'drive' }, cache: 'no-store', signal: AbortSignal.timeout(20000),
  }).catch(() => { throw Error(unavailable); });
  if (response.status === 401) throw Error(reconnect);
  if ([404, 405, 503].includes(response.status)) throw Error(unconfigured);
  if (!response.ok) throw Error(unavailable);
  return response.json();
}

export async function driveClient(session) {
  const { token, id } = await authorize('token');
  if (!token || !id || (session && session !== id)) throw Error(reconnect);
  async function send(path, options = {}) {
    const response = await fetch(api + path, {
      ...options,
      headers: { Authorization: 'Bearer ' + token, ...options.headers },
      credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(90000),
    }).catch(() => { throw Error(unavailable); });
    if (response.status === 401) throw Error(reconnect);
    if (response.status === 403) throw Error('Перевірте дозволи та вільне місце на Google Drive.');
    if (!response.ok) throw Error(unavailable);
    return response;
  }

  async function list() {
    const params = new URLSearchParams({
      spaces: 'appDataFolder', q: "trashed = false and name contains 'mht-'",
      fields: 'nextPageToken,files(id,name,createdTime)', pageSize: '100',
    });
    const result = [];
    do {
      const page = await (await send(files + '?' + params)).json();
      for (const file of page.files) {
        const match = /^mht-([a-f0-9-]{36})-(\d{4}-\d{2}-\d{2})\.bin$/.exec(file.name);
        if (match && validDate(match[2]) && Number.isFinite(Date.parse(file.createdTime)))
          result.push({ id: file.id, writer: match[1], date: match[2], created: file.createdTime });
      }
      if (!page.nextPageToken) break;
      params.set('pageToken', page.nextPageToken);
    } while (true);
    return result.sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  }

  async function upload(blob, writer, day) {
    // Create first. A failed transfer must never replace or prune the last good copy.
    const boundary = crypto.randomUUID();
    const meta = { name: 'mht-' + writer + '-' + day + '.bin', parents: ['appDataFolder'] };
    const body = new Blob([
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(meta), '\r\n--' + boundary + '\r\nContent-Type: application/octet-stream\r\n\r\n',
      blob, '\r\n--' + boundary + '--\r\n',
    ], { type: 'multipart/related; boundary=' + boundary });
    const created = await (await send('/upload' + files + '?uploadType=multipart&fields=id,sha256Checksum', {
      method: 'POST', body,
    })).json();
    if (!created.id) throw Error(unavailable);
    const checksum = created.sha256Checksum || await digest(await (
      await send(files + '/' + encodeURIComponent(created.id) + '?alt=media')
    ).arrayBuffer());
    if (checksum !== await digest(await blob.arrayBuffer()))
      throw Error('Не вдалося перевірити цілісність копії. Попередні копії збережено.');
    const history = await list();
    if (!history.some((entry) => entry.id === created.id)) return;
    for (const old of expiredCopies(history, writer)) {
      if (old.id !== created.id) await send(files + '/' + encodeURIComponent(old.id), { method: 'DELETE' });
    }
  }

  async function download(fileId, password) {
    const response = await send(files + '/' + encodeURIComponent(fileId) + '?alt=media');
    return decryptBackup(await response.arrayBuffer(), password);
  }
  return { session: id, list, upload, download };
}

export async function digest(data) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('');
}

// Newest first. One file can serve as both a daily and a monthly snapshot.
// Never rotate files from another installation or encryption key.
export function expiredCopies(history, writer) {
  const days = new Set(), months = new Set();
  return history.filter((copy) => {
    if (copy.writer !== writer) return false;
    const day = copy.date, month = day.slice(0, 7);
    const keep = (days.size < 30 && !days.has(day)) || (months.size < 12 && !months.has(month));
    days.add(day);
    months.add(month);
    return !keep;
  });
}
