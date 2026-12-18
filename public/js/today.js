import {
  plan,
  timeline,
  chooseBlock,
  recordAt,
  fluid,
  clock,
  mins,
  zoned,
  amount,
  mealProtein,
  formatDate,
  shift,
  addMonths,
} from './model.js';
import { e, icon, button, ib, seg, row, groups, dateHeader, empty, sectionIcon, num } from './ui.js';
import { invitations } from './recap-data.js';

function dayLinks(dayPlan, day, today) {
  const sections = new Set(dayPlan.items.map((item) => item.category));
  const links = dayPlan.categories.filter((c) => sections.has(c.id)).map((c) =>
    button('jump-section', c.short || c.name, { id: c.id, cls: 'day-link' }));
  if (!links.length) return '';
  const date = day === today ? '' : button('pick-date', formatDate(day, { day: 'numeric', month: 'short' }),
    { cls: 'link-date' });
  return '<nav class="day-links" aria-label="Перейти до розділу дня">' + date + '<div>' + links.join('') +
    '</div>' + ib('find', '', 'search', 'Знайти пункт') + '</nav>';
}

function waterCard(journal, day, dayPlan, view) {
  const item = dayPlan.items.find((i) => i.id === 'water');
  if (!item || item.type !== 'number') return '';
  const total = fluid(journal, day),
    goal = Number(item.target),
    ratio = goal > 0 ? Math.min(1, (total || 0) / goal) : 0;
  return (
    '<section class="card water-card" id="water-card"><div class="tile-title"><span class="icon-tile blue">' +
    icon('drop') +
    '</span><h2>Вода й рідина</h2>' +
    ib('edit-entry', 'water', 'pen', 'Ввести об’єм води') +
    '</div><div class="water-value">' +
    (total == null ? '—' : num(total)) +
    ' <span>мл</span></div><p class="muted water-goal">' +
    (goal > 0 ? 'Ціль · ' + num(goal) + ' мл' : 'Об’єм за день') +
    '</p>' +
    '<div class="meter blue-meter"><i style="width:' +
    ratio * 100 +
    '%"></i></div><div class="quick-water">' +
    [150, 250, 500]
      .map((v) =>
        button('water', '+ ' + v + ' мл', {
          value: String(v),
          cls: 'water-btn',
        }),
      )
      .join('') +
    '</div>' +
    (view.waterUndo?.date === day &&
    view.waterUndo.after?.updated === recordAt(journal, day, 'water')?.updated
      ? button('undo-water', 'Скасувати останнє додавання', {
          cls: 'text-btn',
        })
      : '') +
    (Number.isFinite(amount(journal, day, 'tea'))
      ? '<small>Враховано чай · ' + num(amount(journal, day, 'tea')) + ' чаш.</small>'
      : '') +
    '</section>'
  );
}
function rhythm(journal, day, dayPlan, blocks, active) {
  return (
    '<section class="card rhythm"><div class="tile-title"><span class="icon-tile">' +
    icon('clock') +
    '</span><h2>Ритм дня</h2>' +
    ib('edit-schedule', '', 'pen', 'Змінити розклад') +
    '</div><div class="rhythm-list">' +
    ['morning', 'breakfast', 'lunch', 'dinner', 'bed']
      .map((id) => {
        const b = blocks.find((b) => b.id === id);
        if (!b || !b.rows.length) return '';
        return (
          '<button class="rhythm-row ' +
          (active?.id === id ? 'current' : '') +
          '" data-act="block" data-id="' +
          id +
          '"><i></i><span>' +
          e(b.short || b.name) +
          '</span><time>' +
          clock(b.at) +
          '</time></button>'
        );
      })
      .join('') +
    '</div></section>'
  );
}
function nowBody(journal, day, dayPlan, view, blocks, active, nowM) {
  if (!active)
    return '<section class="card padded">' + empty('На цю дату немає запланованих блоків.') + '</section>';
  const list = blocks.filter((b) => b.rows.length),
    pos = list.indexOf(active);
  const completed = active.rows.filter((i) => recordAt(journal, day, i.id));
  const done = completed.filter((i) => recordAt(journal, day, i.id).status === 'done');
  const dismissed = completed.filter((i) => recordAt(journal, day, i.id).status !== 'done');
  const visible = active.rows.filter(
    (i) => !view.hideDone || !recordAt(journal, day, i.id) || (i.group === 'food' && i.type !== 'check'),
  );
  const further = list[pos + 1],
    earlier = list.slice(0, pos).filter((b) => b.left);
  const title = active.short || active.name;
  return (
    '<section class="card focus-card"><div class="focus-head"><img src="/art/olive-branch.svg" class="branch" alt=""><div class="focus-copy"><div class="block-tag">' +
    icon(sectionIcon(active.id), 15) +
    ' ' +
    (active.conflict ? 'Уточнити час' : nowM < active.at ? 'Заплановано' : 'Зараз') +
    '<span>·</span>' +
    clock(active.at) +
    '</div><h2>' +
    e(title) +
    '</h2><p>' +
    e(active.name !== title ? active.name + ' · ' : '') +
    'Залишилось ' +
    active.left +
    ' із ' +
    active.rows.filter((i) => !i.mealExtra).length +
    '</p></div></div>' +
    '<div class="focus-list">' +
    (visible.length
      ? groups(journal, day, visible)
      : '<div class="finished">' + icon('check') + ' Блок завершено</div>') +
    '</div>' +
    '<div class="focus-foot"><details ' +
    (view.doneOpen ? 'open' : '') +
    ' data-fold="done"><summary>' +
    icon('check', 16) +
    ' Виконані <b>' +
    done.length +
    '</b></summary>' +
    (done.map((i) => row(journal, day, i)).join('') || empty('Тут з’являться виконані дії.')) +
    (dismissed.length
      ? '<h4 class="list-sub">Інші відмітки</h4>' + dismissed.map((i) => row(journal, day, i)).join('')
      : '') +
    '</details>' +
    '<div class="block-arrows">' +
    button('block', 'Попередній блок', {
      id: list[pos - 1]?.id,
      symbol: 'left',
      only: true,
      cls: 'mini',
      attrs: pos === 0 ? 'disabled' : '',
    }) +
    button('block', 'Наступний блок', {
      id: further?.id,
      symbol: 'right',
      only: true,
      cls: 'mini',
      attrs: further ? '' : 'disabled',
    }) +
    '</div></div></section>' +
    (further
      ? '<section class="next-section"><h3>Далі за планом</h3><button class="card next-card" data-act="block" data-id="' +
        e(further.id) +
        '"><span class="icon-tile">' +
        icon(sectionIcon(further.id)) +
        '</span><span><b>' +
        e(further.name) +
        '</b><small>' +
        (further.conflict ? 'Уточнити час' : clock(further.at)) +
        ' · ' +
        e(further.rows[0].name) +
        '</small></span>' +
        icon('right', 17) +
        '</button></section>'
      : '') +
    (earlier.length
      ? '<details class="card remaining" ' +
        (view.earlierOpen ? 'open' : '') +
        ' data-fold="earlier"><summary>' +
        icon('layers', 18) +
        ' Залишилось у попередніх блоках <b>' +
        earlier.reduce((a, b) => a + b.left, 0) +
        '</b></summary>' +
        earlier
          .map((b) =>
            button('block', b.name + ' · ' + b.left, {
              id: b.id,
              cls: 'sub-link',
            }),
          )
          .join('') +
        '</details>'
      : '')
  );
}
function fullBody(journal, day, dayPlan, view, blocks) {
  const labels = [
    ['all', 'Усі'],
    ['left', 'Залишилось'],
    ['done', 'Виконані'],
    ['supplement', 'Добавки'],
    ['habit', 'Звички'],
  ];
  const filters =
    '<div class="filters">' +
    labels
      .map(([k, n]) =>
        button('filter', n, {
          value: k,
          cls: 'filter ' + (view.filter === k ? 'sel' : ''),
        }),
      )
      .join('') +
    '</div>';
  const proteins = mealProtein(journal, day);
  const subtotal = proteins.count
    ? '<p class="subtotal">Білок із внесених прийомів їжі · ' +
      num(proteins.total) +
      ' г (' +
      proteins.count +
      ' із 3)</p>'
    : '';
  const sections = dayPlan.categories
    .map((c) => {
      const all = dayPlan.items.filter((i) => i.category === c.id);
      const rows = all.filter(
        (i) =>
          view.filter === 'all' ||
          (view.filter === 'left'
            ? !i.mealExtra && !recordAt(journal, day, i.id)
            : view.filter === 'done'
              ? recordAt(journal, day, i.id)?.status === 'done'
              : i.group === view.filter),
      );
      if (!rows.length) return '';
      const b = blocks.find((b) => b.id === c.id);
      return (
        '<details class="card plan-block" data-fold="cat-' +
        c.id +
        '" ' +
        (view.collapsed.has(c.id) ? '' : 'open') +
        '><summary><span class="icon-tile">' +
        icon(sectionIcon(c.id)) +
        '</span><span><b>' +
        e(c.name) +
        '</b><small>' +
        (b ? (b.conflict ? 'Уточнити час' : clock(b.at)) + ' · ' : '') +
        'Виконано ' +
        all.filter((i) => recordAt(journal, day, i.id)?.status === 'done').length +
        ' · залишилось ' +
        all.filter((i) => !i.mealExtra && !recordAt(journal, day, i.id)).length +
        '</small></span>' +
        icon('down', 17) +
        '</summary>' +
        (c.id === 'macros' ? subtotal : '') +
        groups(journal, day, rows) +
        '</details>'
      );
    })
    .join('');
  return filters + (sections || empty('За цим фільтром пунктів немає.'));
}
export function todayView(journal, view) {
  const d = view.date,
    p = plan(journal, d),
    blocks = timeline(journal, d, p),
    now = zoned(journal.settings.zone);
  const nowM = d === now.date ? mins(now.time) : 0,
    active = chooseBlock(blocks, nowM, view.manual, journal.settings.autoNext);
  view.active = active?.id;
  view.hideDone = journal.settings.hideDone;
  const protocol = p.config.protocols.find((k) => k.id === p.config.protocolId);
  const courses = p.config.courses.filter((k) => k.protocolId === p.config.protocolId);
  const pending = courses.filter((k) => !k.confirmed).length;
  const reminders = p.config.courses.filter(
    (c) =>
      c.protocolId === p.config.protocolId &&
      c.confirmed &&
      !c.paused &&
      c.reminderEnabled &&
      c.start &&
      shift(c.end || shift(addMonths(c.start, c.months), -1), c.reminderDaysAfter) === d,
  );
  return (
    dateHeader(journal, d, 'Мій день') +
    '<div class="dashboard"><div class="main-col"><div class="modebar">' +
    seg(
      'mode',
      [
        ['now', 'Зараз', 'sun'],
        ['all', 'Увесь день', 'list'],
      ],
      view.mode,
    ) +
    (view.manual && view.mode === 'now'
      ? button('automatic-block', 'За розкладом', {
          cls: 'text-btn',
        })
      : '') +
    (p.items.some((i) => i.id === 'water' && i.type === 'number')
      ? '<div class="mobile-water">' + button('water-jump', 'Вода', {
          cls: 'water-open', symbol: 'drop', attrs: 'aria-label="Вода й рідина"',
        }) + button('water', '+250 мл', {
          value: '250', cls: 'water-add', attrs: 'aria-label="Додати 250 мл води"',
        }) + '</div>'
      : '') +
    '</div>' +
    dayLinks(p, d, now.date) +
    reminders.map(() => '<p class="notice">Запланований аналіз гомоцистеїну · MethylGuard</p>').join('') +
    (view.mode === 'now'
      ? nowBody(journal, d, p, view, blocks, active, nowM)
      : fullBody(journal, d, p, view, blocks)) +
    (pending
      ? '<button class="protocol-link" data-act="show-protocol">' +
        icon('book', 16) +
        '<span>' +
        e(protocol?.name) +
        ' · очікують підтвердження: ' +
        pending +
        '</span>' +
        icon('right', 14) +
        '</button>'
      : '') +
    '</div>' +
    '<aside class="side-col">' +
    waterCard(journal, d, p, view) +
    (d === now.date ? invitations(journal, d).map(({ period, date, title }) =>
      '<button class="card recap-link" data-act="recap-open" data-id="' + period + '" data-value="' + date + '">' +
      icon('sun', 26) + '<span><small>Твої підсумки</small><b>' + e(title) + '</b></span>' +
      icon('right', 18) + '</button>').join('') : '') +
    rhythm(journal, d, p, blocks, active) +
    (p.items.some((i) => i.id === 'day-note')
      ? '<button class="card note-short" data-act="edit-entry" data-id="day-note"><span class="icon-tile">' +
        icon('note') +
        '</span><span><b>Нотатки дня</b><small>' +
        e(amount(journal, d, 'day-note') || 'Додати запис') +
        '</small></span>' +
        icon('right', 16) +
        '</button>'
      : '') +
    '</aside></div>'
  );
}
