import { isMealProtein, plan, recordAt, revisionAt, zoned } from './model.js';
import { isMagnesium, isCitrate, isThreonate } from './magnesium.js';
import { settingsLink } from './settings.js';
import { dayText, e, empty, row } from './ui.js';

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
  const entries = items.map((item) => {
    const category = categories.find((c) => c.id === item.category);
    const saved = recordAt(journal, date, item.id);
    const tags = [item.name, category?.name, category?.short, saved?.grain?.name, saved?.meat?.name];
    if (isMealProtein(item)) tags.push('м’ясо білка');
    if (item.group === 'supplement') tags.push('добавки');
    if (item.group === 'habit') tags.push('звички');
    if (item.category === 'macros') tags.push('КБЖВ');
    if (isMagnesium(item)) {
      tags.push('магній магнію magnesium');
      if (isCitrate(item)) tags.push('цитрат citrate');
      if (isThreonate(item)) tags.push('треонат threonate');
    }
    return '<div class="find-item" data-tags="' + e(tags.join(' ')) + '"><small>' + e(category?.name) +
      '</small>' + row(journal, date, item) + '</div>';
  });
  return '<div class="finder"><input type="search" autofocus autocomplete="off" aria-label="Пошук" ' +
    'placeholder="Пункт або дія, наприклад «білок обід»">' +
    section('Швидкі дії', actions.map(([act, title, sub, icon, tags]) =>
      '<div data-tags="' + e(tags) + '">' + settingsLink(act, title, sub, '', icon) + '</div>')) +
    section('Записи · ' + dayText(date), entries) +
    section('Налаштування курсів', config.courses
      .filter((c) => !c.protocolId || c.protocolId === config.protocolId)
      .map((c) => settingsLink('course-edit', c.name, 'Редагувати курс', c.id, 'book'))) +
    '<div hidden data-none>' + empty('Збігів немає. Спробуй коротшу назву.') + '</div></div>';
}

const normalize = (text) => text.toLowerCase().replace(/['’ʼ]/g, '');
export function filterResults(input) {
  const tokens = normalize(input.value).trim().split(/\s+/);
  const root = input.closest('.finder');
  input.closest('dialog').scrollTop = 0;
  let found = false;
  for (const section of root.querySelectorAll('section')) {
    let count = 0;
    for (const result of section.querySelectorAll('.settings-link, .find-item')) {
      const text = normalize(result.dataset.tags ?? (result.textContent + ' ' + (result.parentElement.dataset.tags || '')));
      result.hidden = !tokens.every((token) => text.includes(token));
      if (!result.hidden) count++;
    }
    section.hidden = !count;
    if (count) found = true;
  }
  root.querySelector('[data-none]').hidden = found;
}
