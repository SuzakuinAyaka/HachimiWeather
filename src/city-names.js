function characterMap(pairs) {
  const map = new Map();
  const characters = Array.from(pairs);
  for (let index = 0; index < characters.length; index += 2) {
    map.set(characters[index], characters[index + 1]);
  }
  return map;
}

let simplified;
let traditional;

export async function loadCityCharacters(...parts) {
  if (simplified || !parts.some((part) => /\p{Script=Han}/u.test(part))) return;
  try {
    const pairs = await import('./chinese-characters.js');
    if (simplified) return;
    simplified = characterMap(pairs.traditionalToSimplified);
    traditional = characterMap(pairs.simplifiedToTraditional);
  } catch {
    // 离线时仍可显示、查询原地名。
  }
}

function convert(text, map) {
  if (!map) return text;
  return Array.from(text, (character) => map.get(character) ?? character).join('');
}

// 这些常见中文地名在 GeoNames 中可能缺少别名，或直接查询会匹配其他地点。
const aliases = new Map([
  ['台北', 'Taipei'],
  ['台北市', 'Taipei'],
  ['新北', 'New Taipei'],
  ['新北市', 'New Taipei'],
  ['台中', 'Taichung'],
  ['台中市', 'Taichung'],
  ['台南', 'Tainan'],
  ['台南市', 'Tainan'],
  ['台东', 'Taitung'],
  ['台东县', 'Taitung'],
  ['东京', 'Tokyo'],
  ['东京都', 'Tokyo'],
  ['伦敦', 'London'],
  ['罗马', 'Rome'],
  ['纽约', 'New York'],
  ['纽约市', 'New York'],
  ['首尔', 'Seoul'],
  ['悉尼', 'Sydney'],
  ['雪梨', 'Sydney'],
  ['墨尔本', 'Melbourne'],
  ['旧金山', 'San Francisco'],
  ['三藩市', 'San Francisco'],
]);

export function cityQueries(query) {
  const original = query.normalize('NFKC').trim();
  const simple = convert(original, simplified);
  const [name, ...qualifier] = simple.split(',');
  const alias = aliases.get(name.trim());
  return [...new Set([
    ...(alias ? [[alias, ...qualifier].join(',')] : []),
    original,
    simple,
    convert(simple, traditional),
  ])];
}

export function cityNameInLocale(name, locale) {
  if (!locale.startsWith('zh')) return name;
  const simple = convert(name, simplified);
  if (locale !== 'zh-TW') return simple;
  // 以简体名称为共同底稿，统一同一个地名的简繁字符。
  return convert(simple, traditional);
}
