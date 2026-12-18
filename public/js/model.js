import { seedConfig } from './seed.js';
import { grainInfo } from './grains.js';
import { proteinGrams } from './protein.js';
export const SCHEMA = 2;
export const statuses = ['done', 'skipped', 'na'];
export const mealIds = ['breakfast', 'lunch', 'dinner'];
export const canMarkMeal = (item) =>
  item.group === 'food' && item.type === 'number' && mealIds.includes(item.category);
export const isGrain = (item) => canMarkMeal(item) && item.id === item.category + '-grain';
export const isMealProtein = (item) => canMarkMeal(item) && item.id === item.category + '-protein';
export const isLegacyCarbs = (item) => item.mealExtra === true && canMarkMeal(item) &&
  item.id === item.category + '-carbs';
// Before a choice was offered, the field explicitly described dry weight.
export const grainBasis = (record) => record?.grainBasis ?? 'dry';
export const grainLabel = (record) => grainBasis(record) === 'cooked' ? 'Готові' : 'Сухі';
export const itemName = (item) => isGrain(item) && item.name === 'Крупа в сухому вигляді' ? 'Крупи' : item.name;
export const present = Symbol('meal without quantity');
export const defaultSettings = {
  zone: 'Europe/Lisbon',
  autoNext: true,
  hideDone: true,
  macros: true,
  lastBackup: '',
  teaMl: 250,
};
export function initialState() {
  return {
    schema: SCHEMA,
    settings: {
      ...defaultSettings,
    },
    records: {},
    cycles: {},
    dayPlans: {},
    revisions: [
      {
        effective: '0001-01-01',
        version: 1,
        config: seedConfig(),
      },
    ],
  };
}
// UTC is only a coordinate system for calendar arithmetic. Event dates use the chosen zone.
function calendarDate(d) {
  return new Date(d + 'T12:00:00Z');
}
export function dateKey(d) {
  return d.toISOString().slice(0, 10);
}
export function validDate(day) {
  return (
    typeof day === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(+calendarDate(day)) &&
    dateKey(calendarDate(day)) === day
  );
}
export function shift(day, n) {
  const v = calendarDate(day);
  v.setUTCDate(v.getUTCDate() + n);
  return dateKey(v);
}
export function distance(a, b) {
  return Math.round((calendarDate(b) - calendarDate(a)) / 86400000);
}
export function weekday(day) {
  return (calendarDate(day).getUTCDay() + 6) % 7;
}
export function monthDays(day) {
  const last = calendarDate(day.slice(0, 7) + '-01');
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return last.getUTCDate();
}
export function monthShift(day, n) {
  const v = calendarDate(day.slice(0, 7) + '-01');
  v.setUTCMonth(v.getUTCMonth() + n);
  return dateKey(v);
}
export function addMonths(day, n) {
  const first = monthShift(day, n);
  return first.slice(0, 8) + String(Math.min(Number(day.slice(-2)), monthDays(first))).padStart(2, '0');
}
export function zoned(zone, instant = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(instant)
      .map((x) => [x.type, x.value]),
  );
  return {
    date: p.year + '-' + p.month + '-' + p.day,
    time: p.hour + ':' + p.minute,
  };
}
export function formatDate(day, options) {
  return new Intl.DateTimeFormat('uk-UA', {
    timeZone: 'UTC',
    ...options,
  }).format(calendarDate(day));
}
export const timeOK = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export function validValue(item, value) {
  switch (item.type) {
    case 'check':
      return value === true;
    case 'number':
      return Number.isFinite(value) && value >= 0;
    case 'counter':
      return Number.isInteger(value) && value >= 0;
    case 'time':
      return timeOK(value);
    case 'text':
      return typeof value === 'string';
    case 'select':
      return item.options?.includes(value) === true;
    default:
      return false;
  }
}
export const mins = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export function clock(n) {
  n = ((n % 1440) + 1440) % 1440;
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
export function revisionAt(journal, day) {
  return journal.revisions.findLast((r) => r.effective <= day) || journal.revisions[0];
}
export function editConfig(journal, day, change) {
  const base = revisionAt(journal, day);
  const config = structuredClone(base.config);
  change(config);
  const version = Math.max(...journal.revisions.map((r) => r.version)) + 1;
  journal.revisions.push({
    effective: day,
    version,
    config,
  });
  journal.revisions.sort((a, b) => a.effective.localeCompare(b.effective));
}
// Extend a course into historical plans only on an explicit request.
// Retain each day's other settings and all recorded intake snapshots.
export function backfillCourse(journal, courseId, today) {
  const current = revisionAt(journal, today).config;
  const course = current.courses.find((item) => item.id === courseId);
  if (!course?.confirmed || course.paused || !course.start || course.start >= today) return;
  const intakes = current.items.filter((item) => item.courseId === courseId && !item.archived);
  const dates = new Set([
    course.start,
    ...journal.revisions
      .map((revision) => revision.effective)
      .filter((day) => day > course.start && day < today),
  ]);
  for (const day of [...dates].sort()) {
    const historical = revisionAt(journal, day).config;
    const pastCourse = historical.courses.find((item) => item.id === courseId);
    if (course.protocolId && historical.protocolId !== course.protocolId) continue;
    const missing = intakes.filter((i) => !historical.items.some((old) => old.id === i.id));
    if (pastCourse?.confirmed && !missing.length) continue;
    editConfig(journal, day, (config) => {
      if (!pastCourse) config.courses.push(structuredClone(course));
      else if (!pastCourse.confirmed)
        Object.assign(config.courses.find((item) => item.id === courseId), structuredClone(course));
      for (const intake of missing) {
        if (!config.categories.some((c) => c.id === intake.category)) {
          const category = current.categories.find((c) => c.id === intake.category);
          config.categories.push(structuredClone(category));
        }
        config.items.push(structuredClone(intake));
      }
    });
  }
}
export function cycleDay(journal, day) {
  if (journal.cycles[day]?.day != null) return journal.cycles[day].day;
  const start = Object.keys(journal.cycles)
    .filter((k) => k <= day && journal.cycles[k].start)
    .sort()
    .at(-1);
  return start ? distance(start, day) + 1 : null;
}
export function courseStatus(journal, course, day, item) {
  if (!course) return 'active';
  if (!course.confirmed || !course.start) return 'unconfirmed';
  if (day < course.start || (course.end && day > course.end) || course.paused) return 'inactive';
  if (!course.end && course.months > 0 && !course.continuous && day >= addMonths(course.start, course.months))
    return 'inactive';
  if (course.cycles) {
    const starts = Object.keys(journal.cycles).filter(
      (k) => k > course.start && k <= day && journal.cycles[k].start,
    );
    if (starts.length >= course.cycles) return 'inactive';
  }
  if (item?.cycleMin && (cycleDay(journal, day) ?? 0) < item.cycleMin)
    return cycleDay(journal, day) == null ? 'unconfirmed' : 'inactive';
  return 'active';
}
export function scheduled(journal, item, day) {
  if (item.archived || (item.start && day < item.start) || (item.end && day > item.end)) return false;
  const r = item.rule;
  if (!r) return true;
  if (r.kind === 'weekdays') return r.days.includes(weekday(day));
  if (r.kind === 'dates') return r.dates.includes(day);
  if (r.kind === 'cycle') {
    const n = cycleDay(journal, day);
    return n != null && n >= r.min && n <= r.max;
  }
  if (r.kind === 'weekly') {
    const start = shift(day, -weekday(day));
    let count = 0;
    for (let k = start; k < day; k = shift(k, 1))
      if (journal.records[k]?.[item.id]?.status === 'done') count++;
    return count < r.count;
  }
  return true;
}
export const recordAt = (s, d, id) => s.records[d]?.[id];
// An explicit start on a new standalone item can precede its creation. Use only
// its initial definition, never today's whole configuration, for that gap.
const earlyItems = new WeakMap();
function datedAdditions(revisions) {
  const cached = earlyItems.get(revisions);
  if (cached?.length === revisions.length) return cached.items;
  const seen = new Set(), items = [];
  for (const [index, { effective, config }] of revisions.entries()) {
    if (revisions[index + 1]?.effective === effective) continue;
    for (const item of config.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      if (item.courseId || !item.start || item.start >= effective) continue;
      const categoryName = config.categories.find((c) => c.id === item.category)?.name;
      items.push({ effective, item: { ...item, categoryName } });
    }
  }
  earlyItems.set(revisions, { length: revisions.length, items });
  return items;
}

// Optional components are also available for journals created before this feature.
// They never add required steps or mutate a stored protocol.
function mealComponents(rows) {
  for (const category of mealIds) {
    const food = [...rows.values()].filter((i) => i.category === category && i.group === 'food');
    if (!food.length) continue;
    const id = category + '-fiber';
    if (rows.has(id) || food.some((i) => i.name.trim().toLowerCase() === 'клітковина')) continue;
    rows.set(id, { id, category, group: 'food', name: 'Клітковина', type: 'number', unit: 'г', mealExtra: true });
  }
}
export function doseChange(course, item, day) {
  return course?.doseChanges
    ?.filter((x) => x.date <= day && (!x.intakeId || x.intakeId === item.id))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
}
export function plan(journal, day) {
  const rev = revisionAt(journal, day),
    c = rev.config;
  const courses = new Map(c.courses.map((x) => [x.id, x]));
  const rows = new Map();
  const additions = datedAdditions(journal.revisions)
    .filter((x) => day < x.effective && x.item.start <= day)
    .map((x) => x.item);
  for (const item of [...c.items, ...additions]) {
    if (item.protocolId && item.protocolId !== c.protocolId) continue;
    if (item.category === 'macros' && !journal.settings.macros) continue;
    if (!scheduled(journal, item, day)) continue;
    const course = courses.get(item.courseId);
    if (courseStatus(journal, course, day, item) !== 'active') continue;
    const change = doseChange(course, item, day);
    if (change) {
      const adjusted = { ...item, dose: change.dose };
      // A new portion invalidates the previous elemental amount.
      if (change.magnesiumMg == null) delete adjusted.magnesiumMg;
      else adjusted.magnesiumMg = change.magnesiumMg;
      rows.set(item.id, adjusted);
    } else rows.set(item.id, item);
  }
  mealComponents(rows);
  for (const [id, category] of Object.entries(journal.dayPlans?.[day]?.moves || {})) {
    if (rows.has(id))
      rows.set(id, {
        ...rows.get(id),
        category,
      });
  }
  for (const rec of Object.values(journal.records[day] || {})) {
    // Keep retired optional entries in history and exports, outside the daily checklist.
    if (isLegacyCarbs(rec.snapshot)) continue;
    if (rec.snapshot.category !== 'macros' || journal.settings.macros) rows.set(rec.itemId, rec.snapshot);
  }
  for (const category of mealIds) {
    const item = rows.get(category + '-grain');
    if (item && itemName(item) !== item.name) rows.set(item.id, { ...item, name: itemName(item) });
  }
  const categories = [...c.categories];
  if (
    [...rows.values()].some((i) => i.category === 'alternateSleep') &&
    !categories.some((c) => c.id === 'alternateSleep')
  ) {
    const pos = categories.findIndex((c) => c.id === 'bed');
    categories.splice(pos < 0 ? categories.length : pos, 0, {
      id: 'alternateSleep',
      name: 'За годину до сну',
      short: 'До сну',
      anchor: 'sleep',
      offset: -60,
      chronological: true,
    });
  }
  for (const item of rows.values()) {
    if (!categories.some((x) => x.id === item.category))
      categories.push({
        id: item.category,
        name: item.categoryName || item.category,
        chronological: false,
      });
  }
  return {
    config: c,
    version: rev.version,
    items: [...rows.values()],
    categories,
  };
}
export function writeRecord(journal, day, item, value, status = 'done', eventDate = day, basis, grainName) {
  // Keep the numeric value in grams of protein for existing totals and backups.
  const meat = isMealProtein(item) && value?.meat;
  if (meat) value = proteinGrams(meat);
  const unmeasured = value === present;
  if (
    !validDate(day) ||
    !validDate(eventDate) ||
    !statuses.includes(status) ||
    (basis !== undefined && (!isGrain(item) || !['dry', 'cooked'].includes(basis))) ||
    (grainName !== undefined && !isGrain(item)) ||
    (value !== null && (status !== 'done' || !(unmeasured ? canMarkMeal(item) : validValue(item, value))))
  ) {
    throw Error('Значення не відповідає типу поля. Відкрийте пункт ще раз.');
  }
  const previous = recordAt(journal, day, item.id);
  if (value === null && status === 'done') {
    if (journal.records[day]) {
      delete journal.records[day][item.id];
      if (!Object.keys(journal.records[day]).length) delete journal.records[day];
    }
    return;
  }
  const now = new Date().toISOString();
  const rev = revisionAt(journal, day);
  const snapshot = previous?.snapshot ?? {
    ...structuredClone(item),
    categoryName:
      rev.config.categories.find((c) => c.id === item.category)?.name ||
      item.categoryName || (item.category === 'alternateSleep' ? 'За годину до сну' : item.category),
  };
  const local = zoned(journal.settings.zone);
  const eventTime =
    item.type === 'time' ? value : previous?.actualTime || (day === local.date ? local.time : null);
  const grain = isGrain(item) && status === 'done' ? grainInfo(grainName, previous?.grain) : null;
  (journal.records[day] ??= {})[item.id] = {
    date: day,
    itemId: item.id,
    value: unmeasured ? null : value,
    ...(isGrain(item) && status === 'done' ? { grainBasis: basis ?? grainBasis(previous) } : {}),
    ...(grain ? { grain } : {}),
    ...(meat ? { meat: { ...meat } } : {}),
    ...(unmeasured ? { unmeasured: true } : {}),
    status,
    snapshot,
    version: previous?.version ?? rev.version,
    created: previous?.created || now,
    updated: now,
    eventDate,
    zone: journal.settings.zone,
    actualTime: status === 'done' ? eventTime : null,
  };
}
export function amount(journal, day, id) {
  const r = recordAt(journal, day, id);
  return r?.status === 'done' ? r.value : null;
}
export function mealProtein(journal, day) {
  const grams = mealIds.map((id) => recordAt(journal, day, id + '-protein'))
    .filter((r) => r?.status === 'done' && isMealProtein(r.snapshot) && Number.isFinite(r.value))
    .map((r) => r.value);
  return { count: grams.length, total: grams.length ? grams.reduce((sum, n) => sum + n, 0) : null };
}
export function fluid(journal, day) {
  const waterValue = amount(journal, day, 'water'),
    teaValue = amount(journal, day, 'tea');
  const water = Number.isFinite(waterValue) ? waterValue : null;
  const tea = Number.isFinite(teaValue) ? teaValue : null;
  if (water == null && tea == null) return null;
  const cup = recordAt(journal, day, 'tea')?.snapshot.cupMl ?? journal.settings.teaMl;
  return (water ?? 0) + (tea ?? 0) * cup;
}
export function timeline(journal, day, p = plan(journal, day)) {
  const times = {};
  const anchors = ['wake', 'breakfast', 'lunch', 'dinner', 'sleep'];
  let delay = 0,
    prior = -1;
  for (const key of anchors) {
    const id = key === 'wake' || key === 'sleep' ? key : key + '-time';
    const override = journal.dayPlans?.[day]?.schedule?.[key];
    const planned = mins(override || p.config.schedule[key]);
    const value = amount(journal, day, id);
    const actual = timeOK(value) ? value : null;
    let minutes = actual ? mins(actual) : planned + (override ? 0 : delay);
    if (
      key === 'sleep' &&
      (recordAt(journal, day, id)?.eventDate > day || (!actual && minutes < times.dinner))
    )
      minutes += 1440;
    if (actual || override) delay = minutes - mins(p.config.schedule[key]);
    times[key] = actual || override ? minutes : Math.max(prior, minutes);
    prior = times[key];
  }
  return p.categories
    .filter((c) => c.chronological)
    .map((c) => {
      const rows = p.items.filter((i) => i.category === c.id);
      const at = (times[c.anchor] ?? times.wake) + Number(c.offset || 0);
      const anchorIndex = anchors.indexOf(c.anchor);
      const before = times[anchors[anchorIndex - 1]],
        after = times[anchors[anchorIndex + 1]];
      const conflict =
        (c.offset < 0 && at < before) ||
        (c.offset > 0 && at >= after) ||
        (c.minBeforeNext > 0 && at + c.minBeforeNext > after);
      return {
        ...c,
        at,
        conflict,
        rows,
        left: rows.filter((i) => !i.mealExtra && !recordAt(journal, day, i.id)).length,
      };
    });
}
export function chooseBlock(blocks, time, manual, autoNext = true) {
  const has = blocks.filter((b) => b.rows.length);
  const chosen = has.find((b) => b.id === manual);
  if (chosen) return chosen;
  const eligible = has.filter((block) => !block.conflict);
  const byTime = [...eligible].sort((a, b) => a.at - b.at);
  const current = byTime.findLast((block) => block.at <= time) || byTime[0] || has[0];
  if (!current || current.left || !autoNext) return current;
  return has.slice(has.indexOf(current) + 1).find((b) => b.left && !b.conflict) || current;
}
