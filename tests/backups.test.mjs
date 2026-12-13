import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, shift, writeRecord, plan } from '../public/js/model.js';
import { snapshotIndex } from '../public/js/storage.js';
import { decryptBackup, encryptBackup, encryptionKeys, expiredCopies, driveClient } from '../public/js/drive.js';

test('Останні сім днів та незалежні захисні копії перед змінами', () => {
  let index = [];
  function add(kind, id, n) {
    const { keep, expired } = snapshotIndex(index, { id, kind, n });
    index = keep;
    return expired.map((x) => x.id);
  }
  for (let day = 1; day <= 7; day++) add('daily', day);
  for (let i = 0; i < 3; i++) {
    add('restore', 'r' + i);
    add('protocol', 'p' + i);
  }
  assert.deepEqual(add('daily', 7, 42), []);
  assert.equal(index[0].n, 42);
  assert.deepEqual(add('daily', 8), [1]);
  assert.deepEqual(add('restore', 'r3'), ['r0']);
  assert.deepEqual(add('protocol', 'p3'), ['p0']);
  assert.equal(index.length, 13);
});

test('Пароль та вміст не видно, ключ лише для шифрування, зміна байта блокує відновлення', async () => {
  const state = initialState(), date = '2026-03-10';
  const note = plan(state, date).items.find((x) => x.id === 'day-note');
  writeRecord(state, date, note, 'Тестова нотатка 🕊');
  const password = 'Synthetic test passphrase';
  const keys = await encryptionKeys(password);
  assert.equal(keys.key.extractable, false);
  assert.deepEqual(keys.key.usages, ['encrypt']);
  const file = await (await encryptBackup(state, keys)).arrayBuffer();
  const second = await (await encryptBackup(state, keys)).arrayBuffer();
  assert.notDeepEqual(file, second);
  assert.ok(!Buffer.from(file).includes(password));
  assert.ok(!Buffer.from(file).includes('Тестова нотатка'));
  assert.deepEqual(await decryptBackup(file, password), state);
  await assert.rejects(decryptBackup(file, 'wrong password'), /пароль/);
  new Uint8Array(file)[40] ^= 1;
  await assert.rejects(decryptBackup(file, password), /пошкоджена/);
  await assert.rejects(decryptBackup(file.slice(0, 6), password), /формат/);
  await assert.rejects(encryptBackup({ schema: 100 }, keys), /версію/);
});

test('Drive зберігає останні 30 днів та 12 місяців, не змінює чужу серію', () => {
  const latest = '2026-12-29';
  const history = Array.from({ length: 420 }, (_, i) => ({ date: shift(latest, -i), writer: 'a' }));
  const duplicate = { date: latest, writer: 'a' }, other = { date: latest, writer: 'b' };
  const expired = expiredCopies([...history, duplicate, other], 'a');
  const keep = history.filter((copy) => !expired.includes(copy));
  assert.deepEqual(keep.slice(0, 30), history.slice(0, 30));
  assert.equal(new Set(keep.map((x) => x.date.slice(0, 7))).size, 12);
  assert.equal(keep.length, 40);
  assert.equal(keep.at(-1).date, '2026-01-31');
  assert.ok(expired.includes(duplicate));
  assert.ok(!expired.includes(other));
});

test('Зміна сеансу та невдала перевірка SHA-256 не дозволяють видаляти копії', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(options.method);
    if (url.startsWith('/api/')) return Response.json({ token: 'test', id: 'one' });
    return Response.json({ id: 'file', sha256Checksum: 'wrong' });
  });
  await assert.rejects(driveClient('two'), /знову/);
  const drive = await driveClient('one');
  await assert.rejects(drive.upload(new Blob(['test']), crypto.randomUUID(), '2026-12-10'), /цілісність/);
  assert.deepEqual(calls, ['POST', 'POST', 'POST']);
});
