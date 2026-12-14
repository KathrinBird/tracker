// A waiting update is opt-in. Applying it in another tab must not discard
// an editor, change an open diary day or lose a draft in this tab.
export function watchUpdates(registration, canReload) {
  const banner = document.querySelector('#update-notice');
  let applying = false;
  let active = navigator.serviceWorker.controller;
  function show() {
    banner.innerHTML = '<span>Є нова версія трекера</span><button type="button" class="primary">Оновити</button>';
    banner.hidden = false;
    banner.querySelector('button').onclick = () => {
      if (!canReload() && !confirm('Є незбережені зміни. Оновити сторінку без їх збереження?')) return;
      if (!registration.waiting) return location.reload();
      applying = true;
      registration.waiting.postMessage('apply-update');
    };
  }
  function observe() {
    if (registration.waiting && active) show();
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && active) show();
    });
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applying) location.reload();
    else if (active) show();
    active = navigator.serviceWorker.controller;
  });
  registration.addEventListener('updatefound', observe);
  observe();
  let lastCheck = Date.now();
  function checkOnReturn() {
    if (document.hidden || !navigator.onLine || Date.now() - lastCheck < 60000) return;
    lastCheck = Date.now();
    registration.update().catch(() => {});
  }
  window.addEventListener('online', checkOnReturn);
  document.addEventListener('visibilitychange', checkOnReturn);
}

export async function checkForUpdate() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) throw Error('Оновлення недоступне в цьому браузері.');
  if (!registration.waiting) {
    try {
      await registration.update();
    } catch {
      throw Error('Не вдалося перевірити оновлення. Перевір з’єднання з інтернетом.');
    }
  }
  if (registration.waiting || !document.querySelector('#update-notice').hidden) {
    document.querySelector('#update-notice').scrollIntoView();
    return 'Натисни «Оновити» вгорі сторінки.';
  }
  return registration.installing ? 'Завантажую оновлення…' : 'Встановлено останню версію.';
}
