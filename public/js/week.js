import { formatDate, recordAt, revisionAt, shift, validDate } from './model.js';
import {
  citrateServing, isCitrate, isThreonate, magnesiumDraft, magnesiumItems,
  recordedMg, saveMagnesium, threonate, threonateServing,
} from './magnesium.js';
import { button, e, ib, input, mgText, opt } from './ui.js';

const forms = [
  { key: 'threonate', name: threonate, matches: isThreonate, perCap: threonateServing.magnesiumMg / 3 },
  { key: 'citrate', name: 'Magnesium Citrate', matches: isCitrate, perCap: citrateServing.magnesiumMg },
];
const dayLabel = (d) => formatDate(d, { day: 'numeric', month: 'short' });
const amount = (n) => n === 1 ? '1 капсула' : n + ' капсули';
const dates = (draft) => Object.values(draft).flatMap((p) => p.dates).sort();

// Only the fragment of a link contains the draft. It never needs a server request.
// A week is a start date and seven counts per product, in calendar order.
export function weekDraft(source, today) {
  const match = /^(\d{4}-\d\d-\d\d)\.([0-3]{7})\.([0-3]{7})$/.exec(source.trim());
  if (!match) return magnesiumDraft(source, today);
  const [, start, first, second] = match;
  if (!validDate(start)) throw Error('Перевір дату початку тижня.');
  const lines = [];
  for (let i = 0; i < 7; i++) {
    const date = shift(start, i);
    if (+first[i]) lines.push(date + ' L-Threonate ' + first[i]);
    if (+second[i]) lines.push(date + ' Citrate ' + second[i]);
  }
  return magnesiumDraft(lines.join('\n'), today);
}

function activeMatches(config, matches) {
  return magnesiumItems(config).filter(matches);
}

export function weekForm(journal, today, end, draft = {}, paste = false, fromLink = false) {
  const { config, version } = revisionAt(journal, today);
  const selected = dates(draft);
  if (selected.length) end = selected.at(-1);
  if (end > today) end = today;
  const start = shift(end, -6);
  const week = Array.from({ length: 7 }, (_, i) => shift(start, i));
  const otherProfile = fromLink && !Object.keys(journal.records).length && journal.revisions.length === 1;
  const rows = forms.map(({ key, name, matches, perCap }) => {
    const items = activeMatches(config, matches);
    const chosen = draft[key]?.dates || [];
    const count = Number(draft[key]?.capsules) || 1;
    const boxes = week.map((d) => {
      const r = items.length === 1 ? recordAt(journal, d, items[0].id) : null;
      const saved = r?.status === 'done' && recordedMg(r) != null;
      const label = name + ' · ' + dayLabel(d) + (saved ? ' · збережено ' + mgText(recordedMg(r)) : '');
      return '<label>' + input(key, d, 'checkbox', 'aria-label="' + e(label) + '"' +
        (chosen.includes(d) ? ' checked' : '') + (saved ? ' data-saved' : '')) +
        '<span>' + formatDate(d, { weekday: 'short' }) + '<b>' + Number(d.slice(-2)) + '</b></span></label>';
    }).join('');
    const extra = chosen.filter((d) => d < start).map((d) =>
      '<label class="check-line">' + input(key, d, 'checkbox', 'checked') + dayLabel(d) + '</label>').join('');
    const portions = [1, 2, 3].map((n) => opt(n, amount(n) + ' · ' + mgText(n * perCap), count)).join('');
    const option = key === 'threonate' && !items.length
      ? '<label class="check-line" data-plan>' + input('daily', 'yes', 'checkbox', selected.length ? 'checked' : '') +
        '<span>Додати до щоденного плану без часу · 3 капсули (145 мг)</span></label>'
      : key === 'citrate' && items.length === 1
        ? '<label class="check-line" data-plan>' + input('useCitrate', 'yes', 'checkbox', selected.length ? 'checked' : '') +
          '<span>Ця порція й для нових відміток</span></label>' : '';
    return '<fieldset class="week-product" data-key="' + key + '"><legend>' + name + '</legend>' +
      '<select aria-label="Порція ' + name + '" name="' + key + '-n">' + portions + '</select>' +
      '<div class="mg-days">' + boxes + '</div>' + extra + option + '</fieldset>';
  }).join('');
  return '<form data-form="mg-week" class="editor">' +
    input('version', version, 'hidden') + input('today', today, 'hidden') +
    (otherProfile ? '<div class="notice">Тут порожній щоденник. Якщо записи є в застосунку на iPhone, відкрий його з іконки й обери «Календар → Магній за тиждень».<label class="check-line">' +
      input('confirmEmpty', 'yes', 'checkbox', 'required') + 'Зберегти саме в цьому порожньому щоденнику</label></div>' : '') +
    '<div class="week-range">' +
    ib('week-step', '', 'left', 'Попередні сім днів', shift(end, -7)) +
    '<b>' + dayLabel(start) + ' – ' + dayLabel(end) + ' ' + end.slice(0, 4) + '</b>' +
    button('week-step', 'Наступні сім днів', { symbol: 'right', only: true, cls: 'iconbtn',
      value: shift(end, 7), attrs: end === today ? 'disabled' : '' }) + '</div>' +
    '<details class="week-paste"' + (paste ? ' open' : '') + '><summary>Вставити записи за тиждень</summary>' +
    '<textarea aria-label="Записи за тиждень" placeholder="РРРР-ММ-ДД Citrate 2" rows="4" autocomplete="off" maxlength="700" autocorrect="off" spellcheck="false"></textarea>' +
    button('week-fill', 'Заповнити форму') + '</details>' +
    '<p class="muted">' + (selected.length ? 'Перевір вибрані дні й порції.' : 'Торкнися днів прийому й перевір порцію.') +
    ' Крапка під датою означає, що кількість уже збережено.</p>' + rows +
    '<div class="week-footer"><output aria-live="polite"></output><button class="primary">Зберегти</button></div></form>';
}

export function refreshWeek(form) {
  const data = new FormData(form);
  const days = new Set();
  let total = 0;
  for (const { key, perCap } of forms) {
    const selected = data.getAll(key);
    selected.forEach((d) => days.add(d));
    total += selected.length * Number(data.get(key + '-n')) * perCap;
    const option = form.querySelector('[data-key="' + key + '"] [data-plan]');
    if (option) option.hidden = !selected.length;
  }
  form.querySelector('output').textContent = days.size ? 'Днів · ' + days.size + '  /  ' + mgText(total) : 'Обери дні';
  form.querySelector('.primary').disabled = !days.size;
}

export function saveWeek(journal, today, data) {
  const { config } = revisionAt(journal, today);
  const fields = new URLSearchParams({ today: data.get('today'), version: data.get('version') });
  const selected = [];
  for (const { key, matches, name, perCap } of forms) {
    const days = [...new Set(data.getAll(key))].sort();
    if (!days.length) continue;
    const n = Number(data.get(key + '-n'));
    if (![1, 2, 3].includes(n) || days.some((d) => !validDate(d) || d > today))
      throw Error('Перевір порцію й дати.');
    const items = activeMatches(config, matches);
    if (items.length > 1 || (items.length && items[0].type !== 'check'))
      throw Error('Для ' + name + ' обери конкретний прийом у календарі.');
    const item = items[0];
    for (const d of days) {
      if (Object.values(journal.records[d] || {}).some((r) => matches(r.snapshot) && r.itemId !== item?.id))
        throw Error('За ' + dayLabel(d) + ' вже є інший запис ' + name + '. Перевір його в календарі.');
    }
    selected.push(...days);
    if (item) {
      fields.set('mg-' + item.id, n * perCap);
      fields.set('dose-' + item.id, amount(n));
      if (key !== 'citrate' || !data.has('useCitrate')) fields.set('history-' + item.id, 'yes');
      for (const d of days) fields.append('taken-' + item.id, d);
    } else if (key === 'threonate') {
      fields.set('add', 'yes');
      fields.set('start', days[0]);
      fields.set('frequency', data.has('daily') ? 'daily' : 'dates');
      fields.set('category', 'day');
      fields.set('mg', threonateServing.magnesiumMg);
      fields.set('dose', threonateServing.dose);
      fields.set('past', n === 3 ? 'same' : n);
      for (const d of days) fields.append('taken', d);
    } else {
      fields.set('citrate-dose', amount(n));
      fields.set('citrate-mg', n * perCap);
      for (const d of days) fields.append('add-citrate', d);
    }
  }
  if (!selected.length) throw Error('Обери хоча б один день прийому.');
  saveMagnesium(journal, today, fields);
  return selected.sort();
}
