import { recordAt, cycleDay, formatDate, shift, isGrain, grainBasis, isMealProtein, canMarkMeal } from './model.js';
import { proteinGrams, validMeat } from './protein.js';
import { isMagnesium, recordedMg } from './magnesium.js';
import { grainTable, grainInfo, estimateDry } from './grains.js';
export const e = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (ch) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[ch],
  );
const paths = {
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 2 2 5-5"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h1m4 0h1m-6 3h1"/>',
  stats: '<path d="M4 20h17M6 16v-4m5 4V8m5 8V4"/>',
  settings:
    '<path d="m9 3-.8 2.1-2 .9-2.1-.4-1.6 2.8 1.4 1.7v2.3l-1.4 1.8L4.1 17l2.2-.3 1.9 1L9 20h3l.9-2.3 2-1 2.2.3 1.6-2.8-1.4-1.8v-2.3l1.4-1.7-1.6-2.8-2.2.4-2-.9L12 3z" transform="translate(1.5 .5)"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  circle: '<circle cx="12" cy="12" r="8.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20 14.1A8.8 8.8 0 0 1 9.9 4a8.6 8.6 0 1 0 10.1 10.1Z"/>',
  sunrise: '<path d="M3 17h18M5 21h14M7 17a5 5 0 0 1 10 0M12 3v5m-8 2 2 2m12 0 2-2"/>',
  leaf: '<path d="M20 3C10 2 3 6 5 14c2.5 8 15 3 15-11Z"/><path d="m3 21 12-13"/>',
  drop: '<path d="M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13Z"/><path d="M8.5 15a3.5 3.5 0 0 0 3.5 3.5"/>',
  glass: '<path d="M5 3h14l-2 17H7zM6 10c4-3 8 2 12-1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
  cycle: '<path d="M4 10a8 8 0 0 1 13-5l2 2m0-4v4h-4M20 14a8 8 0 0 1-13 5l-2-2m0 4v-4h4"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  pulse: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  pen: '<path d="m4 16 11-11 4 4L8 20l-5 1zM13 7l4 4"/>',
  food: '<path d="M5 3v5c0 3 6 3 6 0V3M8 3v18m10 0v-8h-3c0-5 1-8 3-10z"/>',
  pill: '<path d="M20 4a5 5 0 0 1 0 7l-9 9a5 5 0 0 1-7-7l9-9a5 5 0 0 1 7 0ZM8 9l7 7"/>',
  note: '<path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 5h8m-8 4h8m-8 4h4"/>',
  shield: '<path d="m12 2 8 4v6c0 4-4 8-8 10-4-2-8-6-8-10V6z"/><path d="m8 12 3 3 5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  book: '<path d="M4 4h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v15h-6a3 3 0 0 0-2 1 3 3 0 0 0-2-1H4zM12 5v15"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 10 9 5 9-5m-18 5 9 5 9-5"/>',
  save: '<path d="M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18m6-18v18"/>',
};
export const icon = (id, size = 20) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[id] || paths.leaf) +
  '</svg>';
export const opt = (v, label, selected) =>
  '<option value="' + e(v) + '" ' + (v === selected ? 'selected' : '') + '>' + e(label) + '</option>';
export function button(
  action,
  label,
  { id = '', value = '', cls = 'soft', symbol = '', only = false, attrs = '' } = {},
) {
  return (
    '<button type="button" class="' +
    cls +
    '" data-act="' +
    e(action) +
    '" data-id="' +
    e(id) +
    '" data-value="' +
    e(value) +
    '" ' +
    attrs +
    (only ? ' aria-label="' + e(label) + '" title="' + e(label) + '"' : '') +
    '>' +
    (symbol ? icon(symbol, only ? 17 : 16) : '') +
    (only ? '' : e(label)) +
    '</button>'
  );
}
export const ib = (a, id, sym, label, value = '') =>
  button(a, label, {
    id,
    value,
    symbol: sym,
    only: true,
    cls: 'iconbtn',
  });
export const shortcuts = () =>
  '<div class="shortcuts">' + button('mg-week', 'Магній за тиждень', { cls: 'soft', symbol: 'calendar' }) +
    button('add-product', 'Додати добавку', { cls: 'outline', symbol: 'plus' }) + '</div>';
export const num = (n) =>
  new Intl.NumberFormat('uk-UA', {
    maximumFractionDigits: 1,
  }).format(n);
export const mgText = (n) => (Math.round(n * 10) / 10 === n ? '' : '≈ ') + num(n) + ' мг';
export function magnesiumTotal({ count, known, mg }) {
  if (!count) return 'Ще немає відміток';
  if (!known) return 'Прийом відмічено · кількість невідома';
  return mgText(mg) + (known < count ? ' · відомо для ' + known + ' із ' + count + ' прийомів' : '');
}
export const dayText = (d) =>
  formatDate(d, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
export const titleCase = (t) => (t ? t[0].toLocaleUpperCase('uk') + t.slice(1) : '');
export const statusLabel = {
  done: 'Виконано',
  skipped: 'Пропущено',
  na: 'Не застосовується',
};
export const sectionIcon = (id) =>
  ({
    morning: 'sunrise',
    evening: 'moon',
    bed: 'moon',
    breakfast: 'food',
    lunch: 'food',
    dinner: 'food',
    day: 'leaf',
    macros: 'stats',
    notes: 'note',
  })[id] || 'pill';
export function dateHeader(journal, day, title, withCycle = true) {
  return (
    '<div class="page-head"><div><div class="eyebrow">' +
    e(dayText(day)) +
    '</div><h1>' +
    e(title) +
    '</h1></div><div class="head-tools">' +
    (withCycle
      ? button('cycle', 'День циклу · ' + (cycleDay(journal, day) ?? '—'), {
          symbol: 'cycle',
          cls: 'outline cycle',
        })
      : '') +
    '<div class="date-nav">' +
    ib('date-step', '', 'left', 'Попередній день', '-1') +
    ib('pick-date', '', 'calendar', 'Обрати дату') +
    ib('date-step', '', 'right', 'Наступний день', '1') +
    '</div></div></div>'
  );
}
export function navHTML(tab) {
  return (
    '<div class="nav-in">' +
    [
      ['today', 'Сьогодні'],
      ['calendar', 'Календар'],
      ['stats', 'Статистика'],
      ['settings', 'Налаштування'],
    ]
      .map(
        ([key, name]) =>
          '<a href="#' +
          key +
          '" class="' +
          (key === tab ? 'active' : '') +
          '" ' +
          (key === tab ? 'aria-current="page"' : '') +
          '>' +
          icon(key, 21) +
          '<span>' +
          name +
          '</span></a>',
      )
      .join('') +
    '</div>'
  );
}
export function seg(action, entries, current) {
  return (
    '<div class="seg">' +
    entries
      .map(([key, label, sym]) =>
        button(action, label, {
          value: key,
          symbol: sym,
          cls: key === current ? 'selected' : '',
          attrs: 'aria-pressed="' + (key === current) + '"',
        }),
      )
      .join('') +
    '</div>'
  );
}
export const field = (label, input) =>
  '<label class="field"><span>' + e(label) + '</span>' + input + '</label>';
export const input = (name, val = '', type = 'text', attrs = '') =>
  '<input type="' + type + '" name="' + e(name) + '" value="' + e(val) + '" ' + attrs + '>';

function grainNameField(record) {
  const pick = (name) => button('grain-select', name, { value: name, cls: 'food-option' });
  return '<div class="grain-name">' + field('Назва крупи', input('grainName', record?.grain?.name, 'text',
    'maxlength="80" autocomplete="off" placeholder="Введи або вибери зі списку"')) +
    '<div class="food-quick">' + ['Кіноа триколірна', 'Гречка', 'Рис'].map(pick).join('') + '</div></div>';
}

function grainReference() {
  const rows = grainTable.map(({ name, factor }) =>
    '<button type="button" data-act="grain-select" data-value="' + e(name) + '">' +
    e(name) + '<b>× ' + num(factor) + '</b></button>').join('');
  return '<details class="grain-reference food-reference"><summary>' + icon('book', 17) +
    'Таблиця розварювання' + icon('down', 16) + '</summary>' +
    '<p>Торкнися назви, щоб вибрати крупу. Число показує, у скільки разів збільшується вага після варіння на воді.</p>' +
    '<div>' + rows + '</div><p>Для кіноа використано орієнтир 2,5–3. Інші значення розраховані за вмістом води у крупах за даними USDA SR28.</p></details>';
}

export function grainCaption(record) {
  const estimate = estimateDry(record);
  return (record.grain?.name || '') + (estimate ? ' · ≈ ' + num(estimate.grams) + ' г сухої' : '');
}
export const meatCaption = (meat) => meat.name + ' · ' + num(meat.grams) + ' г готового м’яса';

function proteinCaption(meat) {
  if (!meat) return 'За вагою м’яса';
  return meat.name + (validMeat(meat) ? ' · ≈ ' + num(proteinGrams(meat)) + ' г білка' : '');
}

export function refreshProteinRow(form, record) {
  const label = form.querySelector('.protein-caption span');
  if (label && record?.meat)
    label.textContent = proteinCaption({ ...record.meat, grams: form.elements.value.valueAsNumber });
}

function grainResult(record, inline, id) {
  const { grain, grainBasis, value } = record;
  if (inline) {
    if (!grain && grainBasis !== 'cooked') return '';
    return button('entry-menu', grain ? grainCaption(record) : 'Вказати крупу', {
      id, cls: 'grain-caption', symbol: grain ? 'pen' : 'plus',
    });
  }
  if (grainBasis !== 'cooked') return '';
  if (!grain) return 'Вкажи крупу, щоб дізнатися приблизну суху вагу.';
  if (!grain.factor) return 'Такої назви в таблиці немає. Можна зберегти запис без перерахунку.';
  const estimate = estimateDry(record);
  if (!estimate) return 'Введи готову вагу. Коефіцієнт розварювання × ' + num(grain.factor) + '.';
  const range = estimate.low < estimate.high ? ' · діапазон ' + num(estimate.low) + '–' + num(estimate.high) + ' г' : '';
  return '<strong>≈ ' + num(estimate.grams) + ' г сухої крупи</strong>' +
    '<span>' + num(value) + ' г ÷ ' + num(grain.factor) + range + '</span>' +
    '<small>Точна вага залежить від кількості води й часу варіння.</small>';
}

export function refreshGrain(form, record) {
  const grain = grainInfo(form.elements.grainName?.value, record?.grain);
  const draft = { grain, grainBasis: form.elements.grainBasis.value, value: form.elements.value.valueAsNumber };
  form.querySelector('.grain-result').innerHTML = grainResult(draft, !form.elements.grainName, form.dataset.id);
}

function grainPicker(item, record, inline) {
  const choice = (basis, title) =>
    '<label>' + input('grainBasis', basis, 'radio', grainBasis(record) === basis ? 'checked' : '') +
    '<span>' + title + '</span></label>';
  const hint = record?.unmeasured ? '✓ Було без кількості' :
    record && record.status !== 'done' ? statusLabel[record.status] : '';
  return '<div class="grain-picker"><div class="grain-title">' +
    (inline ? '<span>' + e(item.name) + '</span>' : '') +
    (item.target ? '<small class="dry-target">' + e(item.target) + ' ' + e(item.unit) + '</small>' : '') +
    '</div><div class="food-choice" role="group" aria-label="Стан круп під час зважування">' +
    choice('dry', 'Сухі') + choice('cooked', 'Готові') + '</div>' +
    (inline && hint ? '<small>' + e(hint) + '</small>' : '') + '</div>';
}
export function valueForm(journal, day, item, inline = false) {
  const r = recordAt(journal, day, item.id),
    val = r?.status === 'done' ? r.meat?.grams ?? r.value ?? '' : '';
  const grain = isGrain(item), grainDialog = grain && !inline;
  const protein = isMealProtein(item);
  const quickCheck = inline && canMarkMeal(item) && !Number.isFinite(r?.value);
  const unit = protein ? (r?.meat ? 'г м’яса' : 'г білка') : item.unit;
  const label = 'aria-label="' + e(r?.meat ? 'Вага готового м’яса, г' : item.name) + '"';
  let control;
  if (item.type === 'select')
    control =
      '<select name="value" ' +
      label +
      '>' +
      opt('', '—', val) +
      (item.options || []).map((k) => opt(k, k, val)).join('') +
      '</select>';
  else if (item.type === 'text')
    control =
      '<textarea name="value" ' + label + ' rows="1" placeholder="Записати…">' + e(val) + '</textarea>';
  else
    control = input(
      'value',
      val,
      item.type === 'counter' ? 'number' : item.type,
      label +
        (['number', 'counter'].includes(item.type)
          ? ' min="0" step="' +
            (item.type === 'counter' ? '1' : 'any') +
            '" inputmode="decimal" placeholder="—"' + (r?.unmeasured && !isGrain(item) ? ' required' : '')
          : ''),
    );
  if (item.id === 'sleep' && item.type === 'time')
    control +=
      '<select name="eventDate" aria-label="Дата засинання">' +
      opt(day, 'Цього вечора', r?.eventDate || day) +
      opt(shift(day, 1), 'Після опівночі', r?.eventDate) +
      '</select>';
  if (item.type === 'counter')
    control =
      button('count-step', 'Зменшити ' + item.name, {
        id: item.id,
        value: '-1',
        cls: 'mini',
        symbol: 'left',
        only: true,
      }) +
      control +
      button('count-step', 'Збільшити ' + item.name, {
        id: item.id,
        value: '1',
        cls: 'mini',
        symbol: 'plus',
        only: true,
      });
  return (
    '<form class="value-form ' +
    (grain ? 'grain-value ' : protein ? 'protein-value ' : '') +
    (item.type === 'text' || item.type === 'counter' || item.id === 'sleep' ? 'wide-input' : '') +
    '" data-form="value" data-id="' +
    e(item.id) +
    '" data-date="' +
    day +
    '"' + (protein ? ' data-updated="' + e(r?.updated) + '"' : '') + '>' +
    (protein ? '<div class="row-label"><span>' + e(item.name) + '</span>' +
      (item.target ? '<small>' + e(item.target) + ' г</small>' : '') +
      (r?.unmeasured ? '<small>✓ Було без кількості</small>' :
        r && r.status !== 'done' ? '<small>' + e(statusLabel[r.status]) + '</small>' : '') + '</div>' : '') +
    (grainDialog ? grainNameField(r) : '') + (grain ? grainPicker(item, r, inline) : '') + control +
    (unit && ['number', 'counter'].includes(item.type) ? '<small>' + e(unit) + '</small>' : '') +
    (grain ? '<div class="grain-result food-result" aria-live="polite">' +
      grainResult(r || {}, inline, item.id) + '</div>' + (grainDialog ? grainReference() : '') : '') +
    (quickCheck ? button('quick-meal', item.name + ' без кількості', {
      id: item.id, value: r?.updated, cls: 'meal-check round-check' + (r?.unmeasured ? ' on' : ''),
      symbol: r?.unmeasured ? 'check' : '', only: true,
      attrs: 'role="checkbox" aria-checked="' + !!r?.unmeasured + '"',
    }) : '') +
    '<button class="save-value" aria-label="Зберегти ' + e(item.name) + '" title="Зберегти">' +
    icon('check', 16) + (grainDialog ? 'Зберегти' : '') + '</button>' +
    (protein ? '<button type="button" class="protein-caption" data-act="entry-menu" data-id="' + e(item.id) +
      '">' + icon(r?.meat ? 'pen' : 'plus', 15) + '<span>' + e(proteinCaption(r?.meat)) + '</span></button>' : '') +
    '</form>'
  );
}
export function row(journal, day, item) {
  const r = recordAt(journal, day, item.id);
  const skipped = r && r.status !== 'done';
  const mg = r ? recordedMg(r) : item.magnesiumMg;
  const dose = mg && Number(item.dose) === mg ? '' : item.dose;
  const hints = [
    r?.unmeasured ? '✓ Було без кількості' :
      dose || (item.target && item.target + ' ' + (item.type === 'check' ? '' : item.unit || '')) ||
      (item.mealExtra && !r && 'За бажанням'),
    isMagnesium(item) && mg && mgText(mg) + ' магнію',
    skipped && (r.status === 'na' ? item.naLabel || statusLabel.na : statusLabel.skipped),
  ].filter(Boolean);
  const label = '<span class="row-label"><span>' +
    e(item.name) +
    '</span>' +
    (hints.length ? '<small>' + e(hints.join(' · ')) + '</small>' : '') +
    '</span>';
  const checked = r?.status === 'done';
  const toggle = item.type === 'check';
  return (
    '<div class="row ' + (checked ? 'done' : '') + '" data-row="' + e(item.id) + '">' +
    (toggle ? '<button type="button" class="check-row" data-act="toggle" data-id="' + e(item.id) +
      '" role="checkbox" aria-label="' + e(item.name) + '" aria-checked="' + checked + '">' + label +
      '<span class="round-check' + (checked ? ' on' : '') + '">' + (checked ? icon('check', 16) : '') +
      '</span></button>' : isGrain(item) || isMealProtein(item) ? '' : label) +
    '<div class="row-controls">' + (toggle ? '' : valueForm(journal, day, item, true)) +
    ib('entry-menu', item.id, 'more', 'Дії для ' + item.name) +
    '</div></div>'
  );
}
export function groups(journal, day, rows) {
  const labels = {
    habit: 'Звички',
    food: 'Харчування',
    supplement: 'Добавки',
    note: 'Нотатки',
  };
  const order = [...new Set(rows.map((i) => i.group))];
  return order
    .map(
      (g) =>
        (order.length > 1 ? '<h4 class="list-sub">' + labels[g] + '</h4>' : '') +
        rows
          .filter((i) => i.group === g)
          .map((i) => row(journal, day, i))
          .join(''),
    )
    .join('');
}
export const empty = (msg) => '<p class="empty">' + e(msg) + '</p>';
export const formEnd = (label = 'Зберегти') =>
  '<div class="form-actions"><button type="button" class="outline" data-act="close">Скасувати</button><button class="primary">' +
  e(label) +
  '</button></div>';
