// Cooked / dry weight, for plain grains in water. For the USDA SR28 pairs below,
// assume the solids are retained and round the ratio to one decimal place.
const yieldFromWater = (dry, cooked) => Math.round(10 * (100 - dry) / (100 - cooked)) / 10;
export const grainTable = [
  // Kitchen estimate for quinoa, including tricolour blends.
  { name: 'Кіноа', factor: 2.8, min: 2.5, max: 3, aliases: [
    'кіноа триколірна', 'кіноа трьохкольорова', 'кіноа трикольорова', 'кіноа трьохколірна',
    'кіноа триколор', 'кіноа мікс', 'кіноа 3 кольори', 'кіноа біла', 'кіноа чорна', 'кіноа червона',
    'кінва', 'киноа', 'киноа трехцветная', 'киноа трёхцветная', 'quinoa', 'tricolor quinoa',
    'tri color quinoa', 'tricolour quinoa', 'tri colour quinoa',
  ] },
  { name: 'Гречка', factor: yieldFromWater(8.41, 75.63), aliases: ['гречана крупа', 'гречка смажена', 'гречана каша', 'buckwheat'] }, // 20009/20010
  { name: 'Білий рис', factor: yieldFromWater(11.62, 68.44), aliases: ['рис', 'рис басматі', 'басматі', 'рис жасмин', 'жасмин', 'рис довгозернистий', 'white rice', 'rice'] }, // 20444/20445
  { name: 'Бурий рис', factor: yieldFromWater(11.8, 70.27), aliases: ['коричневий рис', 'нешліфований рис', 'brown rice'] }, // 20036/20037
  { name: 'Дикий рис', factor: yieldFromWater(7.76, 73.93), aliases: ['wild rice'] }, // 20088/20089
  { name: 'Пропарений рис', factor: yieldFromWater(9.86, 70.36), aliases: ['parboiled rice'] }, // 20446/20447
  { name: 'Булгур', factor: yieldFromWater(9, 77.76), aliases: ['булґур', 'bulgur'] }, // 20012/20013
  { name: 'Кускус', factor: yieldFromWater(8.56, 72.57), aliases: ['кус кус', 'couscous'] }, // 20028/20029
  { name: 'Пшоно', factor: yieldFromWater(8.67, 71.41), aliases: ['пшоняна каша', 'пшоняна крупа', 'millet'] }, // 20031/20032
  { name: 'Перловка', factor: yieldFromWater(10.09, 68.80), aliases: ['перлова крупа', 'перлова каша', 'перлівка', 'pearl barley'] }, // 20005/20006
  { name: 'Вівсянка', factor: yieldFromWater(10.84, 83.61), aliases: ['вівсяні пластівці', 'вівсяна каша', 'геркулес', 'овсянка', 'oatmeal', 'oats'] }, // 08120/08121
  { name: 'Кукурудзяна крупа', factor: yieldFromWater(11.37, 84.36), aliases: ['кукурудзяна каша', 'полента', 'corn grits'] }, // 08159/08164
  { name: 'Амарант', factor: yieldFromWater(11.29, 75.16), aliases: ['amaranth'] }, // 20001/20002
  { name: 'Спельта', factor: yieldFromWater(11.02, 66.56), aliases: ['spelt'] }, // 20140/20141
  { name: 'Теф', factor: yieldFromWater(8.82, 74.93), aliases: ['тефф', 'teff'] }, // 20142/20143
  { name: 'Камут', factor: yieldFromWater(11.07, 65.18), aliases: ['пшениця хорасан', 'kamut'] }, // 20138/20139
];

// Accept either word order, but don't treat a mixed dish as a single grain.
const key = (name) => name.normalize('NFC').toLowerCase().trim().replace(/\s+на воді$/, '')
  .split(/[\s\-‐‑–—]+/).sort().join(' ');
const lookup = new Map();
for (const { name, aliases, ...factors } of grainTable)
  for (const alias of [name, ...aliases]) lookup.set(key(alias), factors);

export function validGrain(grain) {
  if (!grain || typeof grain.name !== 'string' || grain.name.trim() !== grain.name ||
      !grain.name || grain.name.length > 80 || /[\r\n]/.test(grain.name)) return false;
  const { factor, min, max } = grain;
  const valid = (n) => Number.isFinite(n) && n >= 1 && n <= 20;
  return (factor === undefined || valid(factor)) &&
    ((min === undefined && max === undefined) || (valid(min) && valid(max) && min <= factor && factor <= max));
}

// Keep the factor with the entry so a table update cannot rewrite its history.
export function grainInfo(name, previous) {
  if (name === undefined) return previous;
  if (typeof name !== 'string') throw Error('Перевір назву крупи.');
  name = name.trim();
  if (!name) return undefined;
  if (previous?.name === name) return previous;
  const grain = { name, ...lookup.get(key(name)) };
  if (!validGrain(grain)) throw Error('Введи назву крупи до 80 символів.');
  return grain;
}

export function estimateDry({ grain, grainBasis, value }) {
  if (grainBasis !== 'cooked' || !grain?.factor || !Number.isFinite(value) || value < 0) return null;
  const grams = Math.round(value / grain.factor);
  if (!grain.min) return { grams };
  return { grams, low: Math.round(value / grain.max), high: Math.round(value / grain.min) };
}
