import { editConfig, plan, recordAt, revisionAt, validDate, weekday, writeRecord } from './model.js';

export const threonate = 'Magnesium L-Threonate';
// Label values for the optional Magnesium Advanced template, per serving.
export const threonateServing = { dose: '3 капсули', magnesiumMg: 145 };
export const citrateServing = { dose: '1 капсула', magnesiumMg: 150 };
export const isMagnesium = (item) =>
  item.group === 'supplement' && /magnesium|магні[йю]|магний|magtein|^mg\b/iu.test(item.name);
export const isThreonate = (item) =>
  isMagnesium(item) && /threonate|треонат|magtein/iu.test(item.name);
export const isCitrate = (item) => isMagnesium(item) && /citrate|цитрат/iu.test(item.name);

export function readMg(raw) {
  const text = String(raw ?? '').trim().replace(',', '.');
  if (!text) return undefined;
  const n = Number(text);
  if (!/^\d+(?:\.\d+)?$/.test(text) || !Number.isFinite(n) || n <= 0)
    throw Error('Вкажіть кількість магнію в мг або залиште поле порожнім.');
  return n;
}
export function withMg(item, mg) {
  const updated = { ...item };
  if (mg == null) delete updated.magnesiumMg;
  else updated.magnesiumMg = mg;
  return updated;
}

function pastPortion(value, item) {
  if (value === 'same') return item;
  if (value === 'unknown') return withMg({ ...item, dose: '' });
  if (value === '1' || value === '2') {
    if (item.dose !== threonateServing.dose || item.magnesiumMg !== threonateServing.magnesiumMg)
      throw Error('Для іншої етикетки оберіть відповідну порцію.');
    return withMg({ ...item, dose: value === '1' ? '1 капсула' : '2 капсули' },
      threonateServing.magnesiumMg * Number(value) / 3);
  }
  throw Error('Оберіть порцію для відмічених днів.');
}

// Elemental magnesium per entire serving is independent of compound weight and capsule count.
export const recordedMg = (r) => r.status === 'done' && isMagnesium(r.snapshot)
  ? r.magnesiumMg ?? r.snapshot.magnesiumMg : undefined;

export function magnesiumDay(journal, day) {
  let count = 0, known = 0, mg = 0;
  for (const r of Object.values(journal.records[day] || {})) {
    if (r.status !== 'done' || !isMagnesium(r.snapshot) || r.value === 0) continue;
    count++;
    const amount = recordedMg(r);
    if (amount != null) {
      known++;
      mg += amount;
    }
  }
  return { count, known, mg: known ? mg : null };
}

export function magnesiumSummary(journal, dates) {
  let days = 0, count = 0, known = 0, mg = 0;
  for (const d of dates) {
    const daily = magnesiumDay(journal, d);
    if (daily.count) days++;
    count += daily.count;
    known += daily.known;
    mg += daily.mg ?? 0;
  }
  return { days, count, known, mg: known ? mg : null };
}

export function magnesiumItems(config) {
  return config.items.filter((i) => !i.archived && isMagnesium(i) &&
    (!i.protocolId || i.protocolId === config.protocolId));
}

// Local, plain-text draft. Never evaluate pasted data or use it as markup.
export function magnesiumDraft(text, today) {
  const result = {};
  const lines = text.trim().split(/\r?\n/);
  if (lines.length > 14) throw Error('Вставте не більше 14 прийомів за раз.');
  for (const line of lines) {
    const match = /^(\d{4}-\d\d-\d\d)\s+(?:Magnesium\s+)?(L-Threonate|Citrate)\s+([1-3])$/i.exec(line.trim());
    if (!match || !validDate(match[1]) || match[1] > today)
      throw Error('Перевірте дату, назву та кількість капсул у кожному рядку.');
    const [, date, name, capsules] = match;
    const key = name.toLowerCase() === 'citrate' ? 'citrate' : 'threonate';
    const product = result[key] ??= { capsules, dates: [] };
    if (product.capsules !== capsules || product.dates.includes(date))
      throw Error('Для кожної форми виберіть одну порцію та різні дати.');
    product.dates.push(date);
    product.dates.sort();
  }
  return result;
}

function writeIntake(journal, date, item) {
  writeRecord(journal, date, item, true);
  // The draft specifies a day only, even when it includes today's intake.
  recordAt(journal, date, item.id).actualTime = null;
}

// Apply the preview in one journal transaction. Recheck the version inside the
// transaction so a stale dialog cannot create a duplicate in a second tab.
export function saveMagnesium(journal, today, fields) {
  const { config, version } = revisionAt(journal, today);
  if (Number(fields.get('version')) !== version || fields.get('today') !== today)
    throw Error('План змінився. Відкрийте налаштування магнію ще раз.');
  const items = magnesiumItems(config);
  const patches = new Map(), annotations = [], missing = [];
  for (const item of items) {
    if (item.type !== 'check' || !fields.has('mg-' + item.id)) continue;
    const magnesiumMg = readMg(fields.get('mg-' + item.id));
    const dose = fields.get('dose-' + item.id).trim();
    if (!fields.has('history-' + item.id) && (magnesiumMg !== item.magnesiumMg || dose !== (item.dose || '')))
      patches.set(item.id, withMg({ ...item, dose }, magnesiumMg));
    const sameProduct = isThreonate(item) ? isThreonate : isCitrate;
    for (const date of new Set(fields.getAll('taken-' + item.id))) {
      if (!validDate(date) || date > today || !sameProduct(item)) throw Error('Перевірте дату прийому.');
      const record = recordAt(journal, date, item.id);
      if (record) {
        if (record.status !== 'done' || !sameProduct(record.snapshot) ||
            (recordedMg(record) != null && magnesiumMg && recordedMg(record) !== magnesiumMg))
          throw Error('За ' + date + ' є інша відмітка. Перевірте цей день у календарі.');
        if (magnesiumMg && recordedMg(record) == null) annotations.push({ record, magnesiumMg });
      } else {
        // A newly configured course can be missing from an older plan. Add only
        // the explicitly selected intake, without changing that day's protocol.
        const previous = plan(journal, date).items.find((i) => i.id === item.id);
        if (previous && (!sameProduct(previous) || previous.type !== 'check'))
          throw Error('Пункт за ' + date + ' відрізняється. Перевірте цей день у календарі.');
        missing.push({ date, intake: withMg({ ...(previous || item), dose }, magnesiumMg) });
      }
    }
  }
  const additions = [];
  const citrateDates = [...new Set(fields.getAll('add-citrate'))].sort();
  if (citrateDates.length) {
    if (items.some(isCitrate) || citrateDates.some((d) => !validDate(d) || d > today) ||
        !config.categories.some((c) => c.id === 'breakfast'))
      throw Error('Перевірте дати й налаштування Magnesium Citrate.');
    const citrate = {
      id: 'i-' + crypto.randomUUID(), name: 'Magnesium Citrate', group: 'supplement', type: 'check',
      start: citrateDates[0], category: 'breakfast', rule: { kind: 'dates', dates: citrateDates },
      dose: fields.get('citrate-dose'), magnesiumMg: readMg(fields.get('citrate-mg')),
    };
    additions.push(citrate);
    for (const date of citrateDates) missing.push({ date, intake: citrate });
  }
  const dates = [...new Set(fields.getAll('taken'))].sort();
  if (fields.has('add')) {
    if (items.some(isThreonate)) throw Error('Ця форма магнію вже є у списку.');
    const start = fields.get('start'), category = fields.get('category');
    if (!validDate(start) || dates.some((d) => !validDate(d) || d < start || d > today))
      throw Error('Перевірте дату початку та дні прийому.');
    if (!['day', 'evening'].includes(category) || !config.categories.some((c) => c.id === category))
      throw Error('Виберіть блок для прийому.');
    const rule = { kind: 'daily' };
    if (fields.get('frequency') === 'weekdays') {
      rule.kind = 'weekdays';
      rule.days = [...new Set(dates.map(weekday))];
      if (!rule.days.length) throw Error('Оберіть дні, у які вже був прийом, або щоденний план.');
    }
    if (fields.get('frequency') === 'dates') {
      if (!dates.length) throw Error('Оберіть дні прийому.');
      rule.kind = 'dates';
      rule.dates = dates;
    }
    const addition = withMg({
      id: 'i-' + crypto.randomUUID(), name: threonate, group: 'supplement', type: 'check',
      start, category, rule, dose: fields.get('dose').trim(),
    }, readMg(fields.get('mg')));
    const past = dates.length ? pastPortion(fields.get('past'), addition) : null;
    if (rule.kind === 'dates') additions.push(past);
    else additions.push(addition);
    for (const date of dates) missing.push({ date, intake: past });
  }
  if (additions.length || patches.size) editConfig(journal, today, (c) => {
    c.items = c.items.map((item) => patches.get(item.id) ?? item);
    c.items.push(...additions);
  });
  for (const { record, magnesiumMg } of annotations) {
    record.magnesiumMg = magnesiumMg;
    record.updated = new Date().toISOString();
  }
  for (const { date, intake } of missing) writeIntake(journal, date, intake);
  return additions.find(isThreonate);
}
