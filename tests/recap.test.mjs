import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialState, plan, editConfig, amount, recordAt, writeRecord, shift, present, timeline, backfillCourse,
} from '../public/js/model.js';
import { readBackup, exportCSV } from '../public/js/storage.js';
import { itemValues, courseForm } from '../public/js/settings.js';
import { metricSummary, monthTable, statsView } from '../public/js/history.js';
import { recapRange, recapData, invitations } from '../public/js/recap-data.js';
import { recapView } from '../public/js/recap.js';

const day = '2026-12-13', yesterday = shift(day, -1);
const find = (s, d, id) => plan(s, d).items.find((i) => i.id === id);
const add = (s, d, id, value = true, status = 'done', eventDate = d) =>
  writeRecord(s, d, find(s, d, id), value, status, eventDate);
const annual = recapRange('year', day, day);

test('Вчорашній сніданок отримує лише новий пункт без курсу, зі збереженням відміток і версій', () => {
  const s = initialState();
  const start = shift(day, -4);
  add(s, yesterday, 'water', 500);
  editConfig(s, yesterday, (c) => { c.schedule.lunch = '15:20'; });
  const original = structuredClone(s);
  let id;
  editConfig(s, day, (config) => {
    const item = itemValues(new Map(Object.entries({
      name: 'Magnesium Citrate', group: 'supplement', type: 'check', category: 'breakfast',
      start, dose: '250 mg', rule: 'daily',
    })), config);
    id = item.id;
    config.items.push(item);
    config.schedule.lunch = '12:30';
  });
  add(s, day, id);
  const loaded = readBackup(JSON.parse(JSON.stringify(s)));
  assert.equal(find(loaded, shift(start, -1), id), undefined);
  assert.equal(find(loaded, start, id).dose, '250 mg');
  assert.equal(find(loaded, yesterday, id).category, 'breakfast');
  assert.equal(plan(loaded, yesterday).config.schedule.lunch, '15:20');
  assert.equal(recordAt(loaded, yesterday, id), undefined);
  assert.deepEqual(loaded.revisions.slice(0, 2), original.revisions);
  assert.deepEqual(loaded.records[yesterday], original.records[yesterday]);
  add(loaded, yesterday, id);
  assert.deepEqual(loaded.records[day], s.records[day]);
  assert.equal(recapData(loaded, annual).now.products[0].grams, 0.5);
  assert.ok(monthTable(loaded, '2026-12-01', 'supplement').includes('Magnesium Citrate, ' + yesterday + ': Виконано'));
  readBackup(loaded);
});

test('Раніше створений окремий пункт враховує частоту, кінець та первинну дозу', () => {
  const s = initialState();
  const start = shift(day, -8);
  const standalone = { id: 'my-item', category: 'breakfast', group: 'habit', type: 'check',
    name: 'Magnesium Citrate', start, end: yesterday, rule: { kind: 'dates', dates: [start, yesterday] }, dose: '1 капсула' };
  editConfig(s, day, (c) => c.items.push(standalone, { ...standalone, id: 'undated', start: '' }));
  editConfig(s, shift(day, 1), (c) => { c.items.find((i) => i.id === standalone.id).dose = '2 капсули'; });
  assert.equal(find(s, yesterday, 'my-item').dose, '1 капсула');
  assert.equal(find(s, yesterday, 'undated'), undefined);
  assert.equal(find(s, shift(start, 1), 'my-item'), undefined);
  assert.equal(find(s, day, 'my-item'), undefined);
});

test('Позначка наявності відрізняється від нуля й пропуску, не потрапляє в середні та зберігається у копіях', () => {
  const s = initialState();
  const left = () => timeline(s, day).find((b) => b.id === 'breakfast').left;
  const before = left();
  add(s, day, 'breakfast-fiber', present);
  assert.equal(find(s, day, 'breakfast-carbs'), undefined);
  assert.equal(left(), before);
  add(s, day, 'breakfast-protein', present);
  assert.equal(left(), before - 1);
  add(s, day, 'lunch-grain', present);
  add(s, yesterday, 'dinner-grain', 0);
  assert.equal(amount(s, day, 'breakfast-protein'), null);
  assert.deepEqual(metricSummary(s, [yesterday, day], 'grain'), { values: [0, null], n: 1, mean: 0 });
  assert.deepEqual(recapData(s, annual).now.meals, { protein: 1, fiber: 1, grain: 1 });
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(s))), s);
  assert.match(exportCSV(s), /Було без кількості/);
  assert.ok(monthTable(s, '2026-12-01', 'food').includes('>✓</button>'));
  const damaged = structuredClone(s);
  damaged.records[day]['breakfast-protein'].value = 0;
  assert.throws(() => readBackup(damaged));
  assert.throws(() => add(s, day, 'water', present));
  assert.throws(() => add(s, day, 'sleep', present));
  add(s, day, 'breakfast-protein', 28);
  assert.equal(amount(s, day, 'breakfast-protein'), 28);
  assert.equal(recordAt(s, day, 'breakfast-protein').unmeasured, undefined);
  add(s, day, 'breakfast-fiber', null);
  assert.equal(recordAt(s, day, 'breakfast-fiber'), undefined);
});

test('Крупи в трьох прийомах: суха та готова вага окремі, добові вуглеводи незалежні', () => {
  const s = initialState();
  for (const meal of ['breakfast', 'lunch', 'dinner']) {
    assert.equal(find(s, day, meal + '-grain').name, 'Крупи');
    assert.equal(find(s, day, meal + '-carbs'), undefined);
    assert.ok(find(s, day, meal + '-fiber'));
  }
  add(s, day, 'breakfast-grain', 50);
  writeRecord(s, day, find(s, day, 'lunch-grain'), 160, 'done', day, 'cooked');
  add(s, day, 'dinner-grain', 35);
  add(s, day, 'carbs', 180);
  const original = structuredClone(recordAt(s, day, 'lunch-grain').snapshot);
  add(s, day, 'lunch-grain', 170);
  assert.equal(recordAt(s, day, 'lunch-grain').grainBasis, 'cooked');
  assert.equal(metricSummary(s, [day], 'grain').mean, 85);
  assert.equal(metricSummary(s, [day], 'cookedGrain').mean, 170);
  assert.equal(metricSummary(s, [day], 'carbs').mean, 180);
  assert.equal(recapData(s, annual).now.meals.grain, 3);
  assert.match(monthTable(s, day.slice(0, 7) + '-01', 'food'), /170 гот\./);
  assert.match(exportCSV(s), /"Готові"/);
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(s))), s);
  writeRecord(s, day, find(s, day, 'lunch-grain'), 60, 'done', day, 'dry');
  assert.deepEqual(recordAt(s, day, 'lunch-grain').snapshot, original);
  assert.equal(metricSummary(s, [day], 'grain').mean, 145);
  assert.equal(metricSummary(s, [day], 'cookedGrain').mean, null);
  assert.throws(() => writeRecord(s, day, find(s, day, 'water'), 100, 'done', day, 'dry'));
  const bad = structuredClone(s);
  bad.records[day]['lunch-grain'].grainBasis = 'invalid';
  assert.throws(() => readBackup(bad));
});

test('Старі записи круп та вуглеводів залишаються в копії без дублювання рядків і ваги', () => {
  const s = initialState();
  const old = s.revisions[0].config.items.find((i) => i.id === 'breakfast-grain');
  old.name = 'Крупа в сухому вигляді';
  writeRecord(s, yesterday, old, 60);
  delete s.records[yesterday][old.id].grainBasis;
  writeRecord(s, yesterday, { id: 'breakfast-carbs', name: 'Вуглеводи', category: 'breakfast',
    type: 'number', group: 'food', unit: 'г', mealExtra: true }, 31);
  const initial = structuredClone(s);
  const copy = readBackup(s);
  assert.equal(find(copy, yesterday, old.id).name, 'Крупи');
  assert.equal(find(copy, yesterday, 'breakfast-carbs'), undefined);
  assert.equal(metricSummary(copy, [yesterday], 'grain').mean, 60);
  assert.equal(metricSummary(copy, [yesterday], 'cookedGrain').mean, null);
  assert.equal(recapData(copy, annual).now.meals.grain, 1);
  assert.match(exportCSV(copy), /"Вуглеводи".*"31"/);
  assert.deepEqual(copy, initial);
});

test('Зима перетинає рік, неповні періоди не включають майбутнє, враховано високосний день', () => {
  const season = recapRange('season', '2024-01-20', day);
  assert.deepEqual([season.start, season.end, season.priorStart, season.priorEnd],
    ['2023-12-01', '2024-02-29', '2023-09-01', '2023-11-30']);
  const current = recapRange('season', day, day);
  assert.deepEqual([current.start, current.end, current.priorEnd], ['2026-12-01', day, '2026-09-13']);
  assert.deepEqual([annual.start, annual.end, annual.priorEnd], ['2026-01-01', day, '2025-12-13']);
  const custom = recapRange('custom', day, day, yesterday, '2026-12-30');
  assert.equal(custom.end, day);
  assert.equal(custom.priorStart, '2026-12-10');
  const s = initialState();
  assert.equal(invitations(s, day).length, 0);
  add(s, '2026-10-10', 'floss');
  assert.deepEqual(invitations(s, day).map((r) => r.period), ['year', 'season']);
});

test('Серії перериваються в порожні дні, регулярність не штрафує дні без записів та непридатні пункти', () => {
  const s = initialState();
  const range = recapRange('custom', day, day, '2026-12-07', day);
  for (const date of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) add(s, date, 'water', 500);
  add(s, '2026-12-01', 'floss');
  for (const date of ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-12']) add(s, date, 'floss');
  add(s, '2026-12-10', 'brush-bed');
  add(s, day, 'floss', null, 'na');
  const { longest, fresh, growth } = recapData(s, range);
  assert.deepEqual([longest.best, longest.since, longest.until], [3, '2026-12-10', yesterday]);
  assert.equal(fresh[0].id, 'brush-bed');
  assert.equal(growth.id, 'floss');
  assert.equal(growth.delta, 75);
  assert.equal(growth.expected, 5);
  const empty = recapData(s, annual);
  assert.equal(empty.fresh.length, 0);
  assert.equal(empty.sleepChange, null);
});

test('Час сну переходить через північ, порівняння показує дві години різниці', () => {
  const s = initialState();
  add(s, '2025-04-04', 'sleep', '02:00', 'done', '2025-04-05');
  add(s, yesterday, 'sleep', '23:50');
  add(s, day, 'sleep', '00:10', 'done', shift(day, 1));
  assert.equal(recapData(s, annual).sleepChange, -120);
  const html = recapView(s, annual, 'year', day);
  assert.match(html, /2 год раніше/);
  assert.match(html, /02:00 .*00:00/);
});

test('Грами з точних доз і введеної маси, без перетворення капсул, діапазонів і крапель', () => {
  const s = initialState();
  editConfig(s, yesterday, (c) => {
    for (const [id, dose] of [['one', '0,5 г'], ['two', '1 капсула'], ['three', '100–200 мг'], ['four', '500 мкг']])
      c.items.push({ id, name: id, dose, group: 'supplement', type: 'check', category: 'breakfast' });
    c.items.push({ id: 'five', name: 'five', type: 'number', group: 'supplement', category: 'breakfast', unit: 'мг' });
  });
  for (const id of ['one', 'two', 'three', 'four']) add(s, day, id);
  add(s, day, 'five', 250);
  const products = recapData(s, annual).now.products;
  assert.deepEqual(products.map((x) => x.grams), [0.5, 0, 0, 0.0005, 0.25]);
  assert.deepEqual(products.map((x) => x.weighed), [1, 0, 0, 1, 1]);
  assert.ok(statsView(s, { metric: 'water', period: 'year', date: day, regGroup: 'habit' }).includes('Добавки за період'));
});

test('Підтверджений новий відкритий курс можна явно додати до старих планів без нових відміток', () => {
  const s = initialState();
  const course = {
    id: 'new-course', name: 'Magnesium Citrate', protocolId: 'p1', confirmed: true, months: 0,
    start: yesterday, end: '', doseChanges: [],
  };
  editConfig(s, day, (c) => {
    c.courses.push(course);
    c.items.push({ id: 'new-mg', category: 'breakfast', type: 'check', group: 'supplement',
      name: course.name, dose: '250', unit: 'mg', courseId: course.id, protocolId: 'p1' });
  });
  assert.match(courseForm(s.revisions.at(-1).config, course, day), /name="backfill"/);
  add(s, day, 'new-mg');
  const original = structuredClone(s.records);
  assert.equal(find(s, yesterday, 'new-mg'), undefined);
  backfillCourse(s, course.id, day);
  assert.equal(find(s, yesterday, 'new-mg').category, 'breakfast');
  assert.equal(find(s, shift(yesterday, -1), 'new-mg'), undefined);
  assert.deepEqual(s.records, original);
  const versions = s.revisions.length;
  backfillCourse(s, course.id, day);
  assert.equal(s.revisions.length, versions);
  assert.equal(recapData(s, annual).now.products[0].grams, 0.25);
  readBackup(s);
});

test('Для першого року порівнюємо непересічні групи перших і останніх ночей', () => {
  const s = initialState();
  for (const [i, time] of ['01:50', '02:10', '23:50', '00:10'].entries()) {
    const d = shift(day, i - 3);
    add(s, d, 'sleep', time);
  }
  const { sleepTrend, sleepChange } = recapData(s, annual);
  assert.equal(sleepChange, -120);
  assert.equal(sleepTrend.sample, 2);
  assert.match(recapView(s, annual, 'year', day), /перші й останні 2 ночі/);
});
