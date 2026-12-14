import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, plan, shift, writeRecord, editConfig, revisionAt, recordAt } from '../public/js/model.js';
import { readBackup, exportCSV } from '../public/js/storage.js';
import { metricSummary, statsView } from '../public/js/history.js';
import { recapData, recapRange } from '../public/js/recap-data.js';
import { saveWeek, weekDraft, weekForm } from '../public/js/week.js';
import {
  isMagnesium, magnesiumDay, magnesiumSummary, magnesiumDraft, saveMagnesium, readMg, threonateServing,
} from '../public/js/magnesium.js';

const day = '2025-06-22';
const days = Array.from({ length: 7 }, (_, i) => shift(day, i - 6));

test('Чернетка за тиждень працює до й після створення обох форм і не дублює відмітки', () => {
  const s = initialState();
  const source = days[0] + '.0100100.0020002';
  const draft = weekDraft(source, day);
  assert.deepEqual(draft.threonate.dates, [days[1], days[4]]);
  assert.deepEqual(draft.citrate.dates, [days[2], days[6]]);
  const fields = new URLSearchParams({ today: day, version: 1 });
  for (const [key, { dates, capsules }] of Object.entries(draft)) {
    fields.set(key + '-n', capsules);
    for (const d of dates) fields.append(key, d);
  }
  const prior = structuredClone(s);
  assert.match(weekForm(s, day, day, draft), /Вставити записи за тиждень/);
  assert.deepEqual(s, prior);
  saveWeek(s, day, fields);
  const saved = structuredClone(s);
  assert.equal(plan(s, shift(day, 1)).items.filter(isMagnesium).length, 0);
  assert.equal(magnesiumSummary(s, days).mg.toFixed(1), '696.7');
  assert.match(weekForm(s, day, day, draft), /Вставити записи за тиждень/);
  fields.set('version', revisionAt(s, day).version);
  saveWeek(s, day, fields);
  assert.deepEqual(s, saved);
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(s))), s);
  fields.set('threonate-n', 2);
  assert.throws(() => saveWeek(s, day, fields), /інша відмітка/);
  assert.deepEqual(s, saved);
  for (const value of ['bad', day + '.0444000.0000000', day + '.0000100.0000000',
    days[0] + '.0000000.0000000', '2025-02-31.1111111.0000000'])
    assert.throws(() => weekDraft(value, day));
});

test('Внесення за тиждень не змінює порцію плану без вибору й не дублює старий ID', () => {
  const s = setup();
  const fields = new URLSearchParams({ today: day, version: 2, 'citrate-n': 1, citrate: day });
  saveWeek(s, day, fields);
  assert.equal(magnesiumDay(s, day).mg, 150);
  assert.equal(s.revisions.length, 2);
  assert.equal(find(s, shift(day, 1), citrate.id).magnesiumMg, undefined);
  writeRecord(s, days[1], { ...citrate, id: 'previous' }, true);
  fields.set('citrate', days[1]);
  assert.throws(() => saveWeek(s, day, fields), /інший запис/);
});
const find = (s, d, id) => plan(s, d).items.find((i) => i.id === id);
const citrate = { id: 'my-citrate', name: 'Магній цитрат', type: 'check', category: 'breakfast',
  group: 'supplement', dose: '2 капсули', courseId: 'custom' };

function setup() {
  const s = initialState();
  editConfig(s, day, (config) => {
    config.courses.push({ id: 'custom', name: 'Magnesium Citrate', confirmed: true, months: 0,
      start: days[4], protocolId: 'p1', doseChanges: [] });
    config.items.push(citrate);
  });
  writeRecord(s, day, find(s, day, citrate.id), true);
  return s;
}
function form(s) {
  return new URLSearchParams({
    today: day, version: revisionAt(s, day).version, add: 'on', start: days[1],
    dose: threonateServing.dose, mg: threonateServing.magnesiumMg, category: 'day', past: '1',
    'dose-my-citrate': '2 капсули', 'mg-my-citrate': '300',
  });
}

test('Відмітки мають фактичну порцію, старі знімки та протоколи залишаються без змін', () => {
  const s = setup();
  writeRecord(s, days[5], find(s, days[5], 'water'), 250);
  const old = structuredClone(s);
  const fields = form(s);
  for (const i of [1, 3]) fields.append('taken', days[i]);
  for (const i of [5, 6]) fields.append('taken-my-citrate', days[i]);
  const { id } = saveMagnesium(s, day, fields);
  assert.throws(() => saveMagnesium(s, day, fields), /План змінився/);
  assert.throws(() => saveMagnesium(s, day, form(s)), /вже є/);
  assert.deepEqual(s.revisions.slice(0, 2), old.revisions);
  assert.deepEqual(recordAt(s, day, citrate.id).snapshot, recordAt(old, day, citrate.id).snapshot);
  assert.deepEqual(s.records[days[5]].water, old.records[days[5]].water);
  assert.equal(find(s, days[0], id), undefined);
  assert.equal(find(s, days[1], id).dose, '1 капсула');
  assert.equal(recordAt(s, days[1], id).actualTime, null);
  assert.equal(recordAt(s, days[2], id), undefined);
  assert.equal(find(s, day, id).category, 'day');
  assert.equal(find(s, day, id).magnesiumMg, 145);
  assert.equal(find(s, shift(day, 1), citrate.id).magnesiumMg, 300);
  const stats = magnesiumSummary(s, days);
  assert.deepEqual([stats.days, stats.count, stats.known], [4, 4, 4]);
  assert.equal(stats.mg.toFixed(1), '696.7');
  assert.deepEqual(metricSummary(s, days, 'magnesium').values,
    [null, 145 / 3, null, 145 / 3, null, 300, 300]);
  assert.deepEqual(recapData(s, recapRange('year', day, day)).now.magnesium, stats);
  const html = statsView(s, { date: day, period: 'week', metric: 'magnesium', regGroup: 'supplement' });
  assert.match(html, /696,7 мг/);
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(s))), s);
  assert.match(exportCSV(s), /"300"/);
  s.records[day][citrate.id].magnesiumMg = -2;
  assert.throws(() => readBackup(s));
});

test('Одного дня кілька форм дають один день. Невідома кількість не стає нулем, пропуски не враховуються', () => {
  const s = setup(), fields = form(s);
  const item = saveMagnesium(s, day, fields);
  assert.deepEqual(magnesiumDay(s, day), { count: 1, known: 0, mg: null });
  writeRecord(s, day, item, true);
  assert.deepEqual(magnesiumDay(s, day), { count: 2, known: 1, mg: 145 });
  assert.equal(metricSummary(s, [day], 'magnesium').mean, null);
  s.records[day][citrate.id].magnesiumMg = 100;
  assert.deepEqual(magnesiumSummary(s, days), { count: 2, known: 2, days: 1, mg: 245 });
  for (const status of ['skipped', 'na']) {
    writeRecord(s, day, item, null, status);
    assert.deepEqual(magnesiumDay(s, day), { count: 1, known: 1, mg: 100 });
  }
  assert.ok(!isMagnesium({ ...item, name: 'Calcium L-Threonate' }));
  assert.ok(!isMagnesium({ ...item, group: 'habit' }));
  assert.equal(readMg(' 5,5 '), 5.5);
  for (const bad of ['250 g', 'Infinity', '-1', '0']) assert.throws(() => readMg(bad));
});

test('Зміна дозування за датою не успадковує застарілу кількість магнію', () => {
  const s = setup();
  const data = form(s);
  data.delete('add');
  saveMagnesium(s, day, data);
  editConfig(s, day, (c) => c.courses.at(-1).doseChanges.push(
    { date: shift(day, 2), dose: '1 капсула' },
    { date: shift(day, 3), dose: '1 капсула', magnesiumMg: 80 }));
  assert.deepEqual([1, 2, 3].map((n) => find(s, shift(day, n), citrate.id).magnesiumMg), [300, undefined, 80]);
  readBackup(s);
});

test('Чернетка обмежена відомими формами, не перезаписує інші статуси й не приймає майбутніх дат', () => {
  const s = setup();
  const draft = magnesiumDraft(days[2] + ' L-Threonate 2\n' + day + ' Magnesium Citrate 1', day);
  assert.deepEqual(draft.citrate, { capsules: '1', dates: [day] });
  for (const source of [shift(day, 1) + ' Citrate 2', '2025-02-29 Citrate 1', day + ' Unknown 3',
    day + ' Citrate 2\n' + day + ' Citrate 2', '']) assert.throws(() => magnesiumDraft(source, day));
  writeRecord(s, day, citrate, null, 'skipped');
  const data = form(s);
  data.append('taken-my-citrate', day);
  assert.throws(() => saveMagnesium(s, day, data), /інша відмітка/);
  data.delete('taken-my-citrate');
  data.append('taken', shift(day, 1));
  assert.throws(() => saveMagnesium(s, day, data), /дату початку/);
  assert.equal(s.revisions.length, 2);
});
