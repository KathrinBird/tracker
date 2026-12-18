import { isMagnesium, recordedMg } from './magnesium.js';
import { validGrain, estimateDry } from './grains.js';
import { validMeat, proteinGrams } from './protein.js';
import { initialState, defaultSettings, SCHEMA, validDate, statuses, timeOK, validValue, zoned, canMarkMeal, isGrain, grainLabel, itemName, isMealProtein } from './model.js';
const idOK = (id) =>
  typeof id === 'string' &&
  /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,100}$/.test(id) &&
  !Object.hasOwn(Object.prototype, id) &&
  id !== 'prototype';
const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (x) => typeof x === 'string';
const validMg = (v) => v === undefined || (Number.isFinite(v) && v > 0);
const dayOrEmpty = (x) => !x || validDate(x);
function requireValid(value) {
  if (!value) throw new Error('Файл містить пошкоджені або неповні дані.');
}
function uniqueList(list, check) {
  requireValid(
    Array.isArray(list) &&
      list.every((x) => obj(x) && idOK(x.id) && check(x)) &&
      new Set(list.map((x) => x.id)).size === list.length,
  );
}
function validItem(item) {
  if (
    !idOK(item.id) ||
    !str(item.name) ||
    !validMg(item.magnesiumMg) ||
    !idOK(item.category) ||
    !['habit', 'food', 'supplement', 'note'].includes(item.group) ||
    !['check', 'number', 'time', 'text', 'counter', 'select'].includes(item.type) ||
    !dayOrEmpty(item.start) ||
    !dayOrEmpty(item.end)
  )
    return false;
  if (item.cycleMin != null && (!Number.isInteger(item.cycleMin) || item.cycleMin < 1)) return false;
  if (item.options != null && (!Array.isArray(item.options) || !item.options.every(str))) return false;
  if (item.type === 'select' && !item.options?.length) return false;
  if (item.cupMl != null && (!Number.isFinite(item.cupMl) || item.cupMl <= 0)) return false;
  if (!item.rule) return true;
  const r = item.rule;
  if (r.kind === 'weekdays')
    return Array.isArray(r.days) && r.days.every((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  if (r.kind === 'dates') return Array.isArray(r.dates) && r.dates.every(validDate);
  if (r.kind === 'weekly') return Number.isInteger(r.count) && r.count >= 1 && r.count <= 7;
  if (r.kind === 'cycle')
    return Number.isInteger(r.min) && Number.isInteger(r.max) && r.min > 0 && r.max >= r.min;
  return ['daily', 'period'].includes(r.kind);
}
function validateConfig(config) {
  requireValid(obj(config));
  uniqueList(config.protocols, (p) => str(p.name));
  requireValid(config.protocols.some((p) => p.id === config.protocolId));
  requireValid(obj(config.schedule));
  uniqueList(
    config.categories,
    (k) =>
      str(k.name) &&
      (!k.chronological || (Object.hasOwn(config.schedule, k.anchor) && Number.isFinite(k.offset))),
  );
  uniqueList(
    config.courses,
    (k) =>
      str(k.name) &&
      dayOrEmpty(k.start) &&
      dayOrEmpty(k.end) &&
      (!k.confirmed || validDate(k.start)) &&
      typeof k.confirmed === 'boolean' &&
      Number.isInteger(k.months) &&
      k.months >= 0 &&
      (!k.afterCourses || (Array.isArray(k.afterCourses) && k.afterCourses.every(idOK))) &&
      (!k.delayDays || (Number.isInteger(k.delayDays) && k.delayDays >= 0)) &&
      (!k.cycles || (Number.isInteger(k.cycles) && k.cycles > 0)) &&
      Array.isArray(k.doseChanges) &&
      k.doseChanges.every(
        (v) => obj(v) && validDate(v.date) && str(v.dose) && validMg(v.magnesiumMg) && (!v.intakeId || idOK(v.intakeId)),
      ),
  );
  uniqueList(
    config.items,
    (i) =>
      validItem(i) &&
      config.categories.some((k) => k.id === i.category) &&
      (!i.courseId || config.courses.some((k) => k.id === i.courseId)) &&
      (!i.protocolId || config.protocols.some((k) => k.id === i.protocolId)),
  );
  requireValid(
    obj(config.schedule) &&
      ['wake', 'breakfast', 'lunch', 'dinner', 'sleep'].every((k) => timeOK(config.schedule[k])),
  );
}
export function readBackup(source) {
  requireValid(obj(source));
  const s = structuredClone(source);
  if (s.schema === 1) {
    s.settings = {
      ...defaultSettings,
      ...s.settings,
    };
    s.schema = 2;
  }
  if (s.schema !== SCHEMA) throw new Error('Цю версію резервної копії не підтримано.');
  requireValid(
    obj(s.settings) &&
      str(s.settings.zone) &&
      ['hideDone', 'autoNext', 'macros'].every((k) => typeof s.settings[k] === 'boolean') &&
      Number.isFinite(s.settings.teaMl) &&
      s.settings.teaMl > 0,
  );
  new Intl.DateTimeFormat('uk', {
    timeZone: s.settings.zone,
  });
  requireValid(Array.isArray(s.revisions) && s.revisions.length && s.revisions[0].effective === '0001-01-01');
  s.revisions.forEach((r, n) => {
    requireValid(
      obj(r) &&
        validDate(r.effective) &&
        Number.isInteger(r.version) &&
        r.version > 0 &&
        (!n ||
          r.effective > s.revisions[n - 1].effective ||
          (r.effective === s.revisions[n - 1].effective && r.version > s.revisions[n - 1].version)),
    );
    validateConfig(r.config);
  });
  requireValid(obj(s.cycles) && obj(s.records));
  s.dayPlans ??= {};
  requireValid(obj(s.dayPlans));
  for (const [d, p] of Object.entries(s.dayPlans)) {
    requireValid(
      validDate(d) &&
        obj(p) &&
        (p.schedule == null || obj(p.schedule)) &&
        (p.moves == null || obj(p.moves)) &&
        Object.entries(p.schedule || {}).every(
          ([k, v]) => ['wake', 'breakfast', 'lunch', 'dinner', 'sleep'].includes(k) && timeOK(v),
        ) &&
        Object.entries(p.moves || {}).every(([k, v]) => idOK(k) && idOK(v)),
    );
  }
  for (const [d, c] of Object.entries(s.cycles))
    requireValid(
      validDate(d) &&
        obj(c) &&
        (c.day == null || (Number.isInteger(c.day) && c.day > 0)) &&
        (c.start == null || typeof c.start === 'boolean') &&
        (!c.note || str(c.note)),
    );
  for (const [d, day] of Object.entries(s.records)) {
    requireValid(validDate(d) && obj(day));
    for (const [id, r] of Object.entries(day)) {
      requireValid(
        idOK(id) &&
          obj(r) &&
          r.itemId === id &&
          r.date === d &&
          statuses.includes(r.status) &&
          obj(r.snapshot) &&
          r.snapshot.id === id &&
          validItem(r.snapshot) &&
          (r.grainBasis === undefined || (isGrain(r.snapshot) && r.status === 'done' &&
            ['dry', 'cooked'].includes(r.grainBasis))) &&
          (r.grain === undefined || (r.grainBasis && obj(r.grain) && validGrain(r.grain))) &&
          (r.meat === undefined || (isMealProtein(r.snapshot) && r.status === 'done' &&
            obj(r.meat) && validMeat(r.meat) && r.value === proteinGrams(r.meat))) &&
          validMg(r.magnesiumMg) &&
          (r.magnesiumMg === undefined || (r.status === 'done' && isMagnesium(r.snapshot))) &&
          validDate(r.eventDate) &&
          Number.isInteger(r.version) &&
          str(r.created) &&
          str(r.updated),
      );
      if (r.unmeasured !== undefined)
        requireValid(r.unmeasured === true && r.status === 'done' && r.value === null && canMarkMeal(r.snapshot));
      else if (r.status !== 'done') requireValid(r.value == null);
      else requireValid(validValue(r.snapshot, r.value));
    }
  }
  return s;
}
let connection;
const channel =
  typeof window !== 'undefined' && window.BroadcastChannel ? new BroadcastChannel('mht-changes') : null;
export function subscribe(change) {
  if (channel) channel.onmessage = change;
}
function openDB() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const req = indexedDB.open('my-health-tracker', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('journal');
      req.onerror = () => {
        connection = null;
        reject(req.error);
      };
      req.onblocked = () => {
        connection = null;
        reject(new Error('Закрийте інші вкладки трекера й оновіть сторінку.'));
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        resolve(db);
      };
    });
  return connection;
}
// Separate keys in the existing store keep snapshots and device credentials out of exports.
async function auxiliary(mode, run) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('journal', mode);
    const request = run(tx.objectStore('journal'));
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error);
  });
}
const readKey = (key) => auxiliary('readonly', (store) => store.get(key));
export const driveSettings = () => readKey('drive');
export const saveDriveSettings = (value) =>
  auxiliary('readwrite', (store) => value ? store.put(value, 'drive') : store.delete('drive'));
export async function snapshots() {
  return (await readKey('copies')) || [];
}
export async function readSnapshot(id) {
  if (!id.startsWith('copy:')) throw Error('Невідома копія.');
  return readBackup(await readKey(id));
}
export function snapshotIndex(index, item) {
  const same = index.filter((x) => x.kind === item.kind && x.id !== item.id);
  const expired = same.slice(item.kind === 'daily' ? 6 : 2);
  return {
    keep: [item, ...index.filter((x) => x.id !== item.id && !expired.includes(x))],
    expired,
  };
}
function takeSnapshot(store, state, kind) {
  const now = new Date();
  const date = zoned(state.settings.zone, now).date;
  const id = 'copy:' + (kind === 'daily' ? date : crypto.randomUUID());
  const item = { id, kind, date, created: now.toISOString(), days: Object.keys(state.records).length };
  // put() clones the journal synchronously, before any edits in this transaction.
  store.put(state, id);
  const req = store.get('copies');
  req.onsuccess = () => {
    const { keep, expired } = snapshotIndex(req.result || [], item);
    for (const old of expired) store.delete(old.id);
    store.put(keep, 'copies');
  };
}
export function dailySnapshot() {
  return auxiliary('readwrite', (store) => {
    // Read within the transaction, so a stale tab cannot overwrite a newer copy.
    const req = store.get('state');
    req.onsuccess = () => {
      if (req.result) takeSnapshot(store, req.result, 'daily');
    };
  });
}
let pendingWrites = 0;
function guardPendingWrite(event) {
  event.preventDefault();
  event.returnValue = '';
}
export async function transact(change, options) {
  if (!change) return runTransaction(change, options);
  if (pendingWrites++ === 0) window.addEventListener('beforeunload', guardPendingWrite);
  try {
    return await runTransaction(change, options);
  } finally {
    if (--pendingWrites === 0) window.removeEventListener('beforeunload', guardPendingWrite);
  }
}
// Read-modify-write inside one IndexedDB transaction serializes changes across tabs.
async function runTransaction(change, { validate = false, before = null } = {}) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('journal', 'readwrite', { durability: 'strict' });
    const store = tx.objectStore('journal');
    const req = store.get('state');
    let next, failure;
    req.onsuccess = () => {
      try {
        next = req.result ?? initialState();
        if (validate || next.schema !== SCHEMA) next = readBackup(next);
        if (before && change) takeSnapshot(store, next, before);
        if (change) next = change(next) ?? next;
        if (change || !req.result || req.result.schema !== SCHEMA) store.put(next, 'state');
      } catch (e) {
        failure = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => {
      if (change) {
        channel?.postMessage('changed');
        window.dispatchEvent(new Event('journal-changed'));
      }
      resolve(next);
    };
    tx.onabort = () =>
      reject(failure || (before
        ? new Error('Не вдалося створити захисну копію. Зміни не внесено. Перевірте вільне місце.')
        : tx.error || new Error('Не вдалося зберегти зміни на пристрої.')));
  });
}
const cell = (value) => {
  let s = String(value ?? '');
  if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
};
export function exportCSV(journal) {
  const rows = [
    [
      'Дата',
      'Пункт',
      'Категорія',
      'Статус',
      'Значення',
      'Одиниця',
      'Дозування',
      'Дата події',
      'Фактичний час',
      'Версія',
      'День циклу',
      'Початок менструації',
      'Нотатка циклу',
      'Елементарний магній, мг',
      'Стан круп',
      'Назва крупи',
      'Коефіцієнт розварювання',
      'Орієнтовна суха вага, г',
      'Вид м’яса',
      'Вага готового м’яса, г',
      'Грамів білка на 100 г',
    ],
  ];
  const dates = [...new Set([...Object.keys(journal.records), ...Object.keys(journal.cycles)])].sort();
  for (const d of dates) {
    for (const r of Object.values(journal.records[d] || {}))
      rows.push([
        d,
        itemName(r.snapshot),
        r.snapshot.categoryName || r.snapshot.category,
        {
          done: r.unmeasured ? 'Було без кількості' : 'Виконано',
          skipped: 'Пропущено',
          na: 'Не застосовується',
        }[r.status],
        r.value,
        r.snapshot.unit,
        r.snapshot.dose,
        r.eventDate,
        r.actualTime,
        r.version,
        '', '', '', recordedMg(r),
        isGrain(r.snapshot) && r.status === 'done' ? grainLabel(r) : '',
        r.grain?.name,
        r.grainBasis === 'cooked' ? r.grain?.factor : '',
        estimateDry(r)?.grams,
        r.meat?.name,
        r.meat?.grams,
        r.meat?.per100,
      ]);
    const c = journal.cycles[d];
    if (c) {
      const row = [d, 'День циклу', '', '', '', '', '', '', '', '', c.day, c.start ? 'Так' : '', c.note];
      rows.push(row.concat(Array(rows[0].length - row.length).fill('')));
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
