export const defaultCity = {
  id: 1816670,
  name: '北京',
  region: '中国',
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: 'Asia/Shanghai',
};

const weatherCodes = {
  0: ['晴', 'clear', 'sun'],
  1: ['大致晴朗', 'clear', 'sun'],
  2: ['局部多云', 'partly', 'partly'],
  3: ['阴', 'cloudy', 'cloud'],
  45: ['雾', 'fog', 'fog'],
  48: ['雾凇', 'fog', 'fog'],
  51: ['微量毛毛雨', 'rain', 'rain'],
  53: ['毛毛雨', 'rain', 'rain'],
  55: ['密集毛毛雨', 'rain', 'rain'],
  56: ['轻度冻毛毛雨', 'rain', 'rain'],
  57: ['冻毛毛雨', 'rain', 'rain'],
  61: ['小雨', 'rain', 'rain'],
  63: ['中雨', 'rain', 'rain'],
  65: ['大雨', 'rain', 'rain'],
  66: ['小冻雨', 'rain', 'rain'],
  67: ['冻雨', 'rain', 'rain'],
  71: ['小雪', 'snow', 'snow'],
  73: ['中雪', 'snow', 'snow'],
  75: ['大雪', 'snow', 'snow'],
  77: ['雪粒', 'snow', 'snow'],
  80: ['小阵雨', 'rain', 'rain'],
  81: ['阵雨', 'rain', 'rain'],
  82: ['强阵雨', 'rain', 'rain'],
  85: ['小阵雪', 'snow', 'snow'],
  86: ['强阵雪', 'snow', 'snow'],
  95: ['雷暴', 'storm', 'storm'],
  96: ['雷暴伴小冰雹', 'storm', 'storm'],
  97: ['强雷暴', 'storm', 'storm'],
  99: ['雷暴伴强冰雹', 'storm', 'storm'],
};

export function condition(code, night = false) {
  const [label, scene, icon] = weatherCodes[code] ?? ['天气未知', 'clear', 'unknown'];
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

async function getJson(url, signal, fetcher) {
  const timeout = AbortSignal.timeout(10_000);
  const response = await fetcher(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
  return response.json();
}

export async function fetchForecast(city, { signal, fetcher = fetch } = {}) {
  return normalizeForecast(await getJson(forecastUrl(city), signal, fetcher));
}

export function isCity(city) {
  return Number.isInteger(city?.id) && typeof city.name === 'string' && city.name.trim() !== '' &&
    Number.isFinite(city.latitude) && Math.abs(city.latitude) <= 90 &&
    Number.isFinite(city.longitude) && Math.abs(city.longitude) <= 180;
}

export async function searchCities(query, { signal, fetcher = fetch } = {}) {
  const name = query.trim();
  if (Array.from(name).length < 2) return [];
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name, language: 'zh', count: '8' });
  const data = await getJson(url, signal, fetcher);
  return (data.results ?? []).filter(isCity).map(({ id, name, latitude, longitude, timezone, admin1, country }) => ({
    id, name, latitude, longitude, timezone,
    region: [...new Set([admin1, country])].filter((part) => part && part !== name).join(' · '),
  }));
}
