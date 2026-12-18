import { plan, revisionAt, zoned } from './model.js';
import { settingsLink } from './settings.js';
import { dayText, e, empty } from './ui.js';

const actions = [
  ['mg-week', 'Магній за тиждень', 'Відмітити прийоми за кілька днів', 'calendar', 'магній магнію magnesium citrate threonate добавки'],
  ['mg-week-paste', 'Вставити записи за тиждень', 'Магній · список дат і порцій', 'list', 'імпорт'],
  ['protein-history', 'Білок за минулі дні', 'Вибрати м’ясо й перерахувати білок', 'food', "м'ясо мʼясо білка порція"],
  ['add-product', 'Додати добавку', 'Створити окремий прийом', 'pill', 'добавки препарат'],
  ['item-new', 'Додати звичку', 'Новий пункт у щоденнику', 'leaf', 'звички'],
  ['magnesium', 'Налаштувати магній', 'Форми, порції й розклад', 'pill', 'magnesium'],
  ['course-new', 'Додати курс', 'Налаштувати термін і прийоми', 'plus', 'добавки'],
  ['cycle', 'День циклу', 'Вказати день або початок', 'cycle', 'цикл'],
  ['default-schedule', 'Типовий розклад', 'Час пробудження, їжі та сну', 'clock', 'сон сніданок'],
  ['local-history', 'Копії на пристрої', 'Локальні резервні копії', 'layers', 'бекап відновити backup'],
  ['drive', 'Google Drive', 'Зашифровані резервні копії', 'shield', 'бекап диск backup'],
  ['check-update', 'Перевірити оновлення', 'Версія застосунку', 'cycle', 'оновити'],
];

export function findForm(journal, date) {
  const { items, categories } = plan(journal, date);
  const config = revisionAt(journal, zoned(journal.settings.zone).date).config;
  const section = (title, rows) => '<section><h3>' + e(title) + '</h3>' + rows.join('') + '</section>';
  return '<div class="finder"><input type="search" autofocus autocomplete="off" aria-label="Пошук" ' +
    'placeholder="Звичка, добавка або дія…">' +
    section('Швидкі дії', actions.map(([act, title, sub, icon, tags]) =>
      '<div data-tags="' + e(tags) + '">' + settingsLink(act, title, sub, '', icon) + '</div>')) +
    section('Записи · ' + dayText(date), items.map((i) =>
      settingsLink('entry-menu', i.name, categories.find((c) => c.id === i.category)?.name, i.id,
        i.group === 'supplement' ? 'pill' : 'pen'))) +
    section('Налаштування курсів', config.courses
      .filter((c) => !c.protocolId || c.protocolId === config.protocolId)
      .map((c) => settingsLink('course-edit', c.name, 'Редагувати курс', c.id, 'book'))) +
    '<div hidden data-none>' + empty('Збігів немає. Спробуй коротшу назву.') + '</div></div>';
}

export function filterResults(input) {
  const tokens = input.value.toLowerCase().trim().split(/\s+/);
  const root = input.closest('.finder');
  let found = false;
  for (const section of root.querySelectorAll('section')) {
    let count = 0;
    for (const row of section.querySelectorAll('.settings-link')) {
      const text = (row.textContent + ' ' + (row.parentElement.dataset.tags || '')).toLowerCase();
      row.hidden = !tokens.every((token) => text.includes(token));
      if (!row.hidden) count++;
    }
    section.hidden = !count;
    if (count) found = true;
  }
  root.querySelector('[data-none]').hidden = found;
}
