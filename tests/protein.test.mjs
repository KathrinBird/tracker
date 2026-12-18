import test from 'node:test';
import assert from 'node:assert/strict';
import { meats, findMeat, meatPortion, proteinGrams } from '../public/js/protein.js';
import { initialState, mealProtein, plan, present, recordAt, writeRecord } from '../public/js/model.js';
import { readBackup, exportCSV } from '../public/js/storage.js';
import { metricValue } from '../public/js/history.js';
import { proteinHistory } from '../public/js/protein-editor.js';

const day = '2025-03-05';
const item = (s, id = 'lunch-protein') => plan(s, day).items.find((i) => i.id === id);
const meal = (s) => recordAt(s, day, 'lunch-protein');

test('Білок залежить від виду та способу приготування м’яса', () => {
  for (const entry of meats) {
    for (const name of [entry.name, ...entry.aliases]) assert.equal(findMeat(name), entry);
    if (entry.method) assert.equal(findMeat(entry.name + ', ' + entry.method), entry);
  }
  assert.equal(proteinGrams(meatPortion('  ГРУДКА  куряча ', 105)), 32.6);
  assert.equal(proteinGrams(meatPortion('тушковане куряче філе', 105)), 30.4);
  assert.equal(proteinGrams(meatPortion('стегно курки', 105)), 26);
  assert.equal(proteinGrams(meatPortion('стейк з яловичини', 105)), 28.3);
  assert.equal(proteinGrams(meatPortion('Котлета', 102.5, 20)), 20.5);
  assert.throws(() => proteinGrams(meatPortion('Котлета', 105)));
});

test('Уточнення минулої порції змінює лише вибраний запис і зберігає початкову вагу', () => {
  const s = initialState();
  writeRecord(s, day, item(s), 105);
  writeRecord(s, day, item(s, 'breakfast-protein'), 24);
  writeRecord(s, day, item(s, 'dinner-protein'), present);
  const restored = readBackup(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(restored, s);
  const before = meal(restored);
  writeRecord(restored, day, item(restored), { meat: meatPortion('Куряче філе', before.value) });
  const after = meal(restored);
  for (const key of ['date', 'version', 'created', 'snapshot', 'actualTime'])
    assert.deepEqual(after[key], before[key]);
  assert.deepEqual(after.meat, { name: 'Куряче філе', grams: 105, per100: 31.02 });
  assert.equal(after.value, 32.6);
  assert.deepEqual(mealProtein(restored, day), { total: 56.6, count: 2 });
  assert.equal(metricValue(restored, day, 'mealProtein'), 56.6);
  assert.equal(metricValue(restored, day, 'protein'), null);
  assert.doesNotMatch(proteinHistory(restored, day), /protein-prior/);
  assert.match(proteinHistory(restored, '2025-03-06'), /Куряче філе · 105 г → ≈ 32,6 г білка/);
  const meat = meatPortion('Індичка', after.meat.grams, undefined, after.meat);
  writeRecord(restored, day, item(restored), { meat });
  assert.equal(meal(restored).value, 31);
  assert.equal(metricValue(restored, day, 'mealProtein'), 55);
  writeRecord(restored, day, item(restored), 29);
  assert.equal(meal(restored).meat, undefined);
  assert.equal(meal(restored).value, 29);
});

test('Копія та CSV зберігають джерело оцінки, зміна таблиці не змінює історію', () => {
  const s = initialState();
  const meat = { name: 'Куряче філе', grams: 150, per100: 30 };
  writeRecord(s, day, item(s), { meat });
  const restored = readBackup(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(restored, s);
  assert.match(exportCSV(restored), /"45","г".*"Куряче філе","150","30"/);
  assert.equal(meatPortion('Куряче філе', 100, undefined, meal(restored).meat).per100, 30);
  writeRecord(restored, day, item(restored), present);
  assert.equal(meal(restored).meat, undefined);
  assert.equal(metricValue(restored, day, 'mealProtein'), null);
  writeRecord(restored, day, item(restored), { meat: meatPortion('<Продукт>', 100, 20) });
  assert.match(proteinHistory(restored, '2025-03-06'), /&lt;Продукт&gt;/);
  assert.deepEqual(readBackup(restored), restored);
});

test('Невідповідні порції та пошкоджені копії відхиляються', () => {
  const s = initialState();
  const meat = meatPortion('Куряче філе', 105);
  assert.throws(() => writeRecord(s, day, item(s, 'water'), { meat }));
  assert.throws(() => writeRecord(s, day, item(s), { meat }, 'skipped'));
  writeRecord(s, day, item(s), { meat });
  for (const bad of [{ name: '' }, { grams: -1 }, { grams: 106 }, { per100: 0 }, { per100: 101 }, { per100: '31' }]) {
    meal(s).meat = { ...meat, ...bad };
    assert.throws(() => readBackup(s));
  }
  meal(s).meat = meat;
  meal(s).value = 105;
  assert.throws(() => readBackup(s));
});
