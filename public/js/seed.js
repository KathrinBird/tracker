// This module contains the user's editable protocol template. Dates and
// confirmations belong to individual courses and start out empty.
const protocolId = 'p1';

function category(id, name, short, anchor, offset, chronological = true) {
  return { id, name, short, anchor, offset, chronological };
}

function categories() {
  return [
    category('morning', 'Після пробудження', 'Ранок', 'wake', 0),
    category('beforeBreakfast', 'За годину до сніданку', 'До сніданку', 'breakfast', -60),
    category('breakfast', 'Сніданок', 'Сніданок', 'breakfast', 0),
    category('afterBreakfast', 'Через 1,5 години після сніданку', 'Після сніданку', 'breakfast', 90),
    {
      ...category('between', 'Між сніданком та обідом', 'Між прийомами їжі', 'breakfast', 120),
      minBeforeNext: 60,
    },
    category('beforeLunch', 'За 30 хвилин до обіду', 'До обіду', 'lunch', -30),
    category('lunch', 'Обід', 'Обід', 'lunch', 0),
    category('beforeDinner', 'За 30 хвилин до вечері', 'До вечері', 'dinner', -30),
    category('dinner', 'Вечеря', 'Вечеря', 'dinner', 0),
    category('evening', 'Вечірня рутина', 'Вечір', 'sleep', -150),
    category('bed', 'Перед сном', 'Перед сном', 'sleep', -30),
    category('day', 'Протягом дня', 'Протягом дня', 'wake', 0, false),
    category('macros', 'Добові показники', 'Добові показники', 'wake', 0, false),
    category('notes', 'Самопочуття та нотатки', 'Нотатки', 'wake', 0, false),
  ];
}

function course(id, name, unit, months = 3, note = '', details = {}) {
  return {
    id,
    name,
    unit,
    months,
    note,
    protocolId,
    start: '',
    end: '',
    confirmed: false,
    doseChanges: [],
    ...details,
  };
}

function courses() {
  return [
    course(
      'sbo-probiotic',
      "Women's SBO Probiotic",
      'капсули',
      3,
      'Альтернативний час цього самого прийому — за годину до сну.',
    ),
    course(
      'optimal-magnesium',
      'Optimal Magnesium',
      'капсули',
      3,
      'Постійний прийом магнію. Цей препарат у протоколі заплановано на три місяці.',
    ),
    course('pantothenic-acid', 'Pantothenic Acid', 'капсули'),
    course('omega-3', 'Omega-3', 'капсули'),
    course('pea', 'PEA', 'капсули', 3, 'У протоколі передбачено можливість вручну додати третій прийом.'),
    course('phosphatidyl-choline', 'Phosphatidyl Choline', 'капсули'),
    course(
      'd3-k2',
      'D3+K2',
      'краплі',
      3,
      'Перший місяць — 5 крапель, потім — 3 краплі. Підтвердьте дату зміни дозування.',
    ),
    course('selenium', 'Selenium', 'капсули'),
    course(
      'iodine',
      'Iodine',
      'краплі',
      3,
      'Введення через два тижні після початку Selenium. Дату початку потрібно підтвердити.',
      { afterCourses: ['selenium'], delayDays: 14 },
    ),
    course(
      'artichoke',
      'Artichoke',
      'капсули',
      3,
      'Прийом після першого шматочка їжі. Інтервал після введення TUDCA потребує уточнення: у вихідному протоколі вказано один і три тижні.',
      { afterCourses: ['tudca'], needsClarification: true },
    ),
    course(
      'vitamin-a',
      'Vitamin A',
      'краплі',
      2,
      'Початок з 1 краплі. У протоколі передбачено збільшення на 1 краплю кожні 4–5 днів до 4 крапель. Кожну зміну підтверджуйте окремо.',
    ),
    course(
      'methylguard',
      'MethylGuard',
      'капсули',
      2,
      'Інтервал до та після кофеїновмісних напоїв — 1,5 години. За бажанням можна відмітити запланований аналіз гомоцистеїну через 5 днів після завершення курсу.',
      { reminderDaysAfter: 5, reminderEnabled: false },
    ),
    course(
      'colostrum-collagen',
      'Colostrum + Collagen Peptides',
      'мірні ложки',
      3,
      'Основний варіант — натщесерце, приблизно через дві години після їжі й за годину до наступного прийому їжі. Альтернатива — зі сніданком або після нього.',
    ),
    course('taurine', 'Taurine', 'капсули'),
    course(
      'tudca',
      'TUDCA',
      'капсули',
      3,
      'Введення через два тижні після початку Taurine та Phosphatidyl Choline. Дату початку потрібно підтвердити.',
      { afterCourses: ['taurine', 'phosphatidyl-choline'], delayDays: 14 },
    ),
    course('nac', 'NAC', 'капсули'),
    course('calcium-d-glucarate', 'Calcium D-Glucarate', 'капсули'),
    course('inositol', 'Inositol', 'капсули', 3, 'Вміст капсули змішати з водою.'),
    course('egcg', 'EGCG', 'капсули'),
    course('happy-saffron', 'Happy Saffron', 'капсули'),
    course(
      'vitamin-e',
      'Vitamin E',
      'капсули',
      0,
      'З 14-го дня циклу до початку наступної менструації. Тривалість за протоколом — три цикли.',
      { cycles: 3 },
    ),
    course(
      'oral-probiotic',
      'Пробіотик для ротової порожнини',
      '',
      1,
      'Курс на місяць. За індивідуальним протоколом можливий повторний курс через місяць.',
    ),
  ];
}

function item(category, group, id, name, type = 'check', target = '', unit = '', details = {}) {
  return { id, category, group, name, type, target, unit, ...details };
}

function meal(category, timeName, timeTarget) {
  function food(key, name, type, target, unit, details) {
    return item(category, 'food', category + '-' + key, name, type, target, unit, details);
  }
  return [
    food('time', timeName, 'time', timeTarget),
    food('grain', 'Крупа в сухому вигляді', 'number', '50–65', 'г'),
    food('protein', 'Білок', 'number', '30–35', 'г', { note: 'Кількість білка як макронутрієнта.' }),
    food('vegetables', 'Овочі', 'number', '200–250', 'г'),
    food('fats', 'Якісні жири', 'check'),
  ];
}

function dailyItems() {
  return [
    item('morning', 'habit', 'wake', 'Час пробудження', 'time'),
    item('morning', 'habit', 'tongue', 'Скребок для язика'),
    item('morning', 'habit', 'oil-morning', 'Полоскання кокосовою олією', 'check', '15 хв'),
    item('morning', 'habit', 'brush-morning', 'Чищення зубів'),
    item('morning', 'habit', 'warm-water', 'Тепла вода з дрібкою солі'),
    item(
      'morning',
      'habit',
      'daylight',
      'Природне денне світло',
      'check',
      '15 хв у перші 30 хв після пробудження',
    ),
    ...meal('breakfast', 'Час сніданку', '09:00–09:30'),
    ...meal('lunch', 'Час обіду', '14:00–15:00'),
    ...meal('dinner', 'Час вечері', '19:00'),
    item('day', 'food', 'water', 'Загальна кількість води', 'number', '2000', 'мл', {
      note: 'Вносьте сюди лише воду. Чай із лічильника чашок додається до загального об’єму автоматично.',
    }),
    item('day', 'food', 'tea', 'Трав’яний чай', 'counter', '2', 'чашки'),
    item('day', 'habit', 'caffeine', 'Кава / матча', 'time', 'До 10:00, через 30 хв після сніданку', '', {
      optional: true,
      naLabel: 'Не пила',
      anchor: 'breakfast',
      offset: 30,
    }),
    item('day', 'food', 'dark-meat', 'Темне м’ясо'),
    item('day', 'food', 'flaxseed', 'Мелене насіння льону', 'number', '15', 'г'),
    item('day', 'food', 'berries', 'Ягоди / поліфеноли'),
    item('day', 'food', 'cruciferous', 'Хрестоцвітні овочі'),
    item('day', 'food', 'fiber', 'Овочі з високим вмістом клітковини'),
    item('day', 'food', 'greens', 'Листова зелень'),
    item('day', 'food', 'olive-oil', 'Оливкова олія Extra Virgin'),
    item('day', 'food', 'omega-food', 'Джерела Омега-3'),
    item('day', 'food', 'spices', 'Спеції / куркума'),
    item('day', 'food', 'three-meals', 'Три повноцінні прийоми їжі без перекусів'),
    item('day', 'habit', 'oral-after-meal', 'Пробіотик для ротової порожнини після їжі', 'check', '', '', {
      courseId: 'oral-probiotic',
      protocolId,
    }),
    item('evening', 'habit', 'early-dinner', 'Вечеря приблизно за 4 години до сну'),
    item(
      'evening',
      'habit',
      'glasses',
      'Окуляри для блокування синього світла',
      'check',
      'За 2–3 години до сну',
    ),
    item('evening', 'habit', 'warm-light', 'Приглушене тепле освітлення'),
    item('evening', 'habit', 'quiet-evening', 'Без стимулюючого контенту перед сном'),
    item('evening', 'habit', 'bedroom', 'Прохолодна, тиха й темна кімната'),
    item('bed', 'habit', 'oil-bed', 'Полоскання кокосовою олією', 'check', '15 хв'),
    item('bed', 'habit', 'floss', 'Зубна нитка'),
    item('bed', 'habit', 'brush-bed', 'Чищення зубів'),
    item('bed', 'habit', 'oral-bed', 'Пробіотик для ротової порожнини', 'check', '', '', {
      courseId: 'oral-probiotic',
      protocolId,
    }),
    item('bed', 'habit', 'blanket', 'Важка ковдра'),
    item('bed', 'habit', 'sleep', 'Час засинання', 'time'),
    item('macros', 'food', 'kcal', 'Калорії', 'number', '1850', 'ккал'),
    item('macros', 'food', 'protein', 'Білки', 'number', '95–100', 'г'),
    item('macros', 'food', 'fat', 'Жири', 'number', '60–70', 'г'),
    item('macros', 'food', 'carbs', 'Вуглеводи', 'number', '170–200', 'г'),
    item('notes', 'note', 'wellbeing', 'Самопочуття', 'text'),
    item('notes', 'note', 'day-note', 'Нотатки дня', 'text'),
    item('notes', 'note', 'reactions', 'Реакції на добавки', 'text'),
    item('notes', 'note', 'sleep-notes', 'Особливості сну', 'text'),
    item('notes', 'note', 'cycle-notes', 'Спостереження щодо циклу', 'text'),
  ];
}

function supplementIntakes(courseList) {
  const courseById = new Map(courseList.map((entry) => [entry.id, entry]));
  function intake(category, courseId, dose = '1 капсула', details = {}) {
    const course = courseById.get(courseId);
    return item(category, 'supplement', category + '-' + courseId, course.name, 'check', '', course.unit, {
      protocolId,
      courseId,
      dose,
      ...details,
    });
  }
  function beforeMeal(category) {
    return [
      intake(category, 'taurine'),
      intake(category, 'tudca'),
      intake(category, 'nac'),
      intake(category, 'calcium-d-glucarate'),
      intake(category, 'inositol', '1 капсула', { note: 'Вміст змішати з водою.' }),
    ];
  }
  function artichoke(category) {
    return intake(category, 'artichoke', '1 капсула', { note: 'Після першого шматочка їжі.' });
  }
  return [
    intake('beforeBreakfast', 'sbo-probiotic', '2 капсули', {
      note: 'Альтернатива — за годину до сну.',
      alternative: { category: 'bed', anchor: 'sleep', offset: -60 },
    }),
    intake('breakfast', 'optimal-magnesium', '2 капсули'),
    intake('breakfast', 'pantothenic-acid'),
    intake('breakfast', 'omega-3'),
    intake('breakfast', 'pea'),
    intake('breakfast', 'phosphatidyl-choline'),
    intake('breakfast', 'd3-k2', '5 крапель'),
    intake('breakfast', 'selenium'),
    intake('breakfast', 'iodine', '3 краплі'),
    artichoke('breakfast'),
    intake('breakfast', 'vitamin-a', '1 крапля', { type: 'number', note: 'Фактична кількість крапель.' }),
    intake('afterBreakfast', 'methylguard', '2 капсули', { note: 'Інтервал із кофеїном — 1,5 години.' }),
    intake('between', 'colostrum-collagen', '1 мірна ложка', {
      note: 'Альтернатива — зі сніданком або після нього.',
    }),
    ...beforeMeal('beforeLunch'),
    intake('lunch', 'optimal-magnesium'),
    intake('lunch', 'omega-3'),
    intake('lunch', 'egcg'),
    artichoke('lunch'),
    intake('lunch', 'happy-saffron'),
    ...beforeMeal('beforeDinner'),
    intake('dinner', 'omega-3'),
    intake('dinner', 'pea'),
    intake('dinner', 'phosphatidyl-choline'),
    artichoke('dinner'),
    intake('dinner', 'happy-saffron', '2 капсули'),
    intake('dinner', 'vitamin-e', '2 капсули', { cycleMin: 14 }),
  ];
}

export function seedConfig() {
  const courseList = courses();
  return {
    protocols: [
      {
        id: protocolId,
        name: 'Протокол 1',
        note: 'Поступове введення добавок протягом 14 днів. Дати й дозування підтверджуються вручну.',
      },
    ],
    protocolId,
    categories: categories(),
    items: [...dailyItems(), ...supplementIntakes(courseList)],
    courses: courseList,
    schedule: { wake: '07:30', breakfast: '09:00', lunch: '14:00', dinner: '19:00', sleep: '23:00' },
  };
}
