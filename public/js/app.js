import {
  plan,
  recordAt,
  writeRecord,
  revisionAt,
  editConfig,
  backfillCourse,
  zoned,
  monthShift,
  shift,
  distance,
  validDate,
  amount,
  cycleDay,
  timeline,
  canMarkMeal,
  isGrain,
  isMealProtein,
  isLegacyCarbs,
  formatDate,
  present,
} from './model.js';
import { isMagnesium, readMg, recordedMg, saveMagnesium, threonateServing, citrateServing } from './magnesium.js';
import { weekDraft, weekForm, refreshWeek, saveWeek } from './week.js';
import { proteinForm, proteinHistory, proteinValue, refreshProtein } from './protein-editor.js';
import { findForm, filterResults } from './find.js';
import { watchUpdates, checkForUpdate } from './updates.js';
import { transact, subscribe, readBackup, exportCSV } from './storage.js';
import { backupControls } from './backups.js';
import {
  e,
  navHTML,
  icon,
  button,
  ib,
  field,
  input,
  formEnd,
  valueForm,
  refreshGrain,
  refreshProteinRow,
  num,
  dayText,
  statusLabel,
} from './ui.js';
import { todayView } from './today.js';
import { calendarView, statsView } from './history.js';
import { bindRecaps } from './recap.js';
import { recapRange } from './recap-data.js';
import {
  settingsView,
  scheduleForm,
  categoryForm,
  itemForm,
  newSupplementForm,
  itemValues,
  courseForm,
  applyCourse,
  magnesiumForm,
  mgField,
} from './settings.js';
const app = document.querySelector('#app'),
  nav = document.querySelector('#nav'),
  dialog = document.querySelector('#dialog'),
  message = document.querySelector('#toast');
let journal,
  toastTimer,
  actualDate,
  imported = null,
  entryDate = null;
const drafts = new Map();
bindRecaps(app);
const view = {
  date: '',
  month: '',
  tab: 'today',
  mode: 'now',
  manual: null,
  active: null,
  collapsed: new Set(),
  filter: 'all',
  doneOpen: false,
  earlierOpen: false,
  calendarMode: 'month',
  tableGroup: 'supplement',
  period: 'week',
  recapDate: '',
  metric: 'water',
  regGroup: 'habit',
  settingsTab: 'protocol',
  waterUndo: null,
  undo: null,
  from: '',
  to: '',
};
const currentDate = () => zoned(journal.settings.zone).date;
const config = () => revisionAt(journal, currentDate()).config;
function findItem(day, id, state = journal) {
  return plan(state, day).items.find((i) => i.id === id);
}
function notify(msg, undo = false) {
  clearTimeout(toastTimer);
  message.innerHTML =
    '<span>' +
    e(msg) +
    '</span>' +
    (undo
      ? button('undo', 'Скасувати', {
          cls: 'toast-action',
        })
      : '');
  message.classList.add('show');
  toastTimer = setTimeout(() => message.classList.remove('show'), undo ? 8500 : 5000);
}
function fail(err) {
  const msg = err instanceof Error ? err.message : String(err);
  if (dialog.open) {
    let box = dialog.querySelector('.error');
    if (!box) {
      box = document.createElement('p');
      box.className = 'error';
      box.setAttribute('role', 'alert');
      dialog.querySelector('.dialog-head').after(box);
    }
    box.textContent = msg;
    box.scrollIntoView({
      block: 'nearest',
    });
  } else notify(msg);
}
function restoreDraft(f) {
  const draft = drafts.get(f.dataset.date + '/' + f.dataset.id);
  if (!draft) return;
  for (const [key, val] of draft) if (f.elements[key]) f.elements[key].value = val;
  const saved = recordAt(journal, f.dataset.date, f.dataset.id);
  if (f.elements.grainBasis) refreshGrain(f, saved);
  if (f.classList.contains('protein-value')) refreshProteinRow(f, saved);
}
function render() {
  const strip = app.querySelector('.day-links > div');
  const scrollLeft = strip?.scrollLeft || 0;
  const focus = document.activeElement,
    focusForm = focus?.closest('form[data-form="value"]');
  const focusKey = focusForm && [focusForm.dataset.date, focusForm.dataset.id, focus.name];
  const selection =
    focusKey && focus.tagName === 'TEXTAREA' ? [focus.selectionStart, focus.selectionEnd] : null;
  app.innerHTML = {
    today: todayView,
    calendar: calendarView,
    stats: statsView,
    settings: settingsView,
  }[view.tab](journal, view);
  nav.innerHTML = navHTML(view.tab);
  const newStrip = app.querySelector('.day-links > div');
  if (newStrip) newStrip.scrollLeft = scrollLeft;
  document.title =
    {
      today: 'Мій день',
      calendar: 'Календар',
      stats: 'Моя динаміка',
      settings: 'Налаштування',
    }[view.tab] + ' · My Health Tracker';
  for (const f of app.querySelectorAll('form[data-form="value"]')) {
    restoreDraft(f);
    if (
      focusKey &&
      f.dataset.date === focusKey[0] &&
      f.dataset.id === focusKey[1] &&
      f.elements[focusKey[2]]
    ) {
      const replacement = focusKey[2] === 'grainBasis' ? f.querySelector('[name="grainBasis"]:checked') : f.elements[focusKey[2]];
      replacement.focus({
        preventScroll: true,
      });
      if (selection) replacement.setSelectionRange(...selection);
    }
  }
}
// A local display preference only. Don't persist jumps to a section or a past day.
function preferredDayMode() {
  try { return localStorage.getItem('tracker-day-mode') === 'all' ? 'all' : 'now'; }
  catch { return 'now'; }
}
function selectDate(day) {
  if (!validDate(day)) throw Error('Перевірте дату.');
  view.date = day;
  view.month = day.slice(0, 7) + '-01';
  view.manual = null;
  view.earlierOpen = false;
  view.doneOpen = false;
  view.collapsed.clear();
  view.filter = 'all';
  if (view.tab === 'today') view.mode = day === currentDate() ? preferredDayMode() : 'all';
}
function showFullDay() {
  view.mode = 'all';
  view.filter = 'all';
  view.collapsed.clear();
}
function route() {
  const tab = location.hash.slice(1);
  const draft = tab.startsWith('week=') ? tab.slice(5) : '';
  if (draft) history.replaceState(null, '', location.pathname + '#today');
  view.tab = ['today', 'calendar', 'stats', 'settings'].includes(tab) ? tab : 'today';
  render();
  window.scrollTo(0, 0);
  if (draft) {
    try {
      openWeek(currentDate(), weekDraft(draft, currentDate()), false, true);
    } catch (error) {
      openWeek(currentDate());
      fail(error);
    }
  }
}
function show(title, html, d = view.date) {
  entryDate = d;
  dialog.innerHTML =
    '<div class="dialog-head"><h2 id="dialog-title">' +
    e(title) +
    '</h2>' +
    ib('close', '', 'close', 'Закрити') +
    '</div><div class="dialog-body">' +
    html +
    '</div>';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  ruleVisibility();
  magnesiumFields();
}
function magnesiumFields() {
  const itemField = dialog.querySelector('[data-item-mg]');
  if (itemField) {
    const data = new FormData(itemField.closest('form'));
    itemField.hidden = data.get('type') !== 'check' ||
      !isMagnesium({ name: data.get('name'), group: data.get('group') });
  }
  const section = dialog.querySelector('.mg-add');
  if (!section) return;
  const form = section.form;
  section.disabled = section.hidden = !form.elements.add.checked;
  if (section.hidden) return;
  const dates = new FormData(form).getAll('taken').sort();
  section.querySelector('[data-mg-past]').hidden = !dates.length;
  const preset = form.elements.dose.value.trim() === threonateServing.dose &&
    Number(form.elements.mg.value) === threonateServing.magnesiumMg;
  for (const opt of form.elements.past.options)
    if (['1', '2'].includes(opt.value)) opt.disabled = !preset;
  if (form.elements.past.selectedOptions[0]?.disabled) form.elements.past.value = '';
  const start = form.elements.start;
  if (dates.length && dates[0] < start.value) start.value = dates[0];
  const frequency = form.elements.frequency.value === 'daily' ? 'щодня' :
    dates.map((d) => formatDate(d, { weekday: 'short' })).join(', ') || 'обери дні вище';
  section.querySelector('[data-mg-schedule]').textContent = 'План · ' + frequency +
    (dates.length ? '. Відмітки · ' + dates.map((d) => formatDate(d, { day: 'numeric', month: 'long' })).join(', ')
      : '. Без відміток про прийом.');
}
function setCitrate(form, id, n) {
  form.elements['dose-' + id].value = n === '1' ? '1 капсула' : n + ' капсули';
  form.elements['mg-' + id].value = Number(n) * citrateServing.magnesiumMg;
}
function openWeek(end = view.date, draft, paste, fromLink) {
  show('Магній за тиждень', weekForm(journal, currentDate(), end, draft, paste, fromLink));
  refreshWeek(dialog.querySelector('[data-form="mg-week"]'));
}
function ruleVisibility() {
  const kind = dialog.querySelector('select[name="rule"]')?.value;
  for (const el of dialog.querySelectorAll('[data-rule]')) {
    el.hidden = el.dataset.rule !== kind;
    for (const control of el.querySelectorAll('input')) control.disabled = el.hidden;
  }
}
function close() {
  if (dialog.open) dialog.close();
  imported = null;
  entryDate = null;
}
dialog.addEventListener('close', () => {
  if (!dialog.open) {
    dialog.querySelector('.finder')?.remove();
    for (const password of dialog.querySelectorAll('input[type="password"]')) password.value = '';
    imported = null;
    entryDate = null;
  }
});
const backups = backupControls({ view, show, close, notify, confirmRestore });
async function update(change, before) {
  journal = await transact(change, { before });
  render();
}
async function configure(change) {
  const d = currentDate();
  await update((state) => {
    editConfig(state, d, change);
  }, 'protocol');
}
function confirmRestore(data, source) {
  show(
    'Замінити дані на пристрої?',
    '<p>Поточну історію й налаштування буде замінено копією ' + e(source) +
      '.</p><p>Днів із записами · ' + Object.keys(data.records).length +
      '</p><p class="muted">Перед заміною збережемо поточні дані на цьому пристрої.</p>' +
      '<div class="form-actions">' + button('close', 'Скасувати', { cls: 'outline' }) +
      button('restore', 'Замінити та відновити', { cls: 'primary' }) + '</div>',
  );
  imported = data;
}
function entryEditor(id, day) {
  const i = findItem(day, id);
  if (!i) throw Error('Цей пункт не заплановано на обрану дату.');
  const r = recordAt(journal, day, id);
  const protein = isMealProtein(i);
  const target = isGrain(i) ? '' : i.dose || i.target;
  let html =
    '<p class="muted">' +
    e(dayText(day)) +
    ' · ' +
    e(r?.unmeasured ? 'Було без кількості' : r ? statusLabel[r.status] : 'Не відмічено') +
    '</p>' +
    (target ? '<p>' + e(target) + (i.target && i.type === 'number' ? ' ' + e(i.unit) : '') + '</p>' : '') +
    (i.note ? '<p class="muted">' + e(i.note) + '</p>' : '');
  if (protein) {
    const draft = new Map(drafts.get(day + '/' + id)).get('value');
    html = proteinForm(i, day, r, draft);
  } else if (i.type !== 'check') html += valueForm(journal, day, i);
  else
    html += button('editor-toggle', r?.status === 'done' ? 'Зняти відмітку' : 'Відмітити виконання', {
      id,
      value: day,
      cls: 'primary',
      symbol: 'check',
    });
  html +=
    '<div class="entry-actions">' +
    (canMarkMeal(i) && !r?.unmeasured
      ? button('meal-present', 'Було без кількості', { id, cls: isGrain(i) || protein ? 'soft' : 'primary', symbol: 'check' })
      : '') +
    button('set-status', 'Пропущено', {
      id,
      value: 'skipped',
    }) +
    button('set-status', i.naLabel || 'Не застосовується', {
      id,
      value: 'na',
    }) +
    (r
      ? button('set-status', 'Очистити запис', {
          id,
          value: 'clear',
          cls: 'outline',
        })
      : '') +
    '</div>';
  if (isGrain(i)) {
    const old = recordAt(journal, day, i.category + '-carbs');
    if (old && isLegacyCarbs(old.snapshot))
      html += '<p class="muted">Попередній запис «Вуглеводи» · ' +
        e(old.unmeasured ? 'Було без кількості' : old.status === 'done' ? old.value + ' г' : statusLabel[old.status]) +
        '. Збережено окремо від ваги круп.</p>';
  }
  if (r?.status === 'done' && isMagnesium(i) && i.type === 'check') {
    html += '<form class="editor extra" data-form="entry-mg" data-id="' + e(id) + '">' +
      input('updated', r.updated, 'hidden') + mgField('mg', recordedMg(r), 'Елементарний магній за цей прийом, мг') +
      '<button class="soft">Зберегти лише для цього дня</button></form>';
  }
  if (!r && (i.courseId === 'sbo-probiotic' || i.courseId === 'colostrum-collagen')) {
    const choices =
      i.courseId === 'sbo-probiotic'
        ? [
            ['beforeBreakfast', 'За годину до сніданку'],
            ['alternateSleep', 'За годину до сну'],
          ]
        : [
            ['between', 'Між сніданком та обідом'],
            ['breakfast', 'Із сніданком'],
            ['afterBreakfast', 'Після сніданку'],
          ];
    html +=
      '<div class="extra"><h3>Час цього прийому</h3>' +
      choices
        .filter(([k]) => k !== i.category)
        .map(([v, n]) =>
          button('move-intake', n, {
            id,
            value: v,
          }),
        )
        .join(' ') +
      '</div>';
  }
  show(i.name, html, day);
  if (protein) refreshProtein(dialog.querySelector('.protein-editor'), r);
  if (isGrain(i)) {
    const draft = drafts.get(day + '/' + id);
    const form = dialog.querySelector('form[data-form="value"]');
    if (draft) for (const [key, val] of draft) form.elements[key].value = val;
    refreshGrain(form, r);
  }
}
async function saveEntry(
  day,
  id,
  getValue,
  { status = 'done', eventDate = day, water = false, animate = false, grainBasis, grainName } = {},
) {
  let undo,
    nextItem,
    changed = false;
  const previousBlock = view.active;
  journal = await transact((state) => {
    const i = findItem(day, id, state);
    if (!i) throw Error('План змінився. Оновіть цей день.');
    const before = recordAt(state, day, id),
      val = getValue(before);
    nextItem = i;
    const snapshot =
      i.id === 'tea'
        ? {
            ...i,
            cupMl: before?.snapshot.cupMl ?? state.settings.teaMl,
          }
        : i;
    writeRecord(state, day, snapshot, val, status, eventDate, grainBasis, grainName);
    const after = recordAt(state, day, id);
    undo = {
      date: day,
      id,
      before,
      after,
    };
    changed = !!(before || after);
  });
  drafts.delete(day + '/' + id);
  if (dialog.open) close();
  if (
    animate &&
    journal.settings.hideDone &&
    view.mode === 'now' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    const row = app.querySelector('[data-row="' + id + '"]');
    if (row) {
      row.style.setProperty('--row-height', row.offsetHeight + 'px');
      row.classList.add('leaving');
      await new Promise((r) => setTimeout(r, 160));
    }
  }
  view.undo = undo;
  if (water) view.waterUndo = undo;
  if (
    view.tab === 'today' &&
    view.mode === 'now' &&
    view.date === day &&
    previousBlock &&
    journal.settings.autoNext
  ) {
    const blocks = timeline(journal, day),
      idx = blocks.findIndex((b) => b.id === previousBlock);
    if (view.manual && idx >= 0 && !blocks[idx].left && blocks[idx].rows.some((i) => i.id === id))
      view.manual = blocks.slice(idx + 1).find((b) => b.left && !b.conflict)?.id || previousBlock;
  }
  render();
  if (changed)
    notify(
      (water
        ? 'Додано воду'
        : nextItem.type === 'check' && undo.after?.status === 'done'
          ? 'Відмічено'
          : 'Збережено') +
        ' · ' +
        nextItem.name + (undo.after?.meat ? ' · ≈ ' + num(undo.after.value) + ' г' : ''),
      true,
    );
}
async function undoEntry(token) {
  if (!token) return;
  await update((state) => {
    const { id, date, before, after } = token;
    if (JSON.stringify(recordAt(state, date, id)) !== JSON.stringify(after))
      throw Error('Запис уже змінено. Відкрийте його для редагування.');
    if (before) (state.records[date] ??= {})[id] = before;
    else if (state.records[date]) {
      delete state.records[date][id];
      if (!Object.keys(state.records[date]).length) delete state.records[date];
    }
  });
  if (view.undo === token) view.undo = null;
  if (view.waterUndo === token) view.waterUndo = null;
  if (token.date === view.date && view.mode === 'now' && view.tab === 'today') {
    const c = findItem(token.date, token.id)?.category;
    if (timeline(journal, view.date).some((b) => b.id === c)) view.manual = c;
  }
  render();
  notify('Останню зміну скасовано');
}
function download(name, data, type) {
  const url = URL.createObjectURL(
      new Blob([data], {
        type,
      }),
    ),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function cycleEditor(day) {
  const c = journal.cycles[day] || {};
  show(
    'День циклу',
    '<form data-form="cycle" class="editor"><p class="muted">' +
      e(dayText(day)) +
      '</p>' +
      field(
        'День циклу (вручну)',
        input(
          'day',
          c.day ?? '',
          'number',
          'min="1" step="1" placeholder="' + (cycleDay(journal, day) ?? '—') + '"',
        ),
      ) +
      '<label class="check-line"><input name="start" type="checkbox" ' +
      (c.start ? 'checked' : '') +
      '>Початок менструації</label>' +
      field('Спостереження', '<textarea name="note">' + e(c.note) + '</textarea>') +
      formEnd() +
      '</form>',
    day,
  );
}
function openConfig(kind, id) {
  const c = config();
  if (kind === 'item-edit' || kind === 'item-new' || kind === 'add-intake')
    show(
      kind === 'item-edit' ? 'Редагувати пункт' : 'Новий пункт',
      itemForm(
        c,
        kind === 'item-edit' ? c.items.find((i) => i.id === id) : null,
        kind === 'add-intake' ? id : '',
      ),
    );
  if (kind === 'course-edit' || kind === 'course-new')
    show(
      kind === 'course-new' ? 'Новий курс' : 'Налаштування курсу',
      courseForm(
        c,
        c.courses.find((k) => k.id === id),
        currentDate(),
      ),
    );
  if (kind === 'category-edit' || kind === 'category-new')
    show(
      'Категорія',
      categoryForm(
        c,
        c.categories.find((k) => k.id === id),
      ),
    );
}
async function action(a, id, v) {
  if (a.startsWith('drive') || a.startsWith('local-')) return backups.action(a, id);
  const d = dialog.open && entryDate ? entryDate : view.date;
  switch (a) {
    case 'close':
      close();
      return;
    case 'date-step':
      selectDate(shift(d, Number(v)));
      break;
    case 'date-today':
      selectDate(currentDate());
      close();
      break;
    case 'pick-date':
      show(
        'Обрати дату',
        '<form class="editor" data-form="pick-date">' +
          field('Дата', input('date', d, 'date', 'required')) +
          button('date-today', 'Перейти на сьогодні', {
            cls: 'text-btn',
          }) +
          formEnd('Відкрити') +
          '</form>',
      );
      return;
    case 'cycle':
      cycleEditor(v || d);
      return;
    case 'mode':
      if (v === 'all') showFullDay();
      else {
        view.mode = 'now';
        view.manual = null;
      }
      try { localStorage.setItem('tracker-day-mode', v); } catch { /* optional UI preference */ }
      break;
    case 'jump-section': {
      showFullDay();
      render();
      const section = app.querySelector('[data-fold="cat-' + CSS.escape(id) + '"]');
      section?.scrollIntoView({ block: 'start' });
      return;
    }
    case 'block':
      view.mode = 'now';
      view.manual = id;
      view.doneOpen = false;
      view.earlierOpen = false;
      window.scrollTo(0, 0);
      break;
    case 'filter':
      view.filter = v;
      view.collapsed.clear();
      break;
    case 'toggle':
    case 'editor-toggle':
      await saveEntry(v || d, id, (r) => (r?.status === 'done' ? null : true), {
        animate: a === 'toggle',
      });
      return;
    case 'quick-meal': {
      const basis = new Map(drafts.get(d + '/' + id)).get('grainBasis');
      await saveEntry(d, id, (r) => {
        if ((r?.updated ?? '') !== v || Number.isFinite(r?.value))
          throw Error('Запис змінився. Відкрий його ще раз.');
        return r?.unmeasured ? null : present;
      }, { grainBasis: basis });
      return;
    }
    case 'protein-history':
      show('Білок за минулі дні', proteinHistory(journal, currentDate()));
      return;
    case 'protein-prior':
      entryEditor(id, v);
      return;
    case 'meat-select': {
      const form = dialog.querySelector('.protein-editor');
      form.elements.meatName.value = v;
      form.elements.per100.value = '';
      form.querySelector('details').open = false;
      refreshProtein(form, recordAt(journal, form.dataset.date, form.dataset.id));
      if (!form.elements.grams.value) form.elements.grams.focus();
      return;
    }
    case 'grain-select': {
      const form = dialog.querySelector('.grain-value');
      form.elements.grainName.value = v;
      form.querySelector('.grain-reference').open = false;
      refreshGrain(form, recordAt(journal, form.dataset.date, form.dataset.id));
      if (!form.elements.value.value) form.elements.value.focus();
      return;
    }
    case 'meal-present':
      await saveEntry(d, id, () => present, {
        grainBasis: dialog.querySelector('[name="grainBasis"]:checked')?.value,
        grainName: dialog.querySelector('[name="grainName"]')?.value,
      });
      return;
    case 'set-status':
      await saveEntry(d, id, () => null, {
        status: v === 'clear' ? 'done' : v,
      });
      return;
    case 'entry-menu':
    case 'edit-entry':
      entryEditor(id, d);
      return;
    case 'move-intake':
      await update((state) => {
        const p = (state.dayPlans[d] ??= {});
        (p.moves ??= {})[id] = v;
      });
      close();
      notify('Час прийому змінено на цей день');
      return;
    case 'water':
      await saveEntry(d, 'water', (r) => (r?.status === 'done' ? r.value : 0) + Number(v), {
        water: true,
      });
      return;
    case 'count-step':
      await saveEntry(d, id, (r) => Math.max(0, (r?.status === 'done' ? r.value : 0) + Number(v)));
      return;
    case 'automatic-block':
      view.manual = null;
      break;
    case 'water-jump':
      document.querySelector('#water-card')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      return;
    case 'undo':
      await undoEntry(view.undo);
      return;
    case 'undo-water':
      await undoEntry(view.waterUndo);
      return;
    case 'calendar-mode':
      view.calendarMode = v;
      break;
    case 'month-step':
      selectDate(monthShift(view.month, Number(v)));
      break;
    case 'cal-day':
      selectDate(v);
      break;
    case 'open-day':
      showFullDay();
      location.hash = 'today';
      return;
    case 'group':
      view.tableGroup = v;
      break;
    case 'matrix-cell':
      entryEditor(id, v);
      return;
    case 'period':
      view.period = v;
      view.recapDate = view.date < currentDate() ? view.date : currentDate();
      break;
    case 'recap-open':
      view.period = id;
      view.recapDate = v;
      location.hash = 'stats';
      return;
    case 'recap-step': {
      const { priorStart, next } = recapRange(view.period, view.recapDate, currentDate());
      view.recapDate = v === '-1' ? priorStart : next;
      break;
    }
    case 'reg-group':
      view.regGroup = v;
      break;
    case 'settings-tab':
      view.settingsTab = v;
      break;
    case 'fill-dose-stage': {
      const form = dialog.querySelector('form[data-form="course"]');
      form.elements.doseDate.value = v;
      form.elements.newDose.value = '3 краплі';
      form.elements.newDose.focus();
      return;
    }
    case 'check-update':
      close();
      notify(await checkForUpdate());
      return;
    case 'find':
      show('Пошук', findForm(journal, d));
      dialog.querySelectorAll('.value-form').forEach(restoreDraft);
      dialog.querySelector('input[type="search"]').focus();
      return;
    case 'add-product':
      show('Додати добавку', newSupplementForm(config(), d));
      return;
    case 'mg-week':
    case 'mg-week-paste':
      openWeek(d, {}, a === 'mg-week-paste');
      return;
    case 'week-step':
      if ((dialog.querySelector('.week-product input[name=threonate]:checked, .week-product input[name=citrate]:checked') ||
           dialog.querySelector('textarea').value.trim()) &&
          !confirm('Перейти до іншого тижня без збереження вибраних днів?')) return;
      openWeek(v);
      return;
    case 'week-fill':
      openWeek(d, weekDraft(dialog.querySelector('textarea').value, currentDate()));
      return;
    case 'citrate': {
      setCitrate(dialog.querySelector('form[data-form="magnesium"]'), id, v);
      return;
    }
    case 'magnesium':
      show('Магній', magnesiumForm(journal, currentDate()));
      return;
    case 'show-protocol':
      view.settingsTab = 'protocol';
      location.hash = 'settings';
      return;
    case 'edit-schedule':
      show('Розклад цього дня', scheduleForm(journal, d, true));
      return;
    case 'default-schedule':
      show('Типовий розклад', scheduleForm(journal, currentDate(), false));
      return;
    case 'item-new':
    case 'item-edit':
    case 'add-intake':
    case 'course-edit':
    case 'course-new':
    case 'category-new':
    case 'category-edit':
      openConfig(a, id);
      return;
    case 'new-protocol':
      show(
        'Створити протокол',
        '<form class="editor" data-form="new-protocol">' +
          field('Назва', input('name', '', 'text', 'required maxlength="100"')) +
          '<p class="muted">У новому протоколі залишаться спільні звички. Курси можна додати окремо.</p>' +
          formEnd('Створити') +
          '</form>',
      );
      return;
    case 'backup': {
      const data = await transact();
      data.settings.lastBackup = currentDate();
      download(
        'my-health-tracker-' + currentDate() + '.json',
        JSON.stringify(data, null, 2),
        'application/json',
      );
      await update((state) => {
        state.settings.lastBackup = data.settings.lastBackup;
      });
      notify('Файл резервної копії підготовлено');
      return;
    }
    case 'csv':
      download(
        'my-health-history-' + currentDate() + '.csv',
        exportCSV(await transact()),
        'text/csv;charset=utf-8',
      );
      notify('Історію експортовано');
      return;
    case 'import': {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.json,application/json';
      picker.onchange = async () => {
        try {
          const file = picker.files[0];
          if (!file) return;
          const data = readBackup(JSON.parse(await file.text()));
          confirmRestore(data, 'з файлу ' + file.name);
        } catch (err) {
          fail(err);
        }
      };
      picker.click();
      return;
    }
    case 'restore':
      if (imported) {
        const data = imported;
        await update(() => data, 'restore');
        view.undo = view.waterUndo = null;
        drafts.clear();
        selectDate(currentDate());
        close();
        notify('Резервну копію відновлено');
      }
      break;
    default:
      return;
  }
  render();
}
nav.addEventListener('click', (ev) => {
  if (!ev.target.closest('a[href="#today"]') || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
  const today = currentDate();
  if (view.date !== today) {
    selectDate(today);
    view.mode = preferredDayMode();
    if (view.tab === 'today') render();
  }
  if (view.tab === 'today') {
    ev.preventDefault();
    window.scrollTo(0, 0);
  }
});
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  ev.preventDefault();
  el.disabled = true;
  try {
    await action(el.dataset.act, el.dataset.id, el.dataset.value);
  } catch (err) {
    fail(err);
  } finally {
    el.disabled = false;
  }
});
document.addEventListener(
  'toggle',
  (ev) => {
    const el = ev.target;
    if (!el.dataset?.fold || !el.isConnected) return;
    if (el.dataset.fold === 'done') view.doneOpen = el.open;
    else if (el.dataset.fold === 'earlier') view.earlierOpen = el.open;
    else {
      const id = el.dataset.fold.slice(4);
      if (el.open) view.collapsed.delete(id);
      else view.collapsed.add(id);
    }
  },
  true,
);
document.addEventListener('input', (ev) => {
  if (ev.target.matches('.finder input[type="search"]')) filterResults(ev.target);
  if (dialog.contains(ev.target) && ['name', 'dose', 'mg'].includes(ev.target.name)) magnesiumFields();
  const f = ev.target.closest('form[data-form="value"]');
  const protein = ev.target.closest('.protein-editor');
  if (protein) {
    if (ev.target.name === 'meatName') protein.elements.per100.value = '';
    refreshProtein(protein, recordAt(journal, protein.dataset.date, protein.dataset.id));
  }
  if (f?.classList.contains('protein-value')) refreshProteinRow(f, recordAt(journal, f.dataset.date, f.dataset.id));
  if (f?.elements.grainBasis) refreshGrain(f, recordAt(journal, f.dataset.date, f.dataset.id));
  if (f && f.closest('.row')) {
    drafts.set(f.dataset.date + '/' + f.dataset.id, [...new FormData(f)]);
    if (dialog.contains(f)) {
      for (const other of app.querySelectorAll('.value-form')) {
        if (other.dataset.date === f.dataset.date && other.dataset.id === f.dataset.id) restoreDraft(other);
      }
    }
  }
});
document.addEventListener('change', async (ev) => {
  const el = ev.target;
  try {
    if (el.closest('[data-form="mg-week"]')) refreshWeek(el.form);
    if (el.name === 'metric') {
      view.metric = el.value;
      render();
    }
    if (el.name === 'rule') ruleVisibility();
    if (dialog.contains(el) && ['group', 'type', 'add', 'start', 'taken', 'frequency'].includes(el.name))
      magnesiumFields();
    if (el.name === 'protocol')
      await configure((c) => {
        c.protocolId = el.value;
      });
  } catch (err) {
    fail(err);
  }
});
document.addEventListener('submit', async (ev) => {
  const form = ev.target;
  if (!form.dataset.form) return;
  ev.preventDefault();
  const data = new FormData(form),
    get = (k) => String(data.get(k) || '').trim(),
    kind = form.dataset.form,
    id = form.dataset.id,
    d = entryDate || view.date;
  if (form.dataset.busy) return;
  form.dataset.busy = '1';
  try {
    if (kind === 'drive-enable' || kind === 'drive-restore') {
      form.querySelector('.primary').disabled = true;
      try {
        await backups.submit(kind, data, id, () => dialog.open && form.isConnected);
      } finally {
        form.querySelector('.primary').disabled = false;
      }
      return;
    }
    if (kind === 'protein' || form.classList.contains('protein-value')) {
      const date = form.dataset.date;
      const value = kind === 'protein' ? proteinValue(form, recordAt(journal, date, id))
        : get('value') === '' ? null : Number(get('value'));
      await saveEntry(date, id, (before) => {
        if ((before?.updated ?? '') !== form.dataset.updated)
          throw Error('Запис змінився. Відкрий його ще раз.');
        if (kind === 'value' && before?.meat && value !== null)
          return { meat: { ...before.meat, grams: value } };
        return value;
      });
      return;
    }
    if (kind === 'value') {
      const date = form.dataset.date,
        i = findItem(date, id);
      if (!i) throw Error('Пункт уже не доступний.');
      const raw = get('value'),
        value = raw === '' ? null : ['number', 'counter'].includes(i.type) ? Number(raw) : raw;
      if (typeof value === 'number' && (!Number.isFinite(value) || value < 0))
        throw Error('Введіть невід’ємне число.');
      const grainName = data.has('grainName') ? get('grainName') : undefined;
      await saveEntry(date, id, (before) =>
        isGrain(i) && (before?.unmeasured || grainName) && value === null ? present : value, {
        eventDate: get('eventDate') || date,
        grainBasis: data.has('grainBasis') ? get('grainBasis') : undefined,
        grainName,
      });
      return;
    }
    if (kind === 'pick-date') {
      selectDate(get('date'));
      close();
      render();
      return;
    }
    if (kind === 'cycle')
      await update((state) => {
        const day = get('day') ? Number(get('day')) : null,
          start = data.has('start'),
          note = get('note');
        if (start && day != null && day !== 1)
          throw Error('У день початку менструації вкажіть день 1 або залиште поле порожнім.');
        if (day != null || start || note)
          state.cycles[d] = {
            day,
            start,
            note,
            updated: new Date().toISOString(),
          };
        else delete state.cycles[d];
      });
    if (kind === 'range') {
      if (!validDate(get('from')) || !validDate(get('to')) || get('from') > get('to'))
        throw Error('Перевірте початок і кінець періоду.');
      view.from = get('from');
      view.to = get('to');
      render();
      return;
    }
    if (kind === 'entry-mg') {
      await update((state) => {
        const r = recordAt(state, d, id);
        if (r?.status !== 'done' || !isMagnesium(r.snapshot) || r.updated !== get('updated'))
          throw Error('Запис змінився. Відкрийте його ще раз.');
        const mg = readMg(get('mg'));
        if (mg == null) delete r.magnesiumMg;
        else r.magnesiumMg = mg;
        r.updated = new Date().toISOString();
      });
    }
    if (kind === 'magnesium' || kind === 'mg-week') {
      if (form.querySelector('textarea')?.value.trim())
        throw Error('Спочатку натисніть «Заповнити форму» й перевірте вибрані дні.');
      let addition, days = [...data]
        .filter(([key]) => key === 'taken' || key.startsWith('taken-'))
        .map(([, day]) => day).sort();
      await update((state) => {
        const today = zoned(state.settings.zone).date;
        if (kind === 'mg-week') days = saveWeek(state, today, data);
        else addition = saveMagnesium(state, today, data);
      }, 'protocol');
      if (days.length) {
        close();
        selectDate(currentDate());
        view.period = days[0] < shift(view.date, -6) ? 'custom' : 'week';
        if (view.period === 'custom') {
          view.from = days[0];
          view.to = days.at(-1);
        }
        view.metric = 'magnesium';
        view.regGroup = 'supplement';
        if (view.tab === 'stats') render();
        else location.hash = 'stats';
        notify('Відмітки магнію збережено');
        return;
      }
      if (addition) view.metric = 'magnesium';
    }
    if (kind === 'new-protocol') {
      if (!get('name')) throw Error('Вкажіть назву протоколу.');
      await configure((c) => {
        const id = 'p-' + crypto.randomUUID();
        c.protocols.push({
          id,
          name: get('name'),
        });
        c.protocolId = id;
      });
    }
    if (kind === 'day-schedule' || kind === 'schedule') {
      const times = Object.fromEntries([...data].filter(([, v]) => v));
      if (kind === 'schedule')
        await configure((c) => {
          c.schedule = times;
        });
      else
        await update((state) => {
          (state.dayPlans[d] ??= {}).schedule = times;
        });
    }
    if (kind === 'category')
      await configure((c) => {
        const k = {
          id: id || 'cat-' + crypto.randomUUID(),
          name: get('name'),
          short: get('short') || get('name'),
          anchor: get('anchor'),
          offset: Number(get('offset')),
          chronological: data.has('chronological'),
          minBeforeNext: Number(get('minBeforeNext') || 0),
        };
        if (!k.name) throw Error('Вкажіть назву категорії.');
        c.categories = c.categories.filter((v) => v.id !== id);
        c.categories.splice(Number(get('position')) - 1, 0, k);
      });
    if (kind === 'new-supplement') {
      const start = get('start');
      const taken = data.has('taken');
      await update((state) => {
        const today = zoned(state.settings.zone).date;
        if (!validDate(start) || (taken && start > today)) throw Error('Перевір дату першого прийому.');
        let item;
        editConfig(state, today, (c) => {
          item = itemValues(data, c);
          if (!c.categories.some((category) => category.id === item.category))
            throw Error('Обери доступний блок дня.');
          if (c.items.some((i) => i.group === 'supplement' && !i.archived &&
            (!i.protocolId || i.protocolId === c.protocolId) && i.category === item.category &&
            i.name.trim().toLowerCase() === item.name.toLowerCase()))
            throw Error('У цьому блоці вже є така добавка. Скористайся пошуком, щоб знайти її.');
          c.items.push(item);
        });
        if (taken) writeRecord(state, start, item, true);
      }, 'protocol');
      close();
      selectDate(start);
      view.mode = 'all';
      view.filter = 'supplement';
      if (view.tab === 'today') render();
      else location.hash = 'today';
      notify(taken ? 'Добавку додано й прийом відмічено' : 'Добавку додано до плану');
      return;
    }
    if (kind === 'item')
      await configure((c) => {
        const old = c.items.find((i) => i.id === id),
          i = itemValues(data, c, old);
        c.items = c.items.filter((k) => k.id !== id);
        const siblings = c.items.filter((k) => k.category === i.category),
          pos = Math.max(0, Number(get('position')) - 1);
        const index = siblings[pos]
          ? c.items.indexOf(siblings[pos])
          : siblings.length
            ? c.items.indexOf(siblings.at(-1)) + 1
            : c.items.length;
        c.items.splice(index, 0, i);
      });
    if (kind === 'course') {
      let courseID;
      const today = currentDate();
      await update((state) => {
        editConfig(state, today, (config) => {
          courseID = applyCourse(data, config, id);
        });
        if (data.has('backfill')) backfillCourse(state, courseID, today);
      }, 'protocol');
      if (!id) {
        openConfig('add-intake', courseID);
        notify('Курс створено. Додайте перший прийом.');
        return;
      }
    }
    if (kind === 'preferences') {
      const zone = get('zone');
      new Intl.DateTimeFormat('uk', {
        timeZone: zone,
      });
      const oldToday = currentDate();
      await update((state) => {
        Object.assign(state.settings, {
          zone,
          teaMl: Number(get('teaMl')),
          autoNext: data.has('autoNext'),
          macros: data.has('macros'),
          hideDone: data.has('hideDone'),
        });
      });
      if (view.date === oldToday) selectDate(currentDate());
      actualDate = currentDate();
    }
    close();
    render();
    notify('Зміни збережено');
  } catch (err) {
    fail(err);
  } finally {
    delete form.dataset.busy;
  }
});
window.addEventListener('hashchange', () => {
  close();
  route();
});
subscribe(async () => {
  try {
    journal = await transact();
    if (!dialog.open && !document.activeElement?.closest('form')) render();
  } catch (err) {
    fail(err);
  }
});
function tick() {
  if (!journal || document.hidden || dialog.open || document.activeElement?.closest('form')) return;
  const today = currentDate();
  if (actualDate !== today) backups.newDay();
  if (actualDate !== today && view.date === actualDate) selectDate(today);
  actualDate = today;
  if (view.tab === 'today') render();
}
setInterval(tick, 60000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});
async function start() {
  try {
    journal = await transact(null, {
      validate: true,
    });
    actualDate = currentDate();
    selectDate(actualDate);
    view.to = actualDate;
    view.from = shift(actualDate, -6);
    const result = new URLSearchParams(location.search).get('drive');
    if (result) {
      history.replaceState(null, '', '/#settings');
      view.settingsTab = 'prefs';
    }
    route();
    document.querySelector('#search').innerHTML = icon('search', 17) + 'Пошук';
    backups.start(result).catch(fail);
    document.querySelector('#local-status').innerHTML = icon('shield', 15) + 'Локальне збереження';
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        watchUpdates(registration, () => !dialog.open && !drafts.size);
        await navigator.serviceWorker.ready;
        document.querySelector('#local-status').title = 'Щоденник готовий до роботи офлайн';
      } catch {
        notify('Офлайн-режим недоступний у цьому браузері');
      }
    }
  } catch (err) {
    app.innerHTML =
      '<section class="card padded"><h1>Не вдалося відкрити щоденник</h1><p>' +
      e(err.message) +
      '</p><button class="primary" id="retry">Спробувати знову</button></section>';
    document.querySelector('#retry').onclick = () => location.reload();
  }
}
start();
