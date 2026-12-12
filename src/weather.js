import { cityNameInLocale, cityQueries, loadCityCharacters } from './city-names.js';
import { defaultLocale, t } from './i18n.js';

export const defaultCity = {
  id: 1816670,
  name: t('defaultCityName', undefined, defaultLocale),
  region: t('defaultCityRegion', undefined, defaultLocale),
  locale: defaultLocale,
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: 'Asia/Shanghai',
};

const weatherCodes = {
  0: ['clear', 'sun'],
  1: ['clear', 'sun'],
  2: ['partly', 'partly'],
  3: ['cloudy', 'cloud'],
  45: ['fog', 'fog'],
  48: ['fog', 'fog'],
  51: ['rain', 'rain'],
  53: ['rain', 'rain'],
  55: ['rain', 'rain'],
  56: ['rain', 'rain'],
  57: ['rain', 'rain'],
  61: ['rain', 'rain'],
  63: ['rain', 'rain'],
  65: ['rain', 'rain'],
  66: ['rain', 'rain'],
  67: ['rain', 'rain'],
  71: ['snow', 'snow'],
  73: ['snow', 'snow'],
  75: ['snow', 'snow'],
  77: ['snow', 'snow'],
  80: ['rain', 'rain'],
  81: ['rain', 'rain'],
  82: ['rain', 'rain'],
  85: ['snow', 'snow'],
  86: ['snow', 'snow'],
  95: ['storm', 'storm'],
  96: ['storm', 'storm'],
  97: ['storm', 'storm'],
  99: ['storm', 'storm'],
};

export function condition(code, night = false, locale = defaultLocale) {
  const [scene, icon] = weatherCodes[code] ?? ['clear', 'unknown'];
  const label = t('weatherConditions', undefined, locale)[code] ?? t('unknownWeather', undefined, locale);
  return { label, scene, icon: night && icon === 'sun' ? 'moon' : night && icon === 'partly' ? 'cloud' : icon };
}

const number = (value) => Number.isFinite(value) ? value : null;
const timeOfDay = (value) => value?.split('T')[1] ?? null;

export function degrees(value) {
  return Number.isFinite(value) ? `${Math.round(value)}°` : '—';
}

// 日期列的数字部分：从本地 ISO 日期串直接切片，不做时区换算；
// 顺序（含两位简写年份的年开头变体）、分隔符与是否补零都由设置决定
// （补零关闭时月和日去掉前导 0，年份保持原样）。
export function dayNumber(date, format = 'md', separator = '-', pad = true) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return '';
  const fullYear = date.slice(0, 4);
  const shortYear = fullYear.slice(2);
  const month = pad ? date.slice(5, 7) : String(Number(date.slice(5, 7)));
  const day = pad ? date.slice(8) : String(Number(date.slice(8)));
  if (format === 'dm') return `${day}${separator}${month}`;
  if (format === 'ymd') return `${fullYear}${separator}${month}${separator}${day}`;
  if (format === 'ydm') return `${fullYear}${separator}${day}${separator}${month}`;
  if (format === 'y2md') return `${shortYear}${separator}${month}${separator}${day}`;
  if (format === 'y2dm') return `${shortYear}${separator}${day}${separator}${month}`;
  return `${month}${separator}${day}`;
}

function minutesSinceMidnight(time) {
  const parts = /^(\d{2}):(\d{2})$/.exec(time ?? '');
  if (!parts || Number(parts[1]) > 23 || Number(parts[2]) > 59) return NaN;
  return Number(parts[1]) * 60 + Number(parts[2]);
}

export function localDayPeriod({ date, clock }, forecast) {
  const day = forecast?.daily?.find((item) => item.date === date);
  const rise = minutesSinceMidnight(day?.sunrise);
  const set = minutesSinceMidnight(day?.sunset);
  const time = minutesSinceMidnight(clock);
  if (set > rise) return time >= rise && time < set ? 'day' : 'night';
  const current = forecast?.current;
  if (current?.time?.slice(0, 10) === date && typeof current.night === 'boolean') {
    return current.night ? 'night' : 'day';
  }
  // 缺少天气数据时，用当地 06:00 至 18:00 估算白天。
  return time >= 6 * 60 && time < 18 * 60 ? 'day' : 'night';
}

export function daylightProgress(day, clock) {
  const rise = minutesSinceMidnight(day?.sunrise);
  const set = minutesSinceMidnight(day?.sunset);
  const current = minutesSinceMidnight(clock);
  return set > rise && current >= rise && current <= set ? (current - rise) / (set - rise) : null;
}

export function temperatureExtremes(hours) {
  let low = -1;
  let high = -1;
  for (const [index, { temperature }] of hours.entries()) {
    if (!Number.isFinite(temperature)) continue;
    if (low === -1 || temperature < hours[low].temperature) low = index;
    if (high === -1 || temperature > hours[high].temperature) high = index;
  }
  return { low, high };
}

const cityFormatters = new Map();

export function cityTime(now, timezone) {
  const zone = timezone || 'UTC';
  let formatter = cityFormatters.get(zone);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat('en-GB', {
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        hourCycle: 'h23', timeZone: zone,
      });
    } catch {
      return cityTime(now, 'UTC');
    }
    cityFormatters.set(zone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, clock: `${parts.hour}:${parts.minute}` };
}

const cacheHours = 3;

export function cacheIsUsable(data, savedAt, now) {
  const age = now.getTime() - savedAt;
  return Number.isFinite(savedAt) && age >= 0 && age <= cacheHours * 60 * 60 * 1000 &&
    typeof data?.current?.time === 'string' && data.current.time.slice(0, 10) === cityTime(now, data.timezone).date;
}

export function readCachedForecast(cityId, read, now, unit = 'celsius') {
  for (const key of [`forecast.${cityId}`, 'forecast']) {
    const entry = read(key);
    if (entry?.cityId === cityId && forecastEntryIsUsable(entry, now, unit)) return entry;
  }
  return null;
}

// 缓存的温度与请求单位一致才可用；旧版缓存没有 unit 字段，视为摄氏。
function forecastEntryIsUsable({ data, savedAt, unit: savedUnit = 'celsius' }, now, unit = 'celsius') {
  return savedUnit === unit && Array.isArray(data?.hourly) && Array.isArray(data.daily) && cacheIsUsable(data, savedAt, now);
}

export function locationForecastArea({ latitude, longitude }) {
  // 按百分之一度划分缓存区域，设备定位的原始坐标只在当前页面使用。
  return `${Math.round(latitude * 100)},${Math.round(longitude * 100)}`;
}

export function readCachedLocationForecast(read, now, place, unit = 'celsius') {
  const entry = read('forecast.location');
  if (typeof entry?.area !== 'string' || (place && entry.area !== locationForecastArea(place))) return null;
  return forecastEntryIsUsable(entry, now, unit) ? entry : null;
}

export function forecastUrl(city, unit = 'celsius') {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m',
    hourly: 'temperature_2m,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,moonrise,moonset,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '8',
    wind_speed_unit: 'ms',
    temperature_unit: unit,
  });
  return url;
}

export function upcomingHours(data, { date, clock }) {
  const now = `${date}T${clock}`;
  return data.hourly.concat(data.hourlyReserve ?? []).filter(({ time }) => time > now).slice(0, 24);
}

export function normalizeForecast(data) {
  const { current, hourly, daily } = data;
  if (typeof current?.time !== 'string' || !Array.isArray(hourly?.time) || !Array.isArray(daily?.time)) {
    throw new Error('预报响应缺少时间数据');
  }
  // 缓存有效期内补足未来 24 小时，多留一小时覆盖数据时间与请求时间的偏差。
  const hours = [];
  for (const [index, time] of hourly.time.entries()) {
    if (time <= current.time) continue;
    hours.push({
      time,
      temperature: number(hourly.temperature_2m?.[index]),
      rain: number(hourly.precipitation_probability?.[index]),
    });
    if (hours.length === 24 + cacheHours + 1) break;
  }
  return {
    timezone: data.timezone,
    current: {
      time: current.time,
      temperature: number(current.temperature_2m),
      feelsLike: number(current.apparent_temperature),
      humidity: number(current.relative_humidity_2m),
      wind: number(current.wind_speed_10m),
      windDirection: number(current.wind_direction_10m),
      code: number(current.weather_code),
      night: current.is_day === 0,
    },
    hourly: hours.slice(0, 24),
    hourlyReserve: hours.slice(24),
    daily: daily.time.map((date, index) => ({
      date,
      code: number(daily.weather_code?.[index]),
      high: number(daily.temperature_2m_max?.[index]),
      low: number(daily.temperature_2m_min?.[index]),
      rain: number(daily.precipitation_probability_max?.[index]),
      sunrise: timeOfDay(daily.sunrise?.[index]),
      sunset: timeOfDay(daily.sunset?.[index]),
      moonrise: timeOfDay(daily.moonrise?.[index]),
      moonset: timeOfDay(daily.moonset?.[index]),
    })),
  };
}

async function getJson(url, signal, fetcher, cache) {
  const timeout = AbortSignal.timeout(10_000);
  const response = await fetcher(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache });
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
  return response.json();
}

export async function fetchForecast(city, { signal, fetcher = fetch, cache, unit = 'celsius' } = {}) {
  return normalizeForecast(await getJson(forecastUrl(city, unit), signal, fetcher, cache));
}

export async function fetchCityRanges(cities, { signal, fetcher = fetch, unit = 'celsius' } = {}) {
  if (!cities.length) return new Map();
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: cities.map(({ latitude }) => latitude).join(','),
    longitude: cities.map(({ longitude }) => longitude).join(','),
    daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '1',
    temperature_unit: unit,
  });
  const payload = await getJson(url, signal, fetcher);
  const forecasts = Array.isArray(payload) ? payload : [payload];
  if (forecasts.length !== cities.length) throw new Error('城市天气响应数量与请求不符');
  return new Map(cities.map(({ id }, index) => {
    const item = forecasts[index];
    return [id, {
      date: item?.daily?.time?.[0],
      high: number(item?.daily?.temperature_2m_max?.[0]),
      low: number(item?.daily?.temperature_2m_min?.[0]),
      timezone: item?.timezone,
    }];
  }));
}

export function isCity(city) {
  return Number.isInteger(city?.id) && typeof city.name === 'string' && city.name.trim() !== '' &&
    Number.isFinite(city.latitude) && Math.abs(city.latitude) <= 90 &&
    Number.isFinite(city.longitude) && Math.abs(city.longitude) <= 180;
}

function geocodingUrl(endpoint, locale, params) {
  const url = new URL(`https://geocoding-api.open-meteo.com/v1/${endpoint}`);
  // 上游的 zh 地名覆盖比 zh-TW 完整，两种中文界面共享该结果再统一字形。
  url.search = new URLSearchParams({ ...params, language: locale.split('-')[0] });
  return url;
}

function normalizeCity(place, locale) {
  const { id, name, latitude, longitude, timezone, country, admin1 } = place;
  const displayName = cityNameInLocale(name, locale);
  const parts = [admin1, country].filter(Boolean).map((part) => {
    // 部分上游行政区包含并列别名，字形转换后合并重复名称。
    return [...new Set(part.split(' or ').map((alias) => cityNameInLocale(alias, locale)))].join(' or ');
  });
  return {
    id, name: displayName, latitude, longitude, timezone, locale,
    region: [...new Set(parts)].filter((part) => part !== displayName).join(' · '),
  };
}

export async function searchCities(query, { locale = defaultLocale, signal, fetcher = fetch } = {}) {
  if (Array.from(query.trim()).length < 2) return [];
  // 中文地名可能只在中文索引中有记录，匹配后按 ID 获取英文显示名。
  const matchingLocale = locale.split('-')[0] === 'en' && /\p{Script=Han}/u.test(query) ? defaultLocale : locale;
  const count = 8;
  await loadCityCharacters(query);
  signal?.throwIfAborted();
  const responses = await Promise.allSettled(cityQueries(query).map((name) =>
    getJson(geocodingUrl('search', matchingLocale, { name, count }), signal, fetcher)));
  signal?.throwIfAborted();
  // 拼音或英文查询也可能返回中文地名。
  if (matchingLocale.startsWith('zh')) {
    const places = responses.flatMap((response) => response.value?.results ?? []).filter(isCity);
    await loadCityCharacters(...places.flatMap(({ name, admin1, country }) => [name, admin1, country]));
    signal?.throwIfAborted();
  }
  const cities = new Map();
  for (const response of responses) {
    if (response.status !== 'fulfilled') continue;
    for (const place of response.value.results ?? []) {
      if (cities.size >= count) break;
      if (isCity(place) && !cities.has(place.id)) cities.set(place.id, normalizeCity(place, matchingLocale));
    }
  }
  const failure = responses.find((response) => response.status === 'rejected');
  if (!cities.size && failure) throw failure.reason;
  const matches = [...cities.values()];
  if (matchingLocale === locale) return matches;
  const translated = await Promise.all(matches.map((place) =>
    localizeCity(place, locale, { signal, fetcher }).catch(() => place)));
  signal?.throwIfAborted();
  return translated;
}

export async function localizeCity(city, locale, { signal, fetcher = fetch } = {}) {
  if (city.locale === locale) return city;
  if (city.id === defaultCity.id) {
    const name = t('defaultCityName', undefined, locale);
    const region = t('defaultCityRegion', undefined, locale);
    return { ...city, name, region, locale };
  }
  const data = await getJson(geocodingUrl('get', locale, { id: city.id }), signal, fetcher);
  if (data?.id !== city.id || typeof data.name !== 'string' || !data.name.trim()) {
    throw new Error('地名响应缺少城市信息');
  }
  if (locale.startsWith('zh')) await loadCityCharacters(data.name, data.admin1, data.country);
  const { name, region } = normalizeCity(data, locale);
  return { ...city, name, region, locale };
}
