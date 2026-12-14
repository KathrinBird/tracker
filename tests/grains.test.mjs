import test from 'node:test';
import assert from 'node:assert/strict';
import { grainTable, grainInfo, estimateDry } from '../public/js/grains.js';
import { initialState, plan, present, recordAt, writeRecord } from '../public/js/model.js';
import { readBackup, exportCSV } from '../public/js/storage.js';
import { calendarView, metricValue } from '../public/js/history.js';
import { valueForm } from '../public/js/ui.js';

const day = '2025-03-05';
const item = (s, id = 'lunch-grain') => plan(s, day).items.find((i) => i.id === id);
const meal = (s) => recordAt(s, day, 'lunch-grain');
const estimate = (name, value, grainBasis = 'cooked') =>
  estimateDry({ grain: grainInfo(name), grainBasis, value });

test('Кіноа з різним написанням назви дає середню оцінку та діапазон', () => {
  for (const name of ['  КІНОА   трьохкольорова ', 'Триколірна кіноа', 'кіноа', 'Tri-color quinoa'])
    assert.deepEqual(estimate(name, 83), { grams: 30, low: 28, high: 33 });
  assert.equal(estimate('кіноа', 83, 'dry'), null);
  assert.equal(estimate('кіноа', null), null);
  assert.equal(estimate('кіноа', 0).grams, 0);
});

test('Вибір з таблиці та введення назв, відсутніх у довіднику', () => {
  for (const { name, factor, aliases } of grainTable)
    for (const alias of [name, ...aliases]) assert.equal(grainInfo(alias).factor, factor);
  assert.equal(estimate('рис бурий', 150).grams, 50);
  assert.equal(estimate('Рис білий', 140).grams, 50);
  assert.equal(estimate('вівсянка на воді', 270).grams, 50);
  assert.equal(estimate('гречка з овочами', 190), null);
  assert.equal(estimate('ризото', 100), null);
  assert.equal(estimate('', 100), null);
});

test('Оцінка окрема від зваженої порції і зберігається після редагування та відновлення', () => {
  const s = initialState();
  writeRecord(s, day, item(s), 140, 'done', day, 'cooked', 'Рис');
  assert.equal(meal(s).value, 140);
  assert.equal(metricValue(s, day, 'grain'), null);
  assert.equal(metricValue(s, day, 'cookedGrain'), 140);
  assert.match(exportCSV(s), /"Готові","Рис","2.8","50"/);
  assert.match(calendarView(s, { date: day, month: day, calendarMode: 'month' }), /Рис · ≈ 50 г сухої/);
  meal(s).grain.factor = 2.5; // A saved entry may use a previous table.
  const restored = readBackup(JSON.parse(JSON.stringify(s)));
  writeRecord(restored, day, item(restored), 125);
  assert.equal(estimateDry(meal(restored)).grams, 50);
  writeRecord(restored, day, item(restored), 125, 'done', day, 'cooked', 'Рис');
  assert.equal(meal(restored).grain.factor, 2.5);
  writeRecord(restored, day, item(restored), 125, 'done', day, 'cooked', 'Бурий рис');
  assert.equal(meal(restored).grain.factor, 3);
  writeRecord(restored, day, item(restored), 50, 'done', day, 'dry');
  assert.equal(meal(restored).grain.name, 'Бурий рис');
  assert.equal(estimateDry(meal(restored)), null);
  writeRecord(restored, day, item(restored), 50, 'done', day, 'dry', '');
  assert.equal(meal(restored).grain, undefined);
});

test('Назва без зважування, безпечний довільний текст і перевірка старих та пошкоджених копій', () => {
  const s = initialState();
  writeRecord(s, day, item(s), present, 'done', day, 'cooked', 'Гречка');
  assert.equal(estimateDry(meal(s)), null);
  writeRecord(s, day, item(s), 190);
  assert.equal(estimateDry(meal(s)).grams, 50);
  writeRecord(s, day, item(s), 190, 'done', day, 'cooked', '<нова> "крупа"');
  assert.equal(estimateDry(meal(s)), null);
  assert.match(valueForm(s, day, item(s)), /&lt;нова&gt; &quot;крупа&quot;/);
  assert.deepEqual(readBackup(s), s);
  for (const bad of [null, { name: '' }, { name: 'Рис', factor: 0 }, { name: 'Кіноа', factor: 3, min: 4, max: 5 }]) {
    meal(s).grain = bad;
    assert.throws(() => readBackup(s));
  }
  delete meal(s).grain;
  assert.deepEqual(readBackup(s), s);
  assert.throws(() => writeRecord(s, day, item(s, 'water'), 100, 'done', day, undefined, 'Рис'));
});
