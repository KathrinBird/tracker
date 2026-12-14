import { magnesiumSummary } from './magnesium.js';
import { plan, recordAt, weekday, shift, distance, addMonths, monthShift, mins, timeOK, fluid, mealIds, isLegacyCarbs } from './model.js';

const isHabit = (item) => item.group === 'habit' && item.type === 'check';
export function regularity(journal, dates, include = (i) => ['supplement', 'habit'].includes(i.group)) {
  const entries = new Map();
  for (const d of dates) {
    for (const i of plan(journal, d).items) {
      if (!include(i)) continue;
      const r = recordAt(journal, d, i.id);
      if (r?.status === 'na') continue;
      if (!entries.has(i.id))
        entries.set(i.id, {
          item: i,
          count: 0,
          expected: 0,
          weeks: new Map(),
        });
      const v = entries.get(i.id);
      if (r?.status === 'done') v.count++;
      if (i.rule?.kind === 'weekly') {
        const wk = shift(d, -weekday(d)),
          quota = v.weeks.get(wk) || 0;
        if (quota >= i.rule.count) continue;
        v.weeks.set(wk, quota + 1);
      }
      v.expected++;
    }
  }
  return [...entries.values()];
}

const seasons = { 12: 'Зима', 3: 'Весна', 6: 'Літо', 9: 'Осінь' };
export function recapRange(period, date, today, from, to) {
  if (period === 'custom') {
    const end = to > today ? today : to;
    const length = Math.max(0, distance(from, end) + 1);
    return {
      start: from, end, title: 'Мій період',
      priorStart: shift(from, -length), priorEnd: shift(from, -1),
    };
  }
  const year = period === 'year', step = year ? 12 : 3;
  const start = year ? date.slice(0, 4) + '-01-01' : monthShift(date, -(Number(date.slice(5, 7)) % 3));
  const month = Number(start.slice(5, 7));
  const next = monthShift(start, step), priorStart = monthShift(start, -step);
  const title = year ? start.slice(0, 4) + ' рік' :
    seasons[month] + ' ' + start.slice(0, 4) + (month === 12 ? '–' + next.slice(2, 4) : '');
  const end = next > today ? today : shift(next, -1);
  // Compare a season in progress with the same number of elapsed days.
  const priorEnd = shift(next, -1) <= today ? shift(start, -1) :
    year ? addMonths(end, -12) : shift(priorStart, Math.min(distance(start, end), distance(priorStart, start) - 1));
  return { start, end, priorStart, priorEnd, next, title };
}

function grams(record) {
  const { type, unit = '', dose = '' } = record.snapshot;
  const doseText = /^\s*\d+(?:[.,]\d+)?\s*$/.test(dose) ? dose + ' ' + unit : dose;
  const text = type === 'number' ? record.value + ' ' + unit : type === 'check' ? doseText : '';
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*(г|g|мг|mg|мкг|mcg|µg|μg)\s*$/iu.exec(text);
  if (!match) return null;
  const scale = /^(мг|mg)$/i.test(match[2]) ? 1000 : /^(г|g)$/i.test(match[2]) ? 1 : 1000000;
  const value = Number(match[1].replace(',', '.')) / scale;
  return Number.isFinite(value) ? value : null;
}

function recordIntake(products, record) {
  const item = record.snapshot;
  const key = item.courseId || item.id;
  const product = products.get(key) || { name: item.name, count: 0, grams: 0, weighed: 0 };
  product.count++;
  const weight = grams(record);
  if (weight !== null) {
    product.grams += weight;
    product.weighed++;
  }
  products.set(key, product);
}

export function bedtimeMinutes(record) {
  if (record?.status !== 'done' || record.snapshot.type !== 'time' || !timeOK(record.value)) return null;
  const minutes = mins(record.value);
  // Use noon as the boundary for evening averages, including older entries without a date shift.
  return minutes + (record.eventDate > record.date || minutes < 720 ? 1440 : 0);
}
const meanTime = (times) =>
  times.length ? Math.round(times.reduce((total, t) => total + t, 0) / times.length) : null;

function collect(journal, start, end) {
  const days = Object.keys(journal.records)
    .filter((d) => d >= start && d <= end && Object.keys(journal.records[d]).length).sort();
  const habits = new Map(), areas = new Map(), products = new Map();
  const meals = { protein: 0, fiber: 0, grain: 0 };
  const sleep = [];
  let total = 0, habitCount = 0, drink = 0, drinks = 0, unmeasured = 0;
  for (const day of days) {
    const volume = fluid(journal, day);
    if (volume !== null) {
      drink += volume;
      drinks++;
    }
    const grains = new Set();
    for (const record of Object.values(journal.records[day])) {
      if (record.status !== 'done') continue;
      total++;
      const { snapshot: item, value, itemId: id } = record;
      if (id === 'sleep') {
        const time = bedtimeMinutes(record);
        if (time !== null) sleep.push(time);
      }
      if (item.group === 'supplement') recordIntake(products, record);
      if (item.group === 'food' && mealIds.includes(item.category)) {
        if (record.unmeasured) unmeasured++;
        if (record.unmeasured || value > 0) {
          if (id === item.category + '-grain' || isLegacyCarbs(item)) grains.add(item.category);
          for (const key of ['protein', 'fiber'])
            if (id === item.category + '-' + key) meals[key]++;
        }
      }
      if (!isHabit(item)) continue;
      const h = habits.get(id) || { id, name: item.name, count: 0, run: 0, best: 0 };
      h.name = item.name;
      h.run = h.last === shift(day, -1) ? h.run + 1 : 1;
      h.last = day;
      if (h.run > h.best) {
        h.best = h.run;
        h.until = day;
        h.since = shift(day, 1 - h.run);
      }
      h.count++;
      habits.set(id, h);
      const area = areas.get(item.category) || { id: item.category, name: item.categoryName || item.category, count: 0 };
      area.count++;
      areas.set(item.category, area);
      habitCount++;
    }
    meals.grain += grains.size;
  }

  // A blank diary day is not evidence that the planned habit was skipped.
  for (const { item, expected } of regularity(journal, days, isHabit)) {
    const h = habits.get(item.id) || { id: item.id, name: item.name, count: 0, best: 0 };
    h.expected = expected;
    h.rate = Math.round(100 * h.count / expected);
    habits.set(item.id, h);
  }
  const byCount = (a, b) => b.count - a.count;
  return {
    days: days.length, total, habits, habitCount, nights: sleep.length, sleep, bedtime: meanTime(sleep),
    areas: [...areas.values()].sort(byCount), products: [...products.values()].sort(byCount),
    drink, drinks, meals, unmeasured, magnesium: magnesiumSummary(journal, days),
  };
}

export function recapData(journal, range) {
  const now = collect(journal, range.start, range.end);
  const before = collect(journal, range.priorStart, range.priorEnd);
  const habits = [];
  for (const h of now.habits.values()) {
    const old = before.habits.get(h.id);
    if (!old?.count && !h.count) continue;
    habits.push({
      ...h, old,
      delta: old?.expected && h.expected ? h.rate - old.rate : null,
      fresh: before.days > 0 && !old?.count && h.count > 0,
    });
  }
  habits.sort((a, b) => b.count - a.count || b.best - a.best);
  const longest = habits.filter((h) => h.best).sort((a, b) => b.best - a.best)[0];
  const growth = habits.filter((h) => h.delta > 0 && h.old.count && h.expected >= 3 && h.old.expected >= 3)
    .sort((a, b) => b.delta - a.delta)[0];
  const fresh = habits.filter((h) => h.fresh);
  let sleepTrend = null;
  if (now.nights && before.nights) {
    sleepTrend = { first: before.bedtime, last: now.bedtime };
  } else if (now.nights >= 4) {
    const sample = Math.min(7, Math.floor(now.nights / 2));
    sleepTrend = { sample, first: meanTime(now.sleep.slice(0, sample)), last: meanTime(now.sleep.slice(-sample)) };
  }
  const sleepChange = sleepTrend ? sleepTrend.last - sleepTrend.first : null;
  return { now, before, habits, longest, growth, fresh, sleepTrend, sleepChange };
}

// Show an invitation in the diary at the turn of a season and in December.
export function invitations(journal, today) {
  const month = Number(today.slice(5, 7));
  const entries = [];
  const add = (period, date) => {
    const range = recapRange(period, date, today);
    if (Object.keys(journal.records).some((d) => d >= range.start && d <= range.end && Object.keys(journal.records[d]).length))
      entries.push({ period, date, title: range.title });
  };
  if (month === 12 || month === 1) add('year', month === 12 ? today : monthShift(today, -1));
  if (month % 3 === 0) add('season', monthShift(today, -1));
  return entries;
}
