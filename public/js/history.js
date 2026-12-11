import {
  plan,
  revisionAt,
  amount,
  cycleDay,
  fluid,
  monthDays,
  weekday,
  shift,
  distance,
  formatDate,
  recordAt,
  zoned,
  courseStatus,
  mins,
  clock,
} from './model.js';
import {
  e,
  icon,
  ib,
  opt,
  button,
  seg,
  field,
  input,
  empty,
  num,
  dayText,
  titleCase,
  statusLabel,
} from './ui.js';
const monthTitle = (d) =>
  titleCase(
    formatDate(d, {
      month: 'long',
      year: 'numeric',
    }).replace(/\s*р\.$/, ''),
  );
const tabGroups = [
  ['supplement', 'Добавки'],
  ['habit', 'Звички'],
  ['food', 'Харчування'],
];
export function monthGrid(journal, view, first, days) {
  const offset = weekday(first),
    today = zoned(journal.settings.zone).date;
  let cells = '<span class="blank"></span>'.repeat(offset);
  for (let n = 1; n <= days; n++) {
    const d = shift(first, n - 1),
      has = !!(journal.cycles[d] || Object.keys(journal.records[d] || {}).length);
    cells +=
      '<button class="cal-day ' +
      (d === view.date ? 'picked ' : '') +
      (d === today ? 'is-today' : '') +
      '" data-act="cal-day" data-value="' +
      d +
      '" aria-label="' +
      e(dayText(d) + (has ? ', є записи' : '')) +
      '" aria-pressed="' +
      (d === view.date) +
      '"><span>' +
      n +
      '</span><i class="' +
      (has ? 'has' : '') +
      '"></i></button>';
  }
  return (
    '<div class="card month-card"><div class="week-grid">' +
    ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map((w) => '<b>' + w + '</b>').join('') +
    cells +
    '</div></div>'
  );
}
function dayPreview(journal, day) {
  const records = Object.values(journal.records[day] || {}),
    done = records.filter((r) => r.status === 'done');
  const facts = [
    ['День циклу', cycleDay(journal, day) ?? '—'],
    ['Прийоми добавок', done.filter((r) => r.snapshot.group === 'supplement').length],
    ['Виконані звички', done.filter((r) => r.snapshot.group === 'habit').length],
    ['Вода й рідина', fluid(journal, day) == null ? '—' : num(fluid(journal, day)) + ' мл'],
    ['Пробудження', amount(journal, day, 'wake') ?? '—'],
  ];
  return (
    '<section class="card padded"><h2>' +
    e(titleCase(dayText(day))) +
    '</h2>' +
    facts.map(([k, v]) => '<div class="fact"><span>' + k + '</span><b>' + e(v) + '</b></div>').join('') +
    done
      .filter((r) => !['check'].includes(r.snapshot.type) && !['wake', 'water', 'tea'].includes(r.itemId))
      .map(
        (r) =>
          '<div class="fact"><span>' +
          e(r.snapshot.name) +
          '</span><b>' +
          e(r.value) +
          ' ' +
          e(r.snapshot.unit) +
          '</b></div>',
      )
      .join('') +
    (journal.cycles[day]?.note ? '<p>' + e(journal.cycles[day].note) + '</p>' : '') +
    button('open-day', 'Відкрити цей день', {
      cls: 'primary full-width',
      symbol: 'today',
    }) +
    '</section>'
  );
}
export function monthTable(journal, first, group) {
  const dates = Array.from(
    {
      length: monthDays(first),
    },
    (_, i) => shift(first, i),
  );
  const plans = dates.map((d) => plan(journal, d));
  const items = new Map(),
    cats = new Map();
  for (const p of plans) {
    for (const c of p.categories) cats.set(c.id, c.name);
    for (const i of [
      ...p.config.items.filter((k) => (!k.protocolId || k.protocolId === p.config.protocolId) && !k.archived),
      ...p.items,
    ])
      if (i.group === group && (journal.settings.macros || i.category !== 'macros'))
        items.set(i.category + '/' + i.id, i);
  }
  const eligible = plans.map((p) => new Map(p.items.map((i) => [i.id, i.category])));
  const head =
    '<tr><th>Пункт</th>' +
    dates.map((d) => '<th scope="col">' + Number(d.slice(-2)) + '</th>').join('') +
    '</tr>';
  const cycle =
    '<tr><th>День циклу</th>' +
    dates
      .map(
        (d) =>
          '<td>' +
          button('cycle', String(cycleDay(journal, d) ?? '·'), {
            value: d,
            cls: 'cell',
          }) +
          '</td>',
      )
      .join('') +
    '</tr>';
  let body = cycle;
  for (const [cid, label] of cats) {
    const rows = [...items.values()].filter((i) => i.category === cid);
    if (!rows.length) continue;
    body += '<tr class="table-cat"><th>' + e(label) + '</th><td colspan="' + dates.length + '"></td></tr>';
    for (const i of rows)
      body +=
        '<tr><th scope="row">' +
        e(i.name) +
        '</th>' +
        dates
          .map((d, index) => {
            const active = eligible[index].get(i.id) === i.category;
            const r = active ? recordAt(journal, d, i.id) : null;
            if (!active) {
              const course = plans[index].config.courses.find((k) => k.id === i.courseId);
              const reason =
                course && courseStatus(journal, course, d, i) === 'unconfirmed'
                  ? 'Потребує уточнення'
                  : 'Не заплановано';
              return '<td class="inactive" title="' + reason + '" aria-label="' + reason + '">—</td>';
            }
            let txt = r
              ? r.status !== 'done'
                ? r.status === 'skipped'
                  ? '↷'
                  : '–'
                : r.snapshot.type === 'check'
                  ? '●'
                  : r.value
              : i.type === 'check'
                ? '○'
                : '·';
            return (
              '<td>' +
              button('matrix-cell', String(txt), {
                id: i.id,
                value: d,
                cls: 'cell ' + (r?.status === 'done' ? 'recorded' : ''),
                attrs:
                  'aria-label="' +
                  e(i.name + ', ' + d + ': ' + (r ? statusLabel[r.status] + ' ' + txt : 'Не відмічено')) +
                  '"',
              }) +
              '</td>'
            );
          })
          .join('') +
        '</tr>';
  }
  return (
    '<div class="table-scroll" tabindex="0" aria-label="Місячна таблиця"><table><thead>' +
    head +
    '</thead><tbody>' +
    body +
    '</tbody></table></div>'
  );
}
export function calendarView(journal, view) {
  const first = view.month.slice(0, 7) + '-01';
  return (
    '<div class="page-head"><div><div class="eyebrow">Календар</div><h1>' +
    e(monthTitle(first)) +
    '</h1></div><div class="date-nav">' +
    ib('month-step', '', 'left', 'Попередній місяць', '-1') +
    ib('pick-date', '', 'calendar', 'Обрати дату') +
    ib('month-step', '', 'right', 'Наступний місяць', '1') +
    '</div></div>' +
    seg(
      'calendar-mode',
      [
        ['month', 'Календар', 'calendar'],
        ['table', 'Місячна таблиця', 'grid'],
      ],
      view.calendarMode,
    ) +
    (view.calendarMode === 'month'
      ? '<div class="calendar-layout">' +
        monthGrid(journal, view, first, monthDays(first)) +
        dayPreview(journal, view.date) +
        '</div>'
      : '<div class="table-tools">' +
        seg('group', tabGroups, view.tableGroup) +
        '</div>' +
        monthTable(journal, first, view.tableGroup))
  );
}
export const metrics = {
  water: ['Вода й рідина', 'мл', 'drop'],
  grain: ['Крупа в сухому вигляді', 'г', 'food'],
  wake: ['Пробудження', '', 'sunrise'],
  sleep: ['Засинання', '', 'moon'],
  'breakfast-time': ['Час сніданку', '', 'food'],
  'lunch-time': ['Час обіду', '', 'food'],
  'dinner-time': ['Час вечері', '', 'food'],
  kcal: ['Калорії', 'ккал', 'stats'],
  protein: ['Білки', 'г', 'stats'],
  fat: ['Жири', 'г', 'stats'],
  carbs: ['Вуглеводи', 'г', 'stats'],
};
export function metricValue(journal, day, id) {
  if (id === 'water') return fluid(journal, day);
  if (id === 'grain') {
    const grams = ['breakfast', 'lunch', 'dinner']
      .map((k) => amount(journal, day, k + '-grain'))
      .filter((v) => typeof v === 'number');
    return grams.length ? grams.reduce((a, b) => a + b, 0) : null;
  }
  const val = amount(journal, day, id);
  if (val == null) return null;
  if (!metrics[id][1])
    return typeof val === 'string' && /^\d{2}:\d{2}$/.test(val)
      ? mins(val) + (id === 'sleep' && recordAt(journal, day, id)?.eventDate > day ? 1440 : 0)
      : null;
  return Number.isFinite(val) ? val : null;
}
export function metricSummary(journal, dates, id) {
  const values = dates.map((d) => metricValue(journal, d, id)),
    present = values.filter((v) => v != null);
  return {
    values,
    n: present.length,
    mean: present.length ? present.reduce((a, b) => a + b, 0) / present.length : null,
  };
}
export function regularity(journal, dates) {
  const entries = new Map();
  for (const d of dates) {
    for (const i of plan(journal, d).items) {
      if (!['supplement', 'habit'].includes(i.group)) continue;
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
function graph(values, dates, formatValue, targetRange) {
  const points = values.filter((v) => v != null);
  if (!points.length)
    return (
      '<div class="empty-chart">' + icon('stats', 29) + '<span>За цей період ще немає значень.</span></div>'
    );
  const scaleValues = points.concat(targetRange);
  const low = Math.min(...scaleValues),
    high = Math.max(...scaleValues),
    span = high - low || 1;
  const yPos = (v) => (high === low ? 66 : 109 - ((v - low) / span) * 85);
  let band = '';
  if (targetRange.length) {
    const first = yPos(targetRange[0]),
      last = yPos(targetRange.at(-1));
    band =
      '<rect x="45" y="' +
      Math.min(first, last) +
      '" width="485" height="' +
      Math.max(1.5, Math.abs(last - first)) +
      '" fill="#dfeadd"/>';
  }
  let prev = null,
    path = '',
    dots = '';
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null) {
      prev = null;
      continue;
    }
    const x = 45 + (values.length === 1 ? 0.5 : i / (values.length - 1)) * 485,
      y = yPos(v);
    path += (prev == null ? 'M' : 'L') + x + ' ' + y + ' ';
    prev = v;
    dots +=
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="3" fill="currentColor"><title>' +
      e(dates[i] + ' · ' + formatValue(v)) +
      '</title></circle>';
  }
  return (
    '<svg class="chart" viewBox="0 0 550 145" role="img" aria-label="Графік фактичних значень">' +
    band +
    '<path d="M45 24h485M45 66h485M45 109h485" stroke="#dce4dc" fill="none"/><text x="0" y="28">' +
    e(formatValue(high)) +
    '</text>' +
    (low !== high ? '<text x="0" y="110">' + e(formatValue(low)) + '</text>' : '') +
    '<path d="' +
    path +
    '" stroke="currentColor" fill="none" stroke-width="2.5"/>' +
    dots +
    '<text x="45" y="136">' +
    e(dates[0].slice(5)) +
    '</text><text x="530" y="136" text-anchor="end">' +
    e(dates.at(-1).slice(5)) +
    '</text></svg>'
  );
}
export function statsView(journal, view) {
  const end = view.period === 'custom' ? view.to : view.date,
    start =
      view.period === 'custom' ? view.from : view.period === 'week' ? shift(end, -6) : end.slice(0, 8) + '01';
  const dates = Array.from(
    {
      length: Math.max(0, distance(start, end) + 1),
    },
    (_, i) => shift(start, i),
  );
  const available = Object.keys(metrics).filter(
    (k) => journal.settings.macros || !['kcal', 'fat', 'protein', 'carbs'].includes(k),
  );
  const metric = available.includes(view.metric) ? view.metric : 'water',
    [, unit] = metrics[metric],
    v = metricSummary(journal, dates, metric);
  const fmt = (n) => (!unit ? clock(Math.round(n)) : num(n));
  const regs = regularity(journal, dates).filter((v) => v.item.group === view.regGroup);
  const conf = revisionAt(journal, end).config,
    item = conf.items.find((i) => i.id === metric);
  let target = item?.target || '';
  if (metric === 'grain') target = conf.items.find((i) => i.id === 'breakfast-grain')?.target || '';
  const rangeMatch =
    unit &&
    metric !== 'grain' &&
    String(target).match(/^(\d+(?:[.,]\d+)?)(?:\s*[–−-]\s*(\d+(?:[.,]\d+)?))?$/);
  const targetRange = rangeMatch
    ? rangeMatch
        .slice(1)
        .filter(Boolean)
        .map((n) => Number(n.replace(',', '.')))
    : [];
  return (
    '<div class="page-head"><div><div class="eyebrow">' +
    e(start + ' — ' + end) +
    '</div><h1>Моя динаміка</h1></div></div>' +
    seg(
      'period',
      [
        ['week', 'Тиждень'],
        ['month', 'Місяць'],
        ['custom', 'Період'],
      ],
      view.period,
    ) +
    (view.period === 'custom'
      ? '<form class="range-form" data-form="range">' +
        field('Від', input('from', start, 'date', 'required')) +
        field('До', input('to', end, 'date', 'required')) +
        '<button class="soft">Показати</button></form>'
      : '') +
    '<div class="stats-layout"><section class="card padded"><div class="tile-title"><span class="icon-tile">' +
    icon('stats') +
    '</span><h2>Показники</h2></div>' +
    field(
      'Показник',
      '<select name="metric">' + available.map((k) => opt(k, metrics[k][0], metric)).join('') + '</select>',
    ) +
    '<div class="stat-number">' +
    (v.mean == null ? '—' : fmt(v.mean)) +
    ' <small>' +
    unit +
    '</small></div><p class="muted">Середнє · днів із записами ' +
    v.n +
    ' із ' +
    dates.length +
    '</p>' +
    (target
      ? '<p class="target-line">Орієнтир · ' +
        e(target) +
        ' ' +
        unit +
        (metric === 'grain' ? ' на прийом їжі' : '') +
        '</p>'
      : '') +
    graph(v.values, dates, fmt, targetRange) +
    (metric === 'grain' ? '<p class="small-muted">Сума внесених прийомів їжі за день.</p>' : '') +
    (v.n
      ? '<details><summary>Значення за датами</summary>' +
        dates
          .map((d, i) =>
            v.values[i] != null
              ? '<div class="fact"><span>' +
                d +
                '</span><b>' +
                e(fmt(v.values[i])) +
                ' ' +
                unit +
                '</b></div>'
              : '',
          )
          .join('') +
        '</details>'
      : '') +
    '</section>' +
    '<section class="card padded"><div class="tile-title"><span class="icon-tile">' +
    icon('leaf') +
    '</span><h2>Регулярність</h2></div>' +
    seg(
      'reg-group',
      [
        ['habit', 'Звички'],
        ['supplement', 'Добавки'],
      ],
      view.regGroup,
    ) +
    (regs
      .map(
        ({ item, count, expected }) =>
          '<div class="reg"><div><span>' +
          e(item.name) +
          '</span><b>' +
          count +
          ' / ' +
          expected +
          '</b></div><small>' +
          e(conf.categories.find((c) => c.id === item.category)?.name || '') +
          '</small><div class="meter"><i style="width:' +
          Math.min(100, (count / expected) * 100) +
          '%"></i></div></div>',
      )
      .join('') || empty('На цей період немає запланованих прийомів.')) +
    '</section></div>'
  );
}
