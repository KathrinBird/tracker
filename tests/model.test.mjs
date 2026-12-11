import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialState,
  plan,
  writeRecord,
  recordAt,
  amount,
  fluid,
  cycleDay,
  editConfig,
  backfillCourse,
  revisionAt,
  timeline,
  chooseBlock,
  monthDays,
  addMonths,
  shift,
  zoned,
  mins,
  courseStatus,
} from '../public/js/model.js';
import { readBackup, exportCSV } from '../public/js/storage.js';
import { monthTable, regularity, metricSummary } from '../public/js/history.js';
const date = '2026-12-11',
  earlier = shift(date, -1),
  next = shift(date, 1);
function item(s, id, d = date) {
  const i = plan(s, d).items.find((x) => x.id === id);
  assert.ok(i, id);
  return i;
}
function confirm(s, ids, d = date) {
  editConfig(s, d, (c) => {
    for (const id of ids)
      Object.assign(
        c.courses.find((k) => k.id === id),
        { start: d, confirmed: true },
      );
  });
}
test('Утренний блок, переход вперёд и ручной возврат к незавершённому', () => {
  const s = initialState();
  assert.equal(chooseBlock(timeline(s, date), mins('07:45')).id, 'morning');
  writeRecord(s, date, item(s, 'tongue'), true);
  assert.equal(timeline(s, date)[0].left, 5);
  assert.equal(chooseBlock(timeline(s, date), mins('09:20')).id, 'breakfast');
  assert.equal(chooseBlock(timeline(s, date), mins('09:20'), 'morning').left, 5);
  for (const i of timeline(s, date)[0].rows) writeRecord(s, date, i, i.type === 'time' ? '07:45' : true);
  assert.equal(chooseBlock(timeline(s, date), mins('07:50')).id, 'breakfast');
  assert.equal(chooseBlock(timeline(s, date), mins('07:50'), null, false).id, 'morning');
});
test('Позднее пробуждение сдвигает еду, фактическое и плановое время перекрывают сдвиг', () => {
  const s = initialState();
  writeRecord(s, date, item(s, 'wake'), '10:00');
  let t = timeline(s, date);
  assert.equal(t.find((b) => b.id === 'breakfast').at, mins('11:30'));
  writeRecord(s, date, item(s, 'breakfast-time'), '12:10');
  t = timeline(s, date);
  assert.equal(t.find((b) => b.id === 'afterBreakfast').at, mins('13:40'));
  s.dayPlans[date] = { schedule: { lunch: '15:45' } };
  assert.equal(timeline(s, date).find((b) => b.id === 'beforeLunch').at, mins('15:15'));
});
test('Раздельные приёмы и питание в одном блоке; альтернативное время сохраняет один ID', () => {
  const s = initialState();
  confirm(s, ['omega-3', 'sbo-probiotic']);
  writeRecord(s, date, item(s, 'breakfast-omega-3'), true);
  const p = plan(s, date);
  assert.ok(p.items.some((i) => i.id === 'breakfast-grain' && i.category === 'breakfast'));
  assert.ok(p.items.some((i) => i.id === 'breakfast-omega-3' && i.category === 'breakfast'));
  assert.equal(recordAt(s, date, 'lunch-omega-3'), undefined);
  assert.equal(recordAt(s, date, 'dinner-omega-3'), undefined);
  s.dayPlans[date] = { moves: { 'beforeBreakfast-sbo-probiotic': 'alternateSleep' } };
  const moved = plan(s, date).items.filter((i) => i.courseId === 'sbo-probiotic');
  assert.equal(moved.length, 1);
  assert.equal(moved[0].category, 'alternateSleep');
  assert.equal(timeline(s, date).find((b) => b.id === 'alternateSleep').at, mins('22:00'));
});
test('Курсы с неизвестной датой, отсрочкой, паузой, завершением и неизвестным днём цикла', () => {
  const s = initialState();
  confirm(s, ['vitamin-e', 'omega-3']);
  assert.ok(!plan(s, date).items.some((i) => i.courseId === 'iodine' || i.courseId === 'vitamin-e'));
  s.cycles[earlier] = { day: null, start: true, note: '' };
  assert.equal(cycleDay(s, date), 2);
  s.cycles[date] = { day: 14, start: false, note: '' };
  assert.ok(plan(s, date).items.some((i) => i.courseId === 'vitamin-e'));
  assert.equal(cycleDay(s, next), 3);
  editConfig(s, next, (c) => {
    c.courses.find((k) => k.id === 'omega-3').paused = true;
  });
  assert.ok(!plan(s, next).items.some((i) => i.courseId === 'omega-3'));
  assert.ok(plan(s, date).items.some((i) => i.courseId === 'omega-3'));
  const omega = revisionAt(s, date).config.courses.find((c) => c.id === 'omega-3');
  assert.equal(courseStatus(s, omega, addMonths(date, 3)), 'inactive');
  const denom = regularity(s, [earlier, date, next]).find((e) => e.item.id === 'breakfast-omega-3');
  assert.equal(denom.expected, 1);
});
test('Исторические значения и дозировка, ноль, статус пропуска и неприменимость', () => {
  const s = initialState();
  confirm(s, ['d3-k2']);
  writeRecord(s, date, item(s, 'breakfast-d3-k2'), true);
  editConfig(s, next, (c) => {
    c.courses
      .find((k) => k.id === 'd3-k2')
      .doseChanges.push({ date: next, intakeId: 'breakfast-d3-k2', dose: '3 краплі' });
  });
  assert.equal(item(s, 'breakfast-d3-k2', next).dose, '3 краплі');
  assert.equal(recordAt(s, date, 'breakfast-d3-k2').snapshot.dose, '5 крапель');
  writeRecord(s, date, item(s, 'water'), 0);
  writeRecord(s, date, item(s, 'caffeine'), null, 'na');
  writeRecord(s, date, item(s, 'floss'), null, 'skipped');
  assert.equal(amount(s, date, 'water'), 0);
  assert.equal(amount(s, earlier, 'water'), null);
  editConfig(s, next, (c) => {
    c.items.find((i) => i.id === 'floss').archived = true;
  });
  assert.equal(recordAt(s, date, 'floss').status, 'skipped');
  assert.ok(!plan(s, next).items.some((i) => i.id === 'floss'));
});
test('Вода и чай суммируются один раз и история размера чашки сохраняется', () => {
  const s = initialState();
  for (const n of [150, 250, 500])
    writeRecord(s, date, item(s, 'water'), (amount(s, date, 'water') || 0) + n);
  writeRecord(s, date, { ...item(s, 'tea'), cupMl: 200 }, 2);
  s.settings.teaMl = 400;
  assert.equal(fluid(s, date), 1300);
  assert.deepEqual(metricSummary(s, [earlier, date, next], 'water'), {
    values: [null, 1300, null],
    n: 1,
    mean: 1300,
  });
});
test('Месячная таблица, февраль и локальные даты при смене часового пояса', () => {
  const s = initialState();
  assert.equal(monthDays('2024-02-01'), 29);
  assert.equal(monthDays('2025-02-01'), 28);
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29');
  assert.equal(shift('2025-03-01', -1), '2025-02-28');
  writeRecord(s, earlier, item(s, 'breakfast-grain', earlier), 62);
  assert.ok(monthTable(s, '2026-12-01', 'food').includes('>62</button>'));
  const instant = new Date('2026-06-30T23:30:00Z');
  assert.equal(zoned('Europe/Lisbon', instant).date, '2026-07-01');
  assert.equal(zoned('America/New_York', instant).date, '2026-06-30');
  writeRecord(s, date, item(s, 'sleep'), '00:35', 'done', next);
  assert.equal(recordAt(s, date, 'sleep').eventDate, next);
  assert.equal(amount(s, next, 'sleep'), null);
  assert.equal(metricSummary(s, [date], 'sleep').mean, 1475);
});
test('Импорт строго проверяется; миграция, JSON/CSV сохраняют историю, исходник неизменён', () => {
  const s = initialState();
  writeRecord(s, date, item(s, 'day-note'), 'Нотатка, "вечір"\nдва рядки');
  s.cycles[date] = { day: 4, start: false, note: 'Нотатка циклу' };
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(s))), s);
  assert.ok(exportCSV(s).includes('"Нотатка, ""вечір""\nдва рядки"'));
  assert.ok(exportCSV(s).includes('Нотатка циклу'));
  const old = structuredClone(s);
  old.schema = 1;
  delete old.settings.teaMl;
  assert.equal(readBackup(old).settings.teaMl, 250);
  assert.equal(old.schema, 1);
  const invalid = structuredClone(s);
  invalid.records[date]['day-note'].date = '2026-02-30';
  assert.throws(() => readBackup(invalid));
  assert.throws(() => readBackup({ ...s, schema: 999 }));
});
test('Частота по дням недели, недельной квоте, датам, периоду и дню цикла', () => {
  const s = initialState(),
    monday = '2026-12-07';
  function rule(r) {
    editConfig(s, monday, (c) => {
      c.items.find((i) => i.id === 'floss').rule = r;
    });
  }
  const has = (d) => plan(s, d).items.some((i) => i.id === 'floss');
  rule({ kind: 'weekdays', days: [0, 2] });
  assert.ok(has(monday));
  assert.ok(!has(shift(monday, 1)));
  rule({ kind: 'dates', dates: [date] });
  assert.ok(!has(monday));
  assert.ok(has(date));
  rule({ kind: 'weekly', count: 1 });
  writeRecord(s, monday, item(s, 'floss', monday), true);
  assert.ok(!has(shift(monday, 1)));
  assert.equal(regularity(s, [monday, shift(monday, 1)]).find((x) => x.item.id === 'floss').expected, 1);
  rule({ kind: 'cycle', min: 5, max: 7 });
  assert.ok(!has(date));
  s.cycles[date] = { day: 6 };
  assert.ok(has(date));
  editConfig(s, date, (c) =>
    Object.assign(
      c.items.find((i) => i.id === 'floss'),
      { start: next, end: shift(next, 2), rule: { kind: 'period' } },
    ),
  );
  assert.ok(!has(date));
  assert.ok(has(next));
  assert.ok(!has(shift(next, 3)));
});
test('Специальные показатели сохраняют смену типа поля без нарушения расписания и отчётов', () => {
  const s = initialState();
  editConfig(s, date, (c) => {
    c.items.find((i) => i.id === 'wake').type = 'check';
    c.items.find((i) => i.id === 'tea').type = 'text';
  });
  writeRecord(s, date, item(s, 'wake'), true);
  writeRecord(s, date, item(s, 'tea'), 'М’ята');
  assert.equal(timeline(s, date)[0].at, mins('07:30'));
  assert.equal(fluid(s, date), null);
  assert.throws(() => writeRecord(s, date, item(s, 'wake'), '06:00'));
  const before = revisionAt(s, date).version;
  editConfig(s, date, (c) => {
    c.items.find((i) => i.id === 'wake').name = 'Ранкова відмітка';
  });
  assert.ok(s.revisions.some((r) => r.version === before));
  assert.equal(readBackup(s).records[date].wake.version, before);
});

test('Явное внесение курса задним числом сохраняет остальные исторические настройки и отметки', () => {
  const state = initialState();
  const start = shift(date, -6);
  writeRecord(state, earlier, item(state, 'water', earlier), 250);
  editConfig(state, earlier, (config) => {
    config.schedule.lunch = '15:30';
  });
  editConfig(state, date, (config) => {
    Object.assign(
      config.courses.find((course) => course.id === 'omega-3'),
      { start, confirmed: true },
    );
  });
  assert.ok(!plan(state, earlier).items.some((i) => i.courseId === 'omega-3'));
  backfillCourse(state, 'omega-3', date);
  assert.equal(plan(state, start).items.filter((i) => i.courseId === 'omega-3').length, 3);
  assert.equal(plan(state, earlier).items.filter((i) => i.courseId === 'omega-3').length, 3);
  assert.equal(plan(state, earlier).config.schedule.lunch, '15:30');
  assert.equal(amount(state, earlier, 'water'), 250);
  assert.ok(!recordAt(state, earlier, 'dinner-omega-3'));
  assert.ok(!plan(state, shift(start, -1)).items.some((i) => i.courseId === 'omega-3'));
  readBackup(state);
});

test('Конфликт относительных интервалов не сдвигает фактический обед', () => {
  const state = initialState();
  confirm(state, ['methylguard', 'colostrum-collagen']);
  writeRecord(state, date, item(state, 'breakfast-time'), '12:00');
  writeRecord(state, date, item(state, 'lunch-time'), '13:00');
  const blocks = timeline(state, date);
  assert.equal(blocks.find((block) => block.id === 'lunch').at, mins('13:00'));
  assert.ok(blocks.find((block) => block.id === 'between').conflict);
  assert.ok(blocks.find((block) => block.id === 'afterBreakfast').conflict);
  assert.equal(chooseBlock(blocks, mins('13:35')).id, 'lunch');
  assert.equal(chooseBlock(blocks, mins('13:35'), 'between').id, 'between');
});
