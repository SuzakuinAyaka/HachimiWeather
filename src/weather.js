import { cityNameInLocale, cityQueries } from './city-names.js';
import { localized } from './i18n.js';

export const defaultCity = {
  id: 1816670,
  name: '北京',
  region: '中国',
  locale: 'zh-CN',
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: 'Asia/Shanghai',
};

const weatherCodes = {
  0: ['clear', 'sun', ['晴', '晴', 'Clear']],
  1: ['clear', 'sun', ['大致晴朗', '大致晴朗', 'Mostly clear']],
  2: ['partly', 'partly', ['局部多云', '局部多雲', 'Partly cloudy']],
  3: ['cloudy', 'cloud', ['阴', '陰', 'Overcast']],
  45: ['fog', 'fog', ['雾', '霧', 'Fog']],
  48: ['fog', 'fog', ['雾凇', '霧淞', 'Rime fog']],
  51: ['rain', 'rain', ['微量毛毛雨', '微量毛毛雨', 'Light drizzle']],
  53: ['rain', 'rain', ['毛毛雨', '毛毛雨', 'Drizzle']],
  55: ['rain', 'rain', ['密集毛毛雨', '密集毛毛雨', 'Heavy drizzle']],
  56: ['rain', 'rain', ['轻度冻毛毛雨', '輕度凍毛毛雨', 'Light freezing drizzle']],
  57: ['rain', 'rain', ['冻毛毛雨', '凍毛毛雨', 'Freezing drizzle']],
  61: ['rain', 'rain', ['小雨', '小雨', 'Light rain']],
  63: ['rain', 'rain', ['中雨', '中雨', 'Moderate rain']],
  65: ['rain', 'rain', ['大雨', '大雨', 'Heavy rain']],
  66: ['rain', 'rain', ['小冻雨', '小凍雨', 'Light freezing rain']],
  67: ['rain', 'rain', ['冻雨', '凍雨', 'Freezing rain']],
  71: ['snow', 'snow', ['小雪', '小雪', 'Light snow']],
  73: ['snow', 'snow', ['中雪', '中雪', 'Moderate snow']],
  75: ['snow', 'snow', ['大雪', '大雪', 'Heavy snow']],
  77: ['snow', 'snow', ['雪粒', '雪粒', 'Snow grains']],
  80: ['rain', 'rain', ['小阵雨', '小陣雨', 'Light showers']],
  81: ['rain', 'rain', ['阵雨', '陣雨', 'Showers']],
  82: ['rain', 'rain', ['强阵雨', '強陣雨', 'Heavy showers']],
  85: ['snow', 'snow', ['小阵雪', '小陣雪', 'Light snow showers']],
  86: ['snow', 'snow', ['强阵雪', '強陣雪', 'Heavy snow showers']],
  95: ['storm', 'storm', ['雷暴', '雷暴', 'Thunderstorm']],
  96: ['storm', 'storm', ['雷暴伴小冰雹', '雷暴伴小冰雹', 'Thunderstorm with light hail']],
  97: ['storm', 'storm', ['强雷暴', '強雷暴', 'Severe thunderstorm']],
  99: ['storm', 'storm', ['雷暴伴强冰雹', '雷暴伴強冰雹', 'Thunderstorm with heavy hail']],
};

export function condition(code, night = false, locale = 'zh-CN') {
  const [scene, icon, labels] = weatherCodes[code] ?? ['clear', 'unknown', ['天气未知', '天氣未知', 'Unknown weather']];
  const label = localized(labels, locale);
  return { label, scene, icon: night && icon === 'sun' ? 'moon' : night && icon === 'partly' ? 'cloud' : icon };
}

const number = (value) => Number.isFinite(value) ? value : null;
const timeOfDay = (value) => value?.split('T')[1] ?? null;

export function degrees(value) {
  return Number.isFinite(value) ? `${Math.round(value)}°` : '—';
}

function minutesSinceMidnight(time) {
  const parts = /^(\d{2}):(\d{2})$/.exec(time ?? '');
  if (!parts || Number(parts[1]) > 23 || Number(parts[2]) > 59) return NaN;
  return Number(parts[1]) * 60 + Number(parts[2]);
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

export function cityTime(now, timezone) {
  let formatter;
  const options = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  try {
    formatter = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timezone || 'UTC' });
  } catch {
    formatter = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
  }
  const parts = Object.fromEntries(formatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, clock: `${parts.hour}:${parts.minute}` };
}

export function cacheIsUsable(data, savedAt, now) {
  const age = now.getTime() - savedAt;
  return age >= 0 && age <= 3 * 60 * 60 * 1000 && data?.current?.time?.slice(0, 10) === cityTime(now, data.timezone).date;
}

export function forecastUrl(city) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m',
    hourly: 'temperature_2m,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '8',
    wind_speed_unit: 'ms',
  });
  return url;
}

export function normalizeForecast(data) {
  const { current, hourly, daily } = data;
  if (typeof current?.time !== 'string' || !Array.isArray(hourly?.time) || !Array.isArray(daily?.time)) {
    throw new Error('预报响应缺少时间数据');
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
    hourly: hourly.time.map((time, index) => ({
      time,
      temperature: number(hourly.temperature_2m?.[index]),
      rain: number(hourly.precipitation_probability?.[index]),
    })).filter(({ time }) => time > current.time).slice(0, 24),
    daily: daily.time.map((date, index) => ({
      date,
      code: number(daily.weather_code?.[index]),
      high: number(daily.temperature_2m_max?.[index]),
      low: number(daily.temperature_2m_min?.[index]),
      rain: number(daily.precipitation_probability_max?.[index]),
      sunrise: timeOfDay(daily.sunrise?.[index]),
      sunset: timeOfDay(daily.sunset?.[index]),
    })),
  };
}

async function getJson(url, signal, fetcher, cache) {
  const timeout = AbortSignal.timeout(10_000);
  const response = await fetcher(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache });
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
  return response.json();
}

export async function fetchForecast(city, { signal, fetcher = fetch, cache } = {}) {
  return normalizeForecast(await getJson(forecastUrl(city), signal, fetcher, cache));
}

export async function fetchCityRanges(cities, { signal, fetcher = fetch } = {}) {
  if (!cities.length) return new Map();
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: cities.map(({ latitude }) => latitude).join(','),
    longitude: cities.map(({ longitude }) => longitude).join(','),
    daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '1',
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
  url.search = new URLSearchParams({ ...params, language: locale === 'en' ? 'en' : 'zh' });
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

export async function searchCities(query, { locale = 'zh-CN', signal, fetcher = fetch } = {}) {
  if (Array.from(query.trim()).length < 2) return [];
  // 中文地名可能只在中文索引中有记录，匹配后按 ID 获取英文显示名。
  const matchingLocale = locale === 'en' && /\p{Script=Han}/u.test(query) ? 'zh-CN' : locale;
  const count = 8;
  const responses = await Promise.allSettled(cityQueries(query).map((name) =>
    getJson(geocodingUrl('search', matchingLocale, { name, count }), signal, fetcher)));
  signal?.throwIfAborted();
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
    const name = localized(['北京', '北京', 'Beijing'], locale);
    const region = localized(['中国', '中國', 'China'], locale);
    return { ...city, name, region, locale };
  }
  const data = await getJson(geocodingUrl('get', locale, { id: city.id }), signal, fetcher);
  if (data?.id !== city.id || typeof data.name !== 'string' || !data.name.trim()) {
    throw new Error('地名响应缺少城市信息');
  }
  const { name, region } = normalizeCity(data, locale);
  return { ...city, name, region, locale };
}
