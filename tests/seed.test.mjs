import assert from 'node:assert/strict';
import test from 'node:test';
import { seedConfig } from '../public/js/seed.js';

test('Протокол 1 містить 34 незалежні прийоми 21 добавки у восьми блоках', () => {
  const { items, courses } = seedConfig();
  const intakes = items.filter((item) => item.group === 'supplement');
  assert.equal(intakes.length, 34);
  assert.equal(new Set(intakes.map((item) => item.courseId)).size, 21);
  assert.equal(new Set(intakes.map((item) => item.category)).size, 8);
  assert.equal(new Set(items.map((item) => item.id)).size, items.length);
  for (const intake of items.filter((item) => item.courseId)) {
    assert.ok(courses.some((course) => course.id === intake.courseId));
  }
  assert.equal(intakes.filter((item) => item.courseId === 'omega-3').length, 3);
  assert.equal(intakes.filter((item) => item.courseId === 'sbo-probiotic').length, 1);
  assert.ok(courses.every((course) => !course.confirmed && !course.start && !course.end));
  assert.equal(intakes.find((item) => item.courseId === 'vitamin-e').cycleMin, 14);
  assert.equal(intakes.find((item) => item.courseId === 'vitamin-a').type, 'number');
});

test('Початкова конфігурація незалежна від змін іншої копії', () => {
  const a = seedConfig();
  const b = seedConfig();
  a.courses[0].doseChanges.push({ date: '2026-01-03', dose: '2 капсули' });
  a.items[0].name = 'Нова назва';
  assert.equal(b.courses[0].doseChanges.length, 0);
  assert.equal(b.items[0].name, 'Час пробудження');
  for (const item of b.items) {
    assert.ok(b.categories.some((category) => category.id === item.category));
  }
});
