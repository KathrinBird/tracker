import { formatDate, isMealProtein, mealIds, recordAt } from './model.js';
import { meats, findMeat, meatPortion, proteinGrams, validMeat } from './protein.js';
import { button, e, field, icon, input, num } from './ui.js';

const mealNames = { breakfast: 'Сніданок', lunch: 'Обід', dinner: 'Вечеря' };
const shortDate = (d) => formatDate(d, { day: 'numeric', month: 'long', year: 'numeric' });
const rateText = (rate) => rate.toLocaleString('uk-UA', { maximumFractionDigits: 2 });
const referenceName = (entry) => entry.method ? entry.name + ', ' + entry.method : entry.name;

export function proteinHistory(journal, today) {
  const rows = [];
  for (const date of Object.keys(journal.records).filter((d) => d < today).sort().reverse()) {
    for (const meal of mealIds) {
      const r = recordAt(journal, date, meal + '-protein');
      if (r?.status !== 'done' || !isMealProtein(r.snapshot)) continue;
      const portion = r.meat ? r.meat.name + ' · ' + num(r.meat.grams) + ' г → ≈ ' + num(r.value) + ' г білка'
        : r.unmeasured ? 'Було без кількості' : 'Записано вручну · ' + num(r.value) + ' г';
      rows.push('<button type="button" class="protein-prior" data-act="protein-prior" data-id="' + e(r.itemId) +
        '" data-value="' + date + '"><span><b>' + shortDate(date) + ' · ' + mealNames[meal] +
        '</b><small>' + e(portion) + '</small></span>' + icon('right', 16) + '</button>');
    }
  }
  return '<p class="muted">' + (rows.length
    ? 'Обери запис, перевір вагу готового м’яса й вкажи його вид.'
    : 'Ще немає попередніх записів білка. Щоб додати запис, відкрий потрібний день у календарі.') +
    '</p>' + rows.join('');
}

function reference() {
  const rows = meats.map((entry) =>
    '<button type="button" data-act="meat-select" data-value="' + e(entry.name) + '">' +
    '<span>' + e(referenceName(entry)) + '</span><b>' + rateText(entry.per100) + ' г</b></button>').join('');
  return '<details class="food-reference"><summary>' + icon('book', 17) + 'Таблиця білка' +
    icon('down', 16) + '</summary><p>Білок на 100 г готового м’яса без кісток. Для птиці — без шкіри. ' +
    'Джерело — USDA SR28. Торкнися назви, щоб вибрати.</p><div>' + rows + '</div></details>';
}

export function proteinForm(item, date, record, draft) {
  const meat = record?.meat;
  const weight = draft ?? meat?.grams ?? record?.value ?? '';
  const direct = meat ? record.value : weight;
  const options = ['Куряче філе', 'Індичка', 'Яловичина'].map((name) =>
    button('meat-select', name, { value: findMeat(name).name, cls: 'food-option' })).join('');
  const number = 'min="0" step="any" inputmode="decimal" placeholder="г" required';
  return '<div class="protein-header"><span>' + shortDate(date) + ' · ' + mealNames[item.category] + '</span>' +
    button('protein-history', 'Минулі дні', { cls: 'text-btn', symbol: 'calendar' }) + '</div>' +
    '<form class="protein-editor" data-form="protein" data-id="' + e(item.id) + '" data-date="' + date +
    '" data-updated="' + e(record?.updated) + '">' +
    '<div class="food-choice" role="group" aria-label="Спосіб введення">' +
    '<label>' + input('proteinMode', 'meat', 'radio', 'checked') + '<span>Вага м’яса</span></label>' +
    '<label>' + input('proteinMode', 'direct', 'radio') + '<span>Грами білка</span></label></div>' +
    '<fieldset data-portion>' +
    (!meat && Number.isFinite(record?.value) ? '<small>Раніше внесено ' + num(record.value) +
      ' г. Перевір, чи це вага готової порції.</small>' : '') +
    '<div>' + field('Вид м’яса', input('meatName', meat?.name, 'text',
      'maxlength="80" autocomplete="off" placeholder="Введи або вибери з таблиці" required')) +
    '<div class="food-quick">' + options + '</div></div>' +
    field('Вага готового м’яса без кісток, г', input('grams', weight, 'number', number)) +
    '<div data-custom hidden>' + field('Білок на 100 г з етикетки, г', input('per100',
      meat && !findMeat(meat.name) ? meat.per100 : '', 'number', 'min="0.01" max="100" step="any" inputmode="decimal" required disabled')) +
    '</div><div class="food-result" aria-live="polite"></div>' + reference() + '</fieldset>' +
    '<fieldset data-direct hidden disabled>' + field('Кількість білка, г', input('directProtein', direct, 'number', number)) +
    (meat ? '<small>Після збереження залишаться тільки введені грами білка.</small>' : '') + '</fieldset>' +
    '<button class="primary save-value">' + icon('check', 16) + 'Зберегти</button></form>';
}

export function proteinValue(form, record) {
  const fields = form.elements;
  if (fields.proteinMode.value === 'direct') return fields.directProtein.valueAsNumber;
  return { meat: meatPortion(fields.meatName.value, fields.grams.valueAsNumber,
    fields.per100.valueAsNumber, record?.meat) };
}

export function refreshProtein(form, record) {
  const fields = form.elements;
  const direct = fields.proteinMode.value === 'direct';
  const portion = form.querySelector('[data-portion]'), manual = form.querySelector('[data-direct]');
  portion.hidden = portion.disabled = direct;
  manual.hidden = manual.disabled = !direct;
  const save = form.querySelector('.save-value');
  if (direct) {
    save.disabled = false;
    return;
  }
  const name = fields.meatName.value.trim();
  const entry = findMeat(name);
  const custom = !!name && !entry;
  fields.per100.disabled = form.querySelector('[data-custom]').hidden = !custom;
  const { meat } = proteinValue(form, record);
  const result = form.querySelector('.food-result');
  save.disabled = !validMeat(meat);
  if (!name) result.textContent = 'Обери м’ясо для розрахунку білка.';
  else if (custom && !fields.per100.value)
    result.textContent = 'Цієї назви немає в таблиці. Введи вміст білка з етикетки або обери іншу назву.';
  else if (save.disabled) result.textContent = 'Перевір вагу порції та вміст білка.';
  else result.innerHTML = '<strong>≈ ' + num(proteinGrams(meat)) + ' г білка</strong>' +
    '<span>' + e(entry ? referenceName(entry) : name) + ' · ' + rateText(meat.per100) + ' г білка на 100 г</span>';
}
