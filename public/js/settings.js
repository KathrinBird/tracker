import { revisionAt, courseStatus, doseChange, zoned, addMonths, shift, distance, validDate, formatDate, itemName } from './model.js';
import { magnesiumItems, isMagnesium, isThreonate, isCitrate, readMg, withMg, threonate, threonateServing } from './magnesium.js';
import { e, icon, opt, button, ib, field, input, formEnd, empty, seg, shortcuts } from './ui.js';
export const anchors = {
  wake: 'Пробудження',
  breakfast: 'Сніданок',
  lunch: 'Обід',
  dinner: 'Вечеря',
  sleep: 'Сон',
};
const groups = {
  habit: 'Звичка',
  food: 'Харчування',
  supplement: 'Добавка',
  note: 'Нотатка',
};
const types = {
  check: 'Відмітка',
  number: 'Число',
  counter: 'Лічильник',
  time: 'Час',
  text: 'Текст',
  select: 'Вибір зі списку',
};
const rules = {
  daily: 'Щодня',
  weekdays: 'У вибрані дні тижня',
  weekly: 'Кілька разів на тиждень',
  dates: 'Окремі дати',
  period: 'Визначений період',
  cycle: 'За днями циклу',
};
const select = (name, entries, val) =>
  '<select name="' + name + '">' + entries.map(([v, n]) => opt(v, n, val)).join('') + '</select>';
const form = (kind, id, content, label) =>
  '<form class="editor" data-form="' +
  kind +
  '" data-id="' +
  e(id) +
  '">' +
  content +
  formEnd(label) +
  '</form>';
const check = (name, label, on) =>
  '<label class="check-line"><input name="' +
  name +
  '" type="checkbox" ' +
  (on ? 'checked' : '') +
  '><span>' +
  e(label) +
  '</span></label>';
export function courseLabel(journal, course, day) {
  if (course.needsClarification && !course.confirmed) return 'Потребує уточнення';
  if (!course.confirmed || !course.start) return 'Очікує підтвердження';
  if (course.paused) return 'Призупинено';
  if (course.start > day) return 'Заплановано з ' + course.start;
  if (courseStatus(journal, course, day) !== 'active') return 'Завершено';
  return 'Активний курс';
}
export function settingsLink(action, title, sub, id = '', sym = 'leaf') {
  return (
    '<button class="settings-link" data-act="' +
    action +
    '" data-id="' +
    e(id) +
    '"><span class="icon-tile">' +
    icon(sym) +
    '</span><span><b>' +
    e(title) +
    '</b><small>' +
    e(sub) +
    '</small></span>' +
    icon('right', 16) +
    '</button>'
  );
}
export function settingsView(journal, view) {
  const d = zoned(journal.settings.zone).date,
    c = revisionAt(journal, d).config,
    tab = view.settingsTab;
  const courses = c.courses.filter((x) => !x.protocolId || x.protocolId === c.protocolId);
  let body = '';
  if (tab === 'protocol')
    body =
      '<section class="card padded"><div class="tile-title"><span class="icon-tile">' +
      icon('book') +
      '</span><h2>Протокол</h2></div><div class="inline-actions">' +
      select(
        'protocol',
        c.protocols.map((p) => [p.id, p.name]),
        c.protocolId,
      ) +
      button('new-protocol', 'Створити', {
        symbol: 'plus',
      }) +
      '</div><p class="muted">' +
      e(c.protocols.find((p) => p.id === c.protocolId)?.note) +
      '</p>' +
      settingsLink('magnesium', 'Магній', magnesiumItems(c).some(isThreonate)
        ? 'Порції та сумарна кількість' : 'Додати ' + threonate + ' · налаштувати порції', '', 'pill') +
      '<div class="section-title"><h3>Курси та прийоми</h3>' +
      button('course-new', 'Додати курс', {
        symbol: 'plus',
      }) +
      '</div>' +
      courses
        .map((k) => settingsLink('course-edit', k.name, courseLabel(journal, k, d), k.id, 'pill'))
        .join('') +
      '</section>';
  if (tab === 'items')
    body =
      '<section class="card padded"><div class="section-title"><h2>Пункти та категорії</h2>' +
      button('item-new', 'Додати пункт', {
        symbol: 'plus',
      }) +
      '</div>' +
      button('category-new', 'Створити категорію', {
        cls: 'text-btn',
        symbol: 'plus',
      }) +
      c.categories
        .map((k) => {
          const rows = c.items.filter(
            (i) => i.category === k.id && (!i.protocolId || i.protocolId === c.protocolId),
          );
          return (
            '<details class="config-cat"><summary><b>' +
            e(k.name) +
            '</b><small>' +
            rows.length +
            '</small></summary><div class="inline-actions">' +
            button('category-edit', 'Налаштувати категорію', {
              id: k.id,
              cls: 'soft',
              symbol: 'pen',
            }) +
            '</div>' +
            rows
              .map((i) =>
                settingsLink(
                  'item-edit',
                  itemName(i),
                  (i.archived ? 'В архіві · ' : '') + (i.dose || types[i.type]),
                  i.id,
                  i.group === 'supplement' ? 'pill' : 'leaf',
                ),
              )
              .join('') +
            '</details>'
          );
        })
        .join('') +
      '</section>';
  if (tab === 'prefs')
    body =
      '<div class="settings-grid"><section class="card padded"><h2>Щоденник</h2><form class="editor" data-form="preferences">' +
      field(
        'Часовий пояс',
        input('zone', journal.settings.zone, 'text', 'required list="zones"') +
          '<datalist id="zones">' +
          (Intl.supportedValuesOf?.('timeZone') || ['Europe/Lisbon', 'Europe/Kyiv'])
            .map((z) => opt(z, z))
            .join('') +
          '</datalist>',
      ) +
      field(
        'Об’єм чашки чаю, мл',
        input('teaMl', journal.settings.teaMl, 'number', 'min="1" step="1" required'),
      ) +
      check('hideDone', 'Приховувати виконані рядки в режимі «Зараз»', journal.settings.hideDone) +
      check('autoNext', 'Пропонувати наступний блок', journal.settings.autoNext) +
      check('macros', 'Відображати добові КБЖВ', journal.settings.macros) +
      '<button class="primary">Зберегти налаштування</button></form></section>' +
      '<section class="card padded"><h2>Розклад і дані</h2>' +
      settingsLink('check-update', 'Перевірити оновлення', 'Оновити застосунок на цьому пристрої', '', 'cycle') +
      settingsLink('default-schedule', 'Типовий розклад', 'Пробудження, прийоми їжі та сон', '', 'clock') +
      settingsLink('local-history', 'Копії на пристрої', 'Останні 7 днів і копії перед змінами', '', 'layers') +
      settingsLink('drive', 'Google Drive', view.driveStatus || 'Шифровані резервні копії', '', 'shield') +
      settingsLink(
        'backup',
        'Зберегти резервну копію',
        journal.settings.lastBackup
          ? 'Останній експорт JSON · ' + journal.settings.lastBackup
          : 'JSON · конфігурація та вся історія',
        '',
        'save',
      ) +
      settingsLink('import', 'Відновити резервну копію', 'Обрати файл JSON', '', 'book') +
      settingsLink('csv', 'Експортувати історію', 'CSV · для електронної таблиці', '', 'grid') +
      '<p class="small-muted">Записи зберігаються у цьому браузері. Збережіть JSON окремо, щоб відновити щоденник після очищення даних або на іншому пристрої.</p></section></div>';
  return (
    '<div class="page-head"><div class="eyebrow-wrap"><div class="eyebrow">My Health Tracker</div><h1>Налаштування</h1></div></div>' +
    shortcuts() +
    seg(
      'settings-tab',
      [
        ['protocol', 'Протоколи'],
        ['items', 'Пункти'],
        ['prefs', 'Загальні'],
      ],
      tab,
    ) +
    '<div class="settings-body">' +
    body +
    '</div>'
  );
}
export function scheduleForm(journal, day, daily) {
  const c = revisionAt(journal, day).config.schedule,
    overrides = journal.dayPlans?.[day]?.schedule || {};
  return form(
    daily ? 'day-schedule' : 'schedule',
    '',
    (daily ? '<p class="muted">' + e(day) + ' · порожнє поле використовує типовий розклад.</p>' : '') +
      Object.entries(anchors)
        .map(([k, n]) =>
          field(
            n,
            input(k, daily ? overrides[k] || '' : c[k], 'time', daily ? '' : 'required') +
              (daily ? '<small>Типово · ' + e(c[k]) + '</small>' : ''),
          ),
        )
        .join(''),
  );
}
export const mgField = (name, value, label = 'Елементарний магній на прийом, мг') =>
  field(label, input(name, value, 'text', 'inputmode="decimal" placeholder="Невідомо"'));

function portionFields(item) {
  const suffix = item ? '-' + item.id : '';
  const portion = item || threonateServing;
  return '<div class="pair">' +
    field('Порція', input('dose' + suffix, portion.dose, 'text', 'placeholder="Капсули тощо"')) +
    mgField('mg' + suffix, portion.magnesiumMg, 'Магній, мг') + '</div>';
}

function recentDays(today, name) {
  const recent = Array.from({ length: 7 }, (_, k) => {
    const date = shift(today, k - 6);
    const label = formatDate(date, { weekday: 'short', day: 'numeric', month: 'long' });
    return '<label><input type="checkbox" name="' + e(name) + '" value="' + date + '" aria-label="' + e(label) +
      '"><span>' + formatDate(date, { weekday: 'short' }) + '<b>' + Number(date.slice(-2)) + '</b></span></label>';
  }).join('');
  return '<div class="mg-days">' + recent + '</div>';
}

export function magnesiumForm(journal, today) {
  const { config, version } = revisionAt(journal, today);
  const items = magnesiumItems(config);
  const existing = items.filter((i) => i.type === 'check').map((item) => {
    const course = config.courses.find((k) => k.id === item.courseId);
    if (course && !course.confirmed) return '';
    const category = config.categories.find((c) => c.id === item.category);
    return '<div class="mg-portion"><h3>' + e(item.name) + '</h3><small>' + e(category?.name) + '</small>' +
      (doseChange(course, item, today)
        ? button('course-edit', 'Змінити дозування за датами', { id: course.id })
        : portionFields(item) +
          (isCitrate(item) ? '<div class="mg-citrate"><small>Для етикетки 150 мг на капсулу</small>' +
            '<div class="inline-actions">' + button('citrate', '1 капсула', { id: item.id, value: '1' }) +
            button('citrate', '2 капсули', { id: item.id, value: '2' }) + '</div></div>' +
            '<div><small>Додати прийоми або уточнити кількість у відмічені дні</small>' +
            recentDays(today, 'taken-' + item.id) + '</div>' : '')) + '</div>';
  }).join('');
  const addition = items.some(isThreonate) ? '' :
    check('add', 'Додати ' + threonate, !existing) +
    '<fieldset class="editor mg-add"><small>Порція з етикетки Magnesium Advanced. Перевір свої дані.</small>' +
    portionFields() +
    field('Коли відмічати', select('category', [
      ['day', 'Протягом дня · без прив’язки до часу'], ['evening', 'Вечірня рутина'],
    ], 'day')) +
    '<div><h3>Уже приймала</h3><p class="muted">Обери лише дні фактичного прийому за останній тиждень.</p>' +
    recentDays(today, 'taken') + '</div>' +
    '<div class="pair">' + field('Початок', input('start', today, 'date', 'required')) +
    field('Частота', select('frequency', [
      ['daily', 'Щодня'], ['weekdays', 'У вибрані дні тижня'],
    ], 'daily')) + '</div>' +
    '<div data-mg-past>' + field('Порція в обрані дні', select('past', [
      ['', 'Обери кількість'], ['1', '1 капсула · ≈ 48,3 мг'], ['2', '2 капсули · ≈ 96,7 мг'],
      ['same', 'Як у плані'], ['unknown', 'Кількість невідома'],
    ], '')) + '</div><small data-mg-schedule></small></fieldset>';
  return form('magnesium', '',
    input('version', version, 'hidden') + input('today', today, 'hidden') +
    '<p class="muted">Вкажи елементарний магній за всю порцію. Якщо кількість невідома, залиш поле «Магній, мг» порожнім. День усе одно зарахується.</p>' +
    button('mg-week-paste', 'Вставити записи за тиждень', { symbol: 'calendar' }) +
    addition + (existing ? '<p class="small-muted">Порції діють для нових відміток. У вибрані дні можна додати відсутню кількість. Уже відомі значення збережуться.</p>' + existing : ''),
    'Зберегти');
}

export function newSupplementForm(config, day) {
  const categories = config.categories.filter((c) => !['notes', 'macros'].includes(c.id));
  return form('new-supplement', '',
    input('group', 'supplement', 'hidden') + input('type', 'check', 'hidden') + input('rule', 'daily', 'hidden') +
    field('Назва добавки', input('name', '', 'text', 'required maxlength="160" placeholder="Наприклад, Omega-3"')) +
    field('Порція', input('dose', '', 'text', 'placeholder="За бажанням"')) +
    '<div data-item-mg>' + mgField('magnesiumMg', '') + '</div>' +
    field('Коли відмічати', select('category', categories.map((c) => [c.id, c.name]), 'day')) +
    field('Щодня з дати', input('start', day, 'date', 'required')) +
    check('taken', 'Одразу відмітити прийом у перший день', false), 'Додати');
}

export function itemForm(config, item, courseId = '') {
  const course = config.courses.find((k) => k.id === (item?.courseId || courseId));
  const i = item || {
    name: course?.name || '',
    group: course ? 'supplement' : 'habit',
    type: 'check',
    category: course ? 'breakfast' : 'morning',
  };
  const r = i.rule || {
    kind: 'daily',
  };
  return form(
    'item',
    item?.id || '',
    field('Назва', input('name', itemName(i), 'text', 'required maxlength="160"')) +
      field(
        'Категорія',
        select(
          'category',
          config.categories.map((k) => [k.id, k.name]),
          i.category,
        ),
      ) +
      field('Група', select('group', Object.entries(groups), i.group)) +
      field(
        'Курс добавки',
        select(
          'courseId',
          [
            ['', 'Без курсу'],
            ...config.courses.filter((k) => k.protocolId === config.protocolId).map((k) => [k.id, k.name]),
          ],
          course?.id || '',
        ),
      ) +
      '<div class="pair">' +
      field('Тип поля', select('type', Object.entries(types), i.type)) +
      field('Одиниця', input('unit', i.unit)) +
      '</div>' +
      field('Ціль', input('target', i.target)) +
      field('Дозування', input('dose', i.dose)) +
      '<div data-item-mg>' + mgField('magnesiumMg', i.magnesiumMg) + '</div>' +
      (i.cycleMin
        ? field('Починаючи з дня циклу', input('intakeCycleMin', i.cycleMin, 'number', 'min="1"'))
        : '') +
      field('Варіанти вибору через кому', input('options', (i.options || []).join(', '))) +
      field('Примітка', '<textarea name="note">' + e(i.note) + '</textarea>') +
      field(
        'Позиція в категорії',
        input(
          'position',
          item
            ? config.items.filter((x) => x.category === i.category).findIndex((x) => x.id === i.id) + 1
            : 99,
          'number',
          'required min="1"',
        ),
      ) +
      field('Частота', select('rule', Object.entries(rules), r.kind)) +
      '<div data-rule="weekdays">' +
      ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд']
        .map((n, idx) => check('week-' + idx, n, r.days?.includes(idx)))
        .join('') +
      '</div>' +
      '<div data-rule="weekly">' +
      field('Разів на тиждень', input('count', r.count || 1, 'number', 'min="1" max="7"')) +
      '</div>' +
      '<div data-rule="dates">' +
      field('Дати YYYY-MM-DD через кому', input('dates', (r.dates || []).join(', '))) +
      '</div>' +
      '<div data-rule="cycle" class="pair">' +
      field('Від дня циклу', input('cycleMin', r.min || 1, 'number', 'min="1"')) +
      field('До дня циклу', input('cycleMax', r.max || 28, 'number', 'min="1"')) +
      '</div>' +
      '<div class="pair">' +
      field('Початок', input('start', i.start, 'date')) +
      field('Завершення', input('end', i.end, 'date')) +
      '</div>' +
      '<small>Новий пункт без курсу з’явиться в планах від дати початку, навіть у минулому. Кожне виконання відмічайте окремо.</small>' +
      check('archived', 'Архівувати пункт', i.archived),
  );
}
export function itemValues(fields, config, old) {
  const get = (k) => String(fields.get(k) || '').trim(),
    kind = get('rule'),
    r = {
      kind,
    };
  if (kind === 'weekdays') {
    r.days = [0, 1, 2, 3, 4, 5, 6].filter((n) => fields.has('week-' + n));
    if (!r.days.length) throw Error('Оберіть дні тижня.');
  }
  if (kind === 'weekly') {
    r.count = Number(get('count'));
    if (!Number.isInteger(r.count) || r.count < 1 || r.count > 7) throw Error('Вкажіть від 1 до 7 разів.');
  }
  if (kind === 'dates') {
    r.dates = get('dates')
      .split(',')
      .map((d) => d.trim());
    if (!r.dates.every(validDate)) throw Error('Перевірте дати у форматі YYYY-MM-DD.');
  }
  if (kind === 'cycle') {
    r.min = Number(get('cycleMin'));
    r.max = Number(get('cycleMax'));
    if (!r.min || r.max < r.min) throw Error('Перевірте діапазон днів циклу.');
  }
  if (kind === 'period' && (!get('start') || !get('end')))
    throw Error('Вкажіть початок і завершення періоду.');
  if (get('start') && get('end') && get('end') < get('start'))
    throw Error('Завершення має бути після початку.');
  const options = get('options')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  if (!get('name') || (get('type') === 'select' && !options.length))
    throw Error('Заповніть назву й варіанти для поля вибору.');
  const magnesiumMg = get('type') === 'check' && isMagnesium({ name: get('name'), group: get('group') })
    ? readMg(get('magnesiumMg')) : undefined;
  return {
    ...withMg(old, magnesiumMg),
    ...(old?.cycleMin
      ? {
          cycleMin: Number(get('intakeCycleMin')) || undefined,
        }
      : {}),
    id: old?.id || 'i-' + crypto.randomUUID(),
    name: get('name'),
    category: get('category'),
    group: get('group'),
    type: get('type'),
    unit: get('unit'),
    target: get('target'),
    dose: get('dose'),
    note: get('note'),
    courseId: get('courseId'),
    protocolId: get('courseId') ? config.protocolId : '',
    options,
    rule: r,
    start: get('start'),
    end: get('end'),
    archived: fields.has('archived'),
  };
}
export function courseForm(config, course, day) {
  const k = course || {
    id: '',
    name: '',
    months: 3,
    doseChanges: [],
  };
  const items = k.id ? config.items.filter((i) => i.courseId === k.id) : [];
  const end = k.end || (k.months && k.start ? shift(addMonths(k.start, k.months), -1) : '');
  const dependencies = config.courses.filter(
    (other) => other.id !== k.id && other.protocolId === config.protocolId,
  );
  const dependencyEditor =
    '<details class="conditions"><summary>Умови початку курсу</summary><p class="small-muted">Відлік від підтвердженого початку кожного обраного курсу.</p>' +
    field('Інтервал, днів', input('delayDays', k.delayDays ?? '', 'number', 'min="0" step="1"')) +
    dependencies
      .map((other) => check('after-' + other.id, other.name, k.afterCourses?.includes(other.id)))
      .join('') +
    '</details>';
  let doseHint = '';
  if (k.id === 'd3-k2' && k.start && !k.doseChanges.length) {
    doseHint = button('fill-dose-stage', 'Підставити 3 краплі з ' + addMonths(k.start, 1), {
      id: k.id,
      value: addMonths(k.start, 1),
      cls: 'soft',
    });
  }
  return (
    form(
      'course',
      k.id,
      field('Назва курсу', input('name', k.name, 'text', 'required maxlength="160"')) +
        (k.note ? '<p class="notice">' + e(k.note) + '</p>' : '') +
        '<div class="pair">' +
        field('Дата початку', input('start', k.start, 'date')) +
        field('Дата завершення', input('end', k.end, 'date')) +
        '</div>' +
        '<div class="pair">' +
        field('Тривалість, місяців', input('months', k.months, 'number', 'min="0" max="120"')) +
        field('Одиниця', input('unit', k.unit)) +
        '</div>' +
        (end ? '<p class="small-muted">Заплановане завершення · ' + e(end) + '</p>' : '') +
        dependencyEditor +
        field('Умови та примітки', '<textarea name="note" rows="3">' + e(k.note) + '</textarea>') +
        (k.needsClarification
          ? check('clarified', 'Підтверджую узгоджений інтервал після TUDCA', k.clarified)
          : '') +
        check('confirmed', 'Підтверджую дату початку та умови курсу', k.confirmed) +
        (k.id && items.length && (!k.confirmed || k.start < day)
          ? check('backfill', 'Додати прийоми в минулі плани від дати початку', false)
          : '') +
        check('paused', 'Призупинити курс', k.paused) +
        (k.cycles ? field('Тривалість у циклах', input('cycles', k.cycles, 'number', 'min="1"')) : '') +
        (k.reminderDaysAfter
          ? check(
              'reminderEnabled',
              'Показати в щоденнику запланований аналіз через 5 днів після завершення',
              k.reminderEnabled,
            )
          : '') +
        (items.length
          ? '<h3>Дозування за датами</h3>' +
            k.doseChanges
              .map(
                (v) =>
                  '<div class="fact"><span>' +
                  e(v.date) +
                  ' · ' +
                  e(items.find((i) => i.id === v.intakeId)?.name || 'Усі прийоми') +
                  '</span><b>' +
                  e(v.dose) +
                  (v.magnesiumMg ? ' · ' + e(v.magnesiumMg) + ' мг магнію' : '') +
                  '</b></div>',
              )
              .join('') +
            field(
              'Прийом',
              select(
                'intakeId',
                items.map((i) => [
                  i.id,
                  config.categories.find((t) => t.id === i.category)?.name + ' · ' + (i.dose || i.name),
                ]),
                items[0].id,
              ),
            ) +
            doseHint +
            '<div class="pair">' +
            field('Зміна з дати', input('doseDate', '', 'date')) +
            field('Нове дозування', input('newDose', '', 'text', 'placeholder="Напр. 3 краплі"')) +
            '</div>' +
            (items.some(isMagnesium) ? mgField('newMg', '', 'Магній у новій порції, мг') : '')
          : ''),
    ) +
    (k.id
      ? '<div class="editor extra"><div class="section-title"><h3>Окремі прийоми</h3>' +
        button('add-intake', 'Додати', {
          id: k.id,
          symbol: 'plus',
        }) +
        '</div>' +
        items
          .map((i) =>
            settingsLink(
              'item-edit',
              i.name,
              config.categories.find((t) => t.id === i.category)?.name + ' · ' + (i.dose || ''),
              i.id,
              'pill',
            ),
          )
          .join('') +
        '</div>'
      : '')
  );
}
export function applyCourse(fields, config, id) {
  const old = config.courses.find((k) => k.id === id),
    get = (k) => String(fields.get(k) || '').trim();
  const k = {
    ...old,
    id: id || 'c-' + crypto.randomUUID(),
    protocolId: config.protocolId,
    name: get('name'),
    note: get('note'),
    unit: get('unit'),
    start: get('start'),
    end: get('end'),
    months: Number(get('months')),
    confirmed: fields.has('confirmed'),
    paused: fields.has('paused'),
    doseChanges: [...(old?.doseChanges || [])],
  };
  k.afterCourses = config.courses
    .filter((other) => other.id !== id && fields.has('after-' + other.id))
    .map((other) => other.id);
  k.delayDays = Number(get('delayDays') || 0);
  if (k.needsClarification) k.clarified = fields.has('clarified');
  if (!k.name || (k.confirmed && !k.start)) throw Error('Вкажіть назву й підтверджену дату початку курсу.');
  if (k.end && k.start && k.end < k.start) throw Error('Перевірте дату завершення.');
  if (k.confirmed && !k.paused && k.afterCourses.length) {
    for (const id of k.afterCourses) {
      const prior = config.courses.find((p) => p.id === id);
      if (!prior?.confirmed || !prior.start || distance(prior.start, k.start) < k.delayDays)
        throw Error(
          'Перевірте підтверджену дату початку ' +
            (prior?.name || id) +
            ' та інтервал ' +
            k.delayDays +
            ' днів.',
        );
    }
  }
  if (k.confirmed && k.needsClarification && (!k.clarified || k.delayDays < 1)) {
    throw Error('Уточніть інтервал у днях в умовах початку курсу та підтвердьте його.');
  }
  if (k.cycles) k.cycles = Number(get('cycles'));
  if (k.reminderDaysAfter) k.reminderEnabled = fields.has('reminderEnabled');
  if (get('doseDate') || get('newDose') || get('newMg')) {
    if (!validDate(get('doseDate')) || !get('newDose'))
      throw Error('Для зміни дозування вкажіть дату й дозування.');
    const intakeId = get('intakeId'),
      date = get('doseDate');
    k.doseChanges = k.doseChanges.filter((v) => v.date !== date || v.intakeId !== intakeId);
    k.doseChanges.push(withMg({
      date,
      intakeId,
      dose: get('newDose'),
    }, readMg(get('newMg'))));
    k.doseChanges.sort((a, b) => a.date.localeCompare(b.date));
  }
  if (old) {
    for (const intake of config.items.filter(
      (item) => item.courseId === k.id && item.group === 'supplement',
    )) {
      if (intake.name === old.name) intake.name = k.name;
      if (intake.unit === old.unit) intake.unit = k.unit;
    }
    Object.assign(old, k);
  } else config.courses.push(k);
  return k.id;
}
export function categoryForm(config, category) {
  return form(
    'category',
    category?.id || '',
    field('Назва', input('name', category?.name, 'text', 'required maxlength="100"')) +
      field('Коротка назва', input('short', category?.short)) +
      check('chronological', 'Включити в послідовність блоків', category?.chronological ?? true) +
      field('Прив’язка до розкладу', select('anchor', Object.entries(anchors), category?.anchor || 'wake')) +
      field(
        'Зсув у хвилинах (до / після)',
        input('offset', category?.offset || 0, 'number', 'min="-1440" max="1440" required'),
      ) +
      field(
        'Мінімальний інтервал до наступної події, хв',
        input('minBeforeNext', category?.minBeforeNext || 0, 'number', 'min="0" max="1440"'),
      ) +
      field(
        'Позиція',
        input(
          'position',
          category ? config.categories.indexOf(category) + 1 : config.categories.length + 1,
          'number',
          'required min="1"',
        ),
      ),
  );
}
