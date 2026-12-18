// Protein per 100 g of cooked edible meat, USDA Standard Reference 28. Comments
// identify the NDB entries. Poultry weights exclude skin and bones.
export const meats = [
  { name: 'Куряче філе', per100: 31.02, method: 'запечене',
    aliases: ['курка', 'курятина', 'куряче філе запечене', 'курка запечена', 'філе курки', 'куряча грудка', 'куряча грудка без шкіри', 'куряча грудинка', 'chicken breast'] }, // 05064
  { name: 'Куряче філе, тушковане', per100: 28.98,
    aliases: ['куряче філе тушковане', 'тушкована курка', 'тушкована куряча грудка'] }, // 05065
  { name: 'Куряче філе, смажене', per100: 33.44,
    aliases: ['куряче філе смажене', 'смажена курка', 'смажена куряча грудка'] }, // 05063
  { name: 'Куряче стегно', per100: 24.76, method: 'запечене',
    aliases: ['стегно курки', 'стегно куряче без шкіри', 'філе курячого стегна'] }, // 05098
  { name: 'Куряча ніжка', per100: 24.22, method: 'запечене',
    aliases: ['ніжка курки', 'курячий окіст'] }, // 05082
  { name: 'Філе індички', per100: 29.51, method: 'запечене',
    aliases: ['індичка', 'індичатина', 'індик', 'грудка індички', 'індиче філе', 'філе індика', 'turkey breast'] }, // 05711
  { name: 'Стегно індички', per100: 25.14, method: 'запечене',
    aliases: ['індиче стегно', 'філе стегна індички', 'стегно індика'] }, // 05722
  { name: 'Качка', per100: 23.48, method: 'запечена', aliases: ['качатина'] }, // 05142
  { name: 'Яловичий стейк', per100: 26.96, method: 'гриль',
    aliases: ['яловичина', 'стейк з яловичини', 'beef'] }, // 13930
  { name: 'Яловича вирізка', per100: 29.04, method: 'гриль',
    aliases: ['вирізка яловичини', 'пісна яловичина'] }, // 23600
  { name: 'Яловичий фарш 10% жиру', per100: 28.45, method: 'обсмажений',
    aliases: ['фарш яловичий', 'фарш яловичий 10%', 'фарш з яловичини'] }, // 23565
  { name: 'Теляча корейка', per100: 26.32, method: 'запечена', aliases: ['телятина'] }, // 17109
  { name: 'Свиняча вирізка', per100: 26.17, method: 'запечена',
    aliases: ['свинина', 'вирізка свинини', 'свинина вирізка', 'pork tenderloin'] }, // 10061
  { name: 'Бараняча нога', per100: 28.30, method: 'запечена', aliases: ['баранина', 'ягнятина'] }, // 17014
  { name: 'Кролик', per100: 29.06, method: 'запечений', aliases: ['кролятина'] }, // 17178
  { name: 'Куряча печінка', per100: 24.46, method: 'відварена', aliases: ['печінка курки'] }, // 05028
  { name: 'Яловича печінка', per100: 29.08, method: 'тушкована', aliases: ['печінка яловичини'] }, // 13326
];

const key = (name) => name.normalize('NFC').trim().toLowerCase().split(/[,\s]+/).sort().join(' ');
const lookup = new Map();
for (const meat of meats) {
  for (const name of [meat.name, ...meat.aliases]) lookup.set(key(name), meat);
  if (meat.method) lookup.set(key(meat.name + ' ' + meat.method), meat);
}
export const findMeat = (name) => lookup.get(key(name));

// Keep the original factor on edits, even if a future reference table changes.
export function meatPortion(name, grams, customRate, previous) {
  const entry = findMeat(name);
  const label = entry?.name ?? name.trim();
  const per100 = entry && previous?.name === label ? previous.per100 : entry?.per100 ?? customRate;
  return { name: label, grams, per100 };
}

export function validMeat(m) {
  return !!m && typeof m.name === 'string' && m.name.length > 0 && m.name.length <= 80 &&
    m.name.trim() === m.name && !/[\r\n]/.test(m.name) &&
    Number.isFinite(m.grams) && m.grams >= 0 &&
    Number.isFinite(m.per100) && m.per100 > 0 && m.per100 <= 100 &&
    Number.isFinite(m.grams * m.per100);
}

export function proteinGrams(meat) {
  if (!validMeat(meat)) throw Error('Перевір назву, вагу та вміст білка на 100 г.');
  return Math.round(meat.grams * meat.per100 / 10) / 10;
}
