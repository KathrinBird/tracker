import { zoned } from './model.js';
import { button, e, field, formEnd, input } from './ui.js';
import { dailySnapshot, snapshots, readSnapshot, transact, driveSettings, saveDriveSettings } from './storage.js';
import { authorize, digest, driveClient, encryptBackup, encryptionKeys } from './drive.js';

const timestamp = (iso) => new Date(iso).toLocaleString('uk-UA', { dateStyle: 'medium', timeStyle: 'short' });
const passwordField = (label, name, creating) => field(label, input(name, '', 'password',
  creating ? 'required minlength="12" autocomplete="new-password"' : 'required autocomplete="current-password"'));
const kindName = { daily: 'Щоденна', protocol: 'Перед зміною протоколу', restore: 'Перед відновленням' };
function historyHTML(entries, cloud) {
  if (!entries.length) return '<p class="muted">Збережених копій ще немає.</p>';
  return entries.map((copy) =>
    '<div class="copy-row"><div><b>' + e(timestamp(copy.created)) + '</b><small>' +
    (cloud ? 'Google Drive · ' + e(copy.writer.slice(0, 8)) : kindName[copy.kind] + ' · Днів із записами — ' + copy.days) +
    '</small></div>' + button(cloud ? 'drive-restore' : 'local-restore', 'Відновити', { id: copy.id }) +
    '</div>').join('');
}

// Serialize uploads across tabs, including the final settings write and disconnect.
const locked = (run) => navigator.locks ? navigator.locks.request('mht-drive', run) : run();
export function backupControls({ view, show, close, notify, confirmRestore }) {
  let timer, problem = '', localWarning = '', saving = false;

  function status(settings) {
    if (!settings) return 'Автокопіювання вимкнено';
    if (!settings.key) return 'Підключено · Автокопіювання вимкнено';
    if (saving) return 'Зберігаємо зашифровану копію…';
    if (problem) return problem;
    return settings.last ? 'Автоматично · Остання копія · ' + timestamp(settings.last) : 'Очікуємо на першу копію';
  }

  function display(settings) {
    view.driveStatus = status(settings);
    // Avoid re-rendering an in-progress preferences form.
    for (const el of document.querySelectorAll('[data-act="drive"] small, #drive-status'))
      el.textContent = view.driveStatus;
  }

  function localCopy() {
    dailySnapshot().then(() => { localWarning = ''; }).catch(() => {
      localWarning = 'Не вдалося створити щоденну копію. Перевірте вільне місце.';
      notify(localWarning);
    });
  }

  function schedule(delay = 8000) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      sync(false).catch(() => { if (!timer) schedule(300000); });
    }, delay);
  }

  async function sync(manual) {
    return locked(async () => {
      const settings = await driveSettings();
      if (!settings?.key) {
        display(settings);
        if (manual) throw Error('Спочатку ввімкніть автоматичні копії.');
        return;
      }
      try {
        const state = await transact();
        const day = zoned(state.settings.zone).date;
        const hash = await digest(new TextEncoder().encode(JSON.stringify(state)));
        if (!manual && settings.hash === hash && settings.day === day) {
          problem = '';
          return;
        }
        if (!navigator.onLine) throw Error('Немає мережі. Копію буде надіслано після підключення.');
        saving = true;
        display(settings);
        const drive = await driveClient(settings.session);
        const file = await encryptBackup(state, settings);
        await drive.upload(file, settings.writer, day);
        if ((await driveSettings())?.writer !== settings.writer) return;
        Object.assign(settings, { day, hash, last: new Date().toISOString() });
        await saveDriveSettings(settings);
        problem = '';
      } catch (error) {
        if (navigator.onLine && !manual && problem !== error.message) notify(error.message);
        problem = error.message;
        throw error;
      } finally {
        saving = false;
        display(settings);
      }
    });
  }

  async function panel() {
    const settings = await driveSettings();
    display(settings);
    const primary = { cls: 'primary' };
    let html = '<div class="editor"><p class="notice" role="status" id="drive-status">' + e(status(settings)) + '</p>';
    if (settings) {
      if (settings.last && problem) html += '<small>Остання успішна копія · ' + e(timestamp(settings.last)) + '</small>';
      html += '<p>Зберігаємо до 30 щоденних і 12 щомісячних копій для кожного пристрою. ' +
        'Для відновлення потрібен пароль копії.</p>' +
        (settings.key ? button('drive-now', 'Створити копію зараз', primary) :
          button('drive-enable', 'Увімкнути автоматичні копії', primary)) +
        button('drive-history', 'Історія копій на Google Drive') +
        button('drive-connect', 'Підключити Google Drive знову', { cls: 'outline' }) +
        button('drive-disconnect', 'Відключити на цьому пристрої', { cls: 'text-btn' });
    } else {
      html += '<p>Трекер матиме доступ лише до власної прихованої папки на Google Drive. ' +
        'Після входу можна відновити щоденник або окремо ввімкнути шифровані копії.</p>' +
        '<p class="muted">Збережіть незавершені зміни перед переходом до Google.</p>' +
        button('drive-connect', 'Підключити Google Drive', primary);
    }
    show('Google Drive', html + '</div>');
  }

  async function action(name, id) {
    switch (name) {
      case 'local-history':
        show('Копії на пристрої', '<p class="muted">Останні 7 днів та по 3 копії перед зміною протоколу й ' +
          'відновленням. Після очищення браузера ці копії зникнуть.</p>' +
          (localWarning ? '<p class="error">' + e(localWarning) + '</p>' : '') + historyHTML(await snapshots(), false));
        return;
      case 'local-restore':
        return confirmRestore(await readSnapshot(id), 'з локальної копії');
      case 'drive':
        return panel();
      case 'drive-connect': {
        const { url } = await authorize('start');
        if (new URL(url).origin !== 'https://accounts.google.com') throw Error('Перевірте налаштування Google.');
        location.assign(url);
        return;
      }
      case 'drive-enable':
        show('Захист резервних копій',
          '<form class="editor" data-form="drive-enable">' +
          '<p>Копія всієї історії та налаштувань шифрується на пристрої. Надсилаємо її на Google Drive після змін і під час відкриття щоденника.</p>' +
          '<p class="notice">Збережіть пароль окремо. Без нього відновити копію неможливо.</p>' +
          passwordField('Пароль копій · від 12 символів', 'password', true) +
          passwordField('Повторіть пароль', 'repeat', true) + formEnd('Увімкнути та зберегти') + '</form>');
        return;
      case 'drive-now':
        await sync(true);
        notify('Копію збережено на Google Drive');
        return;
      case 'drive-history': {
        const drive = await driveClient((await driveSettings())?.session);
        const entries = await drive.list();
        show('Копії на Google Drive', '<p class="muted">Код біля дати позначає серію копій з одного пристрою.</p>' +
          historyHTML(entries, true));
        return;
      }
      case 'drive-restore':
        show('Розшифрувати копію',
          '<form class="editor" data-form="drive-restore" data-id="' + e(id) + '">' +
          passwordField('Пароль цієї копії', 'password', false) + formEnd('Перевірити копію') + '</form>');
        return;
      case 'drive-disconnect':
        show('Відключити Google Drive?', '<p>Автокопіювання зупиниться. Ключ шифрування буде видалено з цього пристрою. ' +
          'Копії на Google Drive залишаться. Для відновлення знадобиться пароль.</p><div class="form-actions">' +
          button('close', 'Скасувати') + button('drive-stop', 'Відключити', { cls: 'outline' }) + '</div>');
        return;
      case 'drive-stop':
        await locked(async () => {
          await saveDriveSettings(null);
          problem = '';
          display(null);
          close();
          try {
            await authorize('disconnect');
            notify('Google Drive відключено на цьому пристрої');
          } catch {
            notify('Копіювання вимкнено. Для завершення сеансу відкличте доступ в обліковому записі Google.');
          }
        });
        return;
    }
  }

  async function submit(name, data, id, stillOpen) {
    const password = data.get('password');
    const active = await driveSettings();
    if (!active?.session) throw Error('Спочатку підключіть Google Drive.');
    if (name === 'drive-restore') {
      const drive = await driveClient(active.session);
      const state = await drive.download(id, password);
      if (stillOpen()) confirmRestore(state, 'з Google Drive');
      return;
    }
    if (password !== data.get('repeat')) throw Error('Паролі не збігаються.');
    const keys = await encryptionKeys(password);
    await locked(async () => {
      if ((await driveSettings())?.session !== active.session) throw Error('Сеанс Google Drive змінився.');
      const { session } = await driveClient(active.session);
      if (stillOpen()) await saveDriveSettings({ session, writer: crypto.randomUUID(), ...keys });
    });
    problem = '';
    if (stillOpen()) await panel();
    schedule(0);
  }

  async function start(result) {
    window.addEventListener('journal-changed', () => { localCopy(); schedule(); });
    window.addEventListener('online', () => schedule(0));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(1000); });
    localCopy();
    if (result === 'connected') {
      const { session } = await driveClient();
      // A new Google account must never inherit an earlier upload authorization.
      await locked(async () => {
        if ((await driveSettings())?.session !== session) await saveDriveSettings({ session });
      });
      await panel();
    } else {
      if (result) notify(result === 'cancelled' ? 'Підключення скасовано' : 'Не вдалося підключити Google Drive.');
      display(await driveSettings());
      schedule(1000);
    }
  }

  function newDay() {
    localCopy();
    schedule();
  }
  return { action, submit, start, newDay };
}
