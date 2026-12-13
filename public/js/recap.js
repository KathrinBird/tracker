import { clock, formatDate } from './model.js';
import { e, num, icon, ib, button, magnesiumTotal } from './ui.js';
import { recapData } from './recap-data.js';

const plural = new Intl.PluralRules('uk');
const words = (n, one, few, many) => ({ one, few }[plural.select(n)] || many);
const days = (n) => num(n) + ' ' + words(n, 'день', 'дні', 'днів');
const short = (day) => formatDate(day, { day: 'numeric', month: 'short' });
const dates = (a, b) => [a, b].map((d) => d.split('-').reverse().join('.')).join(' – ');
const nights = (n) => num(n) + ' ' + words(n, 'ніч', 'ночі', 'ночей');
const span = (n) => [n >= 60 ? Math.floor(n / 60) + ' год' : '', n % 60 ? n % 60 + ' хв' : ''].filter(Boolean).join(' ');
const rate = (h) => h?.expected ? h.rate + '% · ' + h.count + '/' + h.expected : '—';

function character({ habits, areas, habitCount }) {
  const best = areas[0];
  const active = [...habits.values()].filter((h) => h.count > 0);
  if (!best) return null;
  const share = Math.round(best.count / habitCount * 100);
  if (areas.length >= 3 && share < 45 && active.length >= 4)
    return ['Колекціонерка ритуалів', `У тебе є відмітки у ${areas.length} різних блоках дня. Жоден не забрав собі навіть половини всіх відміток звичок.`];
  const name = ({
    morning: 'Ловиця світанків', breakfast: 'Зірка сніданків', day: 'Майстриня малих кроків',
    evening: 'Режисерка вечорів', bed: 'Берегиня затишку',
  })[best.id] || 'Майстриня ритму';
  return [name, `Найбільше відміток звичок у блоці «${best.name}» — ${best.count} із ${habitCount} (${share}%).`];
}

function invitationsForNext({ habits, now, longest }) {
  const ideas = [];
  const returning = habits.find((h) => h.old?.count >= 2 && h.delta < -10 && h.expected >= 3);
  const small = habits.find((h) => h.count && h.rate < 70 && h.expected >= 3);
  if (returning) ideas.push(`Якщо «${returning.name}» досі тобі підходить, можна повернутися до цієї звички на один день.`);
  else if (small) ideas.push(`Може, прив’язати «${small.name}» до чогось знайомого у твоєму дні? Почни з одного разу.`);
  else if (longest) ideas.push(`Згадай, що допомагало з «${longest.name}». Можливо, цей самий прийом спрацює і для іншої звички.`);
  if (now.nights < Math.min(7, now.days))
    ideas.push('Якщо цікаво простежити свій ритм сну, спробуй кілька вечорів відмічати час засинання.');
  else if (now.unmeasured)
    ideas.push('Для порівняння порцій можна іноді додавати грами. Коли часу обмаль, самої галочки досить.');
  return ideas.length ? ideas : ['Вибери одну приємну дрібницю з цього періоду, яку хочеться взяти з собою далі.'];
}

function stories(data, period) {
  const { now, before, longest, growth, fresh, sleepChange, sleepTrend } = data;
  const cards = [];
  function add(tag, title, caption, art) {
    cards.push({ tag, title, caption, art });
  }
  add('Твій ритм', days(now.days),
    `Саме стільки днів ти вела щоденник. За цей час ти зробила ${num(now.total)} ${words(now.total, 'відмітку', 'відмітки', 'відміток')}.`, 'bloom');
  if (longest) {
    const interval = longest.best > 1 ? short(longest.since) + ' – ' + short(longest.until) : short(longest.until);
    add('Найдовша серія', days(longest.best) + (longest.best > 1 ? ' поспіль' : ''),
      `«${longest.name}» · ${interval}. ${longest.best > 1 ? 'Щодня, одна відмітка за іншою.' : 'У кожної серії є перша відмітка.'}`, 'sun');
  }
  if (growth) add('Звичка, яка зміцніла', growth.old.rate + '% → ' + growth.rate + '%',
    `«${growth.name}» · було ${growth.old.count} з ${growth.old.expected}, тепер ${growth.count} з ${growth.expected}. Частка виконань зросла на ${growth.delta} в. п.`, 'sprout');
  if (fresh.length) add('Нові відмітки', fresh[0].name,
    `У попередньому періоді не було відміток цієї звички. Тепер це ${days(fresh[0].count)} із виконанням.`, 'bloom');
  if (now.nights) {
    const difference = sleepChange === null ? clock(now.bedtime) :
      sleepChange === 0 ? 'Той самий час' : span(Math.abs(sleepChange)) + (sleepChange < 0 ? ' раніше' : ' пізніше');
    const caption = !sleepTrend ? `Середній час засинання за ${nights(now.nights)} із записами.` :
      sleepTrend.sample ? `Середній час засинання на початку — ${clock(sleepTrend.first)}, наприкінці — ${clock(sleepTrend.last)}. Порівнюємо перші й останні ${nights(sleepTrend.sample)} із записами.` :
      `Середній час засинання за попередній період — ${clock(before.bedtime)} (${nights(before.nights)}), за обраний — ${clock(now.bedtime)} (${nights(now.nights)}).`;
    add('Коли настає ніч', difference, caption, 'moon');
  }
  const type = character(now);
  if (type && now.habitCount >= 3)
    add(period === 'year' ? 'Твій тип року' : 'Твій стиль', type[0], type[1], 'petal');
  const mg = now.magnesium;
  if (mg.days) add('Магній разом', days(mg.days) + ' з магнієм',
    (mg.known ? 'Елементарний магній · ' + magnesiumTotal(mg) + '. ' : '') +
    'Кожен день із відміткою рахуємо один раз, навіть коли форм магнію кілька.', 'wave');
  const product = now.products.find((p) => /magnesium|магні/i.test(p.name) && p.weighed) ||
    now.products.find((p) => p.weighed) || now.products[0];
  if (product) add('Добавки у цифрах', product.weighed ? weight(product.grams) :
    product.count + ' ' + words(product.count, 'прийом', 'прийоми', 'прийомів'),
    product.name + (product.weighed ? ` · сума доз із вказаною масою (${product.weighed} із ${product.count}).` :
      ' · стільки разів ти відмітила прийом. У записах немає точної маси.'), 'sprout');
  if (now.drink >= 250) add('Якби все налити в чашки…', '≈ ' + num(Math.round(now.drink / 250)),
    `Стільки чашок по 250 мл знадобилося б для всієї води й чаю з твоїх записів. Це ${num(now.drink / 1000)} л за ${days(now.drinks)}!`, 'wave');
  const food = [['Білок', now.meals.protein], ['Клітковина', now.meals.fiber], ['Вуглеводи', now.meals.carbs]]
    .filter(([, count]) => count).sort((a, b) => b[1] - a[1]);
  if (food.length) add('На твоїй тарілці', food[0].join(' · '),
    food.slice(1).map((pair) => pair.join(' · ') + '. ').join('') +
      'Рахуємо прийоми їжі, де є галочка або кількість понад нуль.', 'sun');
  add('Маленька ідея на завтра', 'У своєму темпі', invitationsForNext(data).join(' '), 'moon');
  return cards;
}

function weight(grams) {
  if (grams > 0 && grams < 0.001) return num(grams * 1000000) + ' мкг';
  return grams > 0 && grams < 1 ? num(grams * 1000) + ' мг' : num(grams) + ' г';
}

// A small set of original cut-paper illustrations. No downloaded artwork or fonts.
function illustration(art) {
  const repeat = (count, draw) => Array.from({ length: count }, (_, n) => draw(n)).join('');
  const stars = [[42, 72, 1], [250, 30, 0.7], [276, 208, 1], [73, 235, 0.62], [94, 24, 0.48]]
    .map(([x, y, s]) => `<path transform="translate(${x} ${y}) scale(${s})" fill="var(--gold)" d="M0-15Q1 0 12 0Q1 1 0 15Q-1 1-12 0Q-1 0 0-15"/>`).join('');
  const flower = (x, y, scale, color, petals) =>
    `<g transform="translate(${x} ${y}) scale(${scale})" fill="${color}">` +
    repeat(petals, (i) => `<ellipse rx="23" ry="56" cy="-46" transform="rotate(${360 * i / petals})"/>`) +
    '<circle r="28" fill="var(--gold)"/><circle r="17" fill="var(--night)"/></g>';
  const stem = '<path fill="none" stroke="var(--mint)" stroke-width="5" d="M145 286Q200 188 149 96"/>' +
    '<path fill="var(--mint)" d="M163 248Q164 153 276 146Q260 224 163 248M167 219Q57 222 26 132Q132 132 167 219"/>';
  let drawing;
  if (art === 'moon') drawing =
    '<circle cx="153" cy="139" r="118" fill="none" stroke="currentColor" opacity=".3"/>' +
    '<path fill="var(--gold)" d="M189 42A103 103 0 1 0 246 178A85 85 0 0 1 189 42"/>' +
    flower(218, 210, 0.55, 'var(--petal)', 9);
  else if (art === 'sun' || art === 'wave') drawing =
    '<g transform="translate(155 123)" fill="var(--gold)">' +
    repeat(24, (i) => `<path d="M-5-75L0-114L5-75Z" transform="rotate(${i * 15})"/>`) +
    '<circle r="63"/></g>' + repeat(4, (i) =>
      `<path transform="translate(0 ${156 + 24 * i})" d="M24 10Q84-21 145 10T279 10" stroke="${i % 2 ? 'var(--mint)' : 'var(--petal)'}" stroke-linecap="round" stroke-width="21" fill="none"/>`);
  else if (art === 'sprout') drawing = stem + flower(145, 90, 0.74, 'var(--petal)', 8);
  else drawing = flower(174, 124, 1.09, 'var(--petal)', art === 'petal' ? 8 : 13) +
    flower(80, 196, 0.65, 'var(--mint)', 9) + flower(218, 231, 0.36, 'var(--gold)', 6);
  return `<svg class="story-art" viewBox="0 0 305 294" aria-hidden="true">${drawing}${stars}</svg>`;
}

function comparisons({ now, habits }) {
  const rows = habits.map((h) => `<tr><th scope="row">${e(h.name)}${h.fresh ? '<small>Нові відмітки</small>' : ''}</th>
      <td>${rate(h.old)}</td><td>${rate(h)}</td><td>${h.best ? days(h.best) : '—'}</td></tr>`).join('');
  const areas = now.areas.map((a) => `<div class="area-count"><span>${e(a.name)}</span>
    <div class="meter"><i style="width:${100 * a.count / now.habitCount}%"></i></div><b>${num(a.count)}</b></div>`).join('');
  const supplements = now.products.map((p) => `<div class="fact"><span>${e(p.name)}</span>
    <b>${p.count} ${words(p.count, 'прийом', 'прийоми', 'прийомів')}${p.weighed ? ' · ' + weight(p.grams) + ' (' + p.weighed + '/' + p.count + ')' : ''}</b></div>`).join('');
  return (rows ? `<details class="recap-details card"><summary>Звички й серії</summary>
    <p>Частка виконань серед запланованих можливостей у дні із записами. Враховуємо тижневі квоти, виключаємо «Не застосовується». Серія — календарні дні поспіль із галочкою.</p>
    <div class="comparison-scroll" tabindex="0"><table><thead><tr><th>Звичка</th><th>Раніше</th><th>Зараз</th><th>Серія</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${areas ? '<h3>Відмітки за блоками дня</h3>' + areas : ''}</details>` : '') +
    (supplements ? `<details class="recap-details card"><summary>Добавки за період</summary>
      ${now.magnesium.days ? '<div class="fact"><span>Магній · усі форми · ' + days(now.magnesium.days) +
        '</span><b>' + magnesiumTotal(now.magnesium) + '</b></div>' : ''}
      <p>У дужках — скільки прийомів містять точну масу. Сумуємо тільки явні дози в г, мг або мкг. Капсули не переводимо в грами.</p>${supplements}</details>` : '');
}

export function recapView(journal, range, period, today) {
  const data = recapData(journal, range);
  const { start, end, priorStart, priorEnd, title, next } = range;
  const nav = next ? `<div class="recap-nav">
    ${ib('recap-step', '', 'left', 'Попередній період', '-1')}<h2>${e(title)}</h2>
    ${button('recap-step', 'Наступний період', { symbol: 'right', only: true, cls: 'iconbtn', value: '1', attrs: next > today ? 'disabled' : '' })}
    </div>` : '';
  if (!data.now.days) return nav + '<p class="card padded muted">За цей період ще немає записів для підсумку.</p>';
  const cards = stories(data, period);
  return `${nav}<section class="recap" aria-label="Історії за період" aria-roledescription="Карусель" tabindex="0" data-art="${cards[0].art}">
      <div class="story-progress">${cards.map(({ tag }, i) =>
        `<button type="button" aria-label="${e(tag)}" data-story="${i}" aria-pressed="${!i}"></button>`).join('')}</div>
      <div aria-live="polite">${cards.map((card, i) => `<article class="story" data-art="${card.art}" ${i ? 'hidden' : ''}>
        <div class="story-text"><div class="story-tag">${e(card.tag)}</div>
          <h2 class="${card.title.length >= 14 ? 'long' : ''}">${e(card.title)}</h2>
          <p>${e(card.caption)}</p></div>${illustration(card.art)}</article>`).join('')}</div>
      <div class="story-nav"><button type="button" data-story="prev" aria-label="Попередня картка">${icon('left')}</button>
      <span class="story-count">1 / ${cards.length}</span><button type="button" data-story="next">Далі ${icon('right', 17)}</button></div>
    </section>
    <p class="recap-legend">${dates(start, end)} · ${days(data.now.days)} із записами<br>
    ${data.before.days ? 'Для порівняння — ' + dates(priorStart, priorEnd) + ' · ' + days(data.before.days) + ' із записами' :
      'За попередній період немає записів для порівняння.'}</p>${comparisons(data)}`;
}

function turn(root, direction) {
  const cards = [...root.querySelectorAll('article')];
  const current = cards.findIndex((c) => !c.hidden);
  const index = direction === 'next' ? (current + 1) % cards.length :
    direction === 'prev' ? (current + cards.length - 1) % cards.length : Number(direction);
  cards.forEach((card, i) => { card.hidden = i !== index; });
  root.querySelectorAll('.story-progress button').forEach((b, i) => b.setAttribute('aria-pressed', i === index));
  root.dataset.art = cards[index].dataset.art;
  root.querySelector('.story-count').textContent = (index + 1) + ' / ' + cards.length;
  root.querySelector('[data-story="next"]').firstChild.textContent = index === cards.length - 1 ? 'Спочатку ' : 'Далі ';
}

export function bindRecaps(app) {
  app.addEventListener('click', (event) => {
    const button = event.target.closest('[data-story]');
    if (button) turn(button.closest('.recap'), button.dataset.story);
  });
  app.addEventListener('keydown', (event) => {
    const root = event.target.closest('.recap');
    if (!root || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    turn(root, event.key === 'ArrowLeft' ? 'prev' : 'next');
  });
  let origin;
  app.addEventListener('touchstart', (event) => { origin = event.touches[0]; }, { passive: true });
  app.addEventListener('touchend', (event) => {
    const root = event.target.closest('.recap');
    if (!root || !origin) return;
    const dx = event.changedTouches[0].clientX - origin.clientX;
    const dy = event.changedTouches[0].clientY - origin.clientY;
    if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5)) turn(root, dx < 0 ? 'next' : 'prev');
    origin = null;
  }, { passive: true });
}
