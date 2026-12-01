import en from './locales/en.js';
import zhCN from './locales/zh-cn.js';
import zhTW from './locales/zh-tw.js';

export const defaultLocale = 'zh-CN';
const catalogs = new Map([[defaultLocale, zhCN], ['zh-TW', zhTW], ['en', en]]);
const locales = [...catalogs.keys()];
let currentLocale = defaultLocale;
const dateFormatters = new Map();

export function resolveLocale(preferred, browserLanguages = []) {
  if (catalogs.has(preferred)) return preferred;
  for (const language of browserLanguages) {
    const normalized = language.toLowerCase();
    const exact = locales.find((locale) => locale.toLowerCase() === normalized);
    if (exact) return exact;
    const tag = normalized.split('-');
    if (tag[0] === 'zh') {
      if (tag.includes('hans')) return defaultLocale;
      return tag.some((part) => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? 'zh-TW' : defaultLocale;
    }
    const related = locales.find((locale) => locale.split('-')[0] === tag[0]);
    if (related) return related;
  }
  return defaultLocale;
}

export function locale() {
  return currentLocale;
}

export function setLocale(value) {
  currentLocale = resolveLocale(value);
}

export function t(key, values, language = currentLocale) {
  const catalog = catalogs.get(language) ?? catalogs.get(defaultLocale);
  const message = Object.hasOwn(catalog, key) ? catalog[key] : catalogs.get(defaultLocale)[key];
  return values ? message.replace(/\{(\w+)\}/g, (_, name) => values[name]) : message;
}

export function initializeLanguagePicker(select) {
  select.replaceChildren(...locales.map((language) => {
    const option = select.ownerDocument.createElement('option');
    option.value = language;
    option.lang = language;
    option.textContent = catalogs.get(language).languageName;
    return option;
  }));
  select.value = currentLocale;
}

export function formatDate(date, style) {
  const key = `${currentLocale}.${style}`;
  if (!dateFormatters.has(key)) {
    const options = {
      full: { month: 'long', day: 'numeric', weekday: 'long' },
      short: { month: 'numeric', day: 'numeric' },
      weekday: { weekday: 'short' },
    };
    // API 日期已是城市当地日期，按 UTC 格式化可避免浏览器时区改变日期。
    dateFormatters.set(key, new Intl.DateTimeFormat(currentLocale, { ...options[style], timeZone: 'UTC' }));
  }
  const parts = dateFormatters.get(key).formatToParts(new Date(`${date}T12:00:00Z`));
  // 中文等语言日期与星期连写（如“12月1日星期二”），在星期前补空格便于阅读。
  const weekdayIndex = parts.findIndex((part) => part.type === 'weekday');
  const previous = weekdayIndex > 0 ? parts[weekdayIndex - 1] : null;
  if (previous && !(previous.type === 'literal' && /\s$/.test(previous.value))) {
    parts[weekdayIndex].value = ` ${parts[weekdayIndex].value}`;
  }
  return parts.map((part) => part.value).join('');
}

export function translatePage(document) {
  document.documentElement.lang = currentLocale;
  document.title = t('title');
  document.querySelector('meta[name="description"]').content = t('description');
  document.getElementById('language-label-english').hidden = currentLocale.split('-')[0] === 'en';
  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-label]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nLabel));
  }
  const query = document.getElementById('city-query');
  query.placeholder = t('searchExample');
}
