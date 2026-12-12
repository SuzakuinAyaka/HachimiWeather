import assert from 'node:assert/strict';
import test from 'node:test';

test('壁纸在所选城市当地的日出进入白天、日落进入夜间', async () => {
  const { cityTime, localDayPeriod } = await import('../src/weather.js');
  const forecast = {
    current: { time: '2026-12-01T16:55', night: false },
    daily: [{ date: '2026-12-01', sunrise: '07:18', sunset: '16:57' }],
  };
  const periodAt = (time) => localDayPeriod(cityTime(new Date(time), 'Asia/Shanghai'), forecast);
  assert.equal(periodAt('2026-11-30T23:17:00Z'), 'night');
  assert.equal(periodAt('2026-11-30T23:18:00Z'), 'day');
  assert.equal(periodAt('2026-12-01T08:56:00Z'), 'day');
  assert.equal(periodAt('2026-12-01T08:57:00Z'), 'night');
});

test('缺少日出日落时使用同日的昼夜数据，离线时按当地时钟估算', async () => {
  const { localDayPeriod } = await import('../src/weather.js');
  const date = '2026-12-01';
  const forecast = { current: { time: '2026-12-01T12:00', night: true }, daily: [{ date, sunrise: null, sunset: null }] };
  assert.equal(localDayPeriod({ date, clock: '12:00' }, forecast), 'night');
  assert.equal(localDayPeriod({ date: '2026-12-02', clock: '12:00' }, forecast), 'day');
  assert.equal(localDayPeriod({ date, clock: '05:59' }, null), 'night');
  assert.equal(localDayPeriod({ date, clock: '06:00' }, null), 'day');
  assert.equal(localDayPeriod({ date, clock: '18:00' }, null), 'night');
});

test('按请求顺序批量获取各城市当地当天的最高和最低温', async () => {
  const { fetchCityRanges } = await import('../src/weather.js');
  const cities = [{ id: 1, latitude: 31.8, longitude: 119.9 }, { id: 2, latitude: 48.9, longitude: 2.4 }];
  const forecast = { timezone: 'Asia/Shanghai', daily: { time: ['2026-11-30'], temperature_2m_max: [12.5], temperature_2m_min: [0] } };
  const result = await fetchCityRanges(cities, { fetcher: async (url) => {
    assert.equal(url.searchParams.get('latitude'), '31.8,48.9');
    assert.equal(url.searchParams.get('longitude'), '119.9,2.4');
    assert.equal(url.searchParams.get('forecast_days'), '1');
    assert.equal(url.searchParams.get('timezone'), 'auto');
    assert.equal(url.searchParams.get('daily'), 'temperature_2m_max,temperature_2m_min');
    return { ok: true, json: async () => [forecast, { timezone: 'Europe/Paris', daily: { time: ['2026-11-29'] } }] };
  } });
  assert.deepEqual([...result], [[1, { date: '2026-11-30', high: 12.5, low: 0, timezone: 'Asia/Shanghai' }], [2, { date: '2026-11-29', high: null, low: null, timezone: 'Europe/Paris' }]]);
  assert.deepEqual([...(await fetchCityRanges(cities.slice(0, 1), { fetcher: async () => ({ ok: true, json: async () => forecast }) }))], [[1, result.get(1)]]);
  await assert.rejects(fetchCityRanges(cities, { fetcher: async () => ({ ok: true, json: async () => [forecast] }) }), /数量/);
});

test('预报请求按当地时区覆盖今天和未来七天', async () => {
  const { forecastUrl } = await import('../src/weather.js');
  const url = forecastUrl({ latitude: 31.81, longitude: 119.97 });
  assert.equal(url.origin, 'https://api.open-meteo.com');
  assert.equal(url.searchParams.get('latitude'), '31.81');
  assert.equal(url.searchParams.get('longitude'), '119.97');
  assert.equal(url.searchParams.get('timezone'), 'auto');
  assert.equal(url.searchParams.get('forecast_days'), '8');
  assert.ok(url.searchParams.get('current').split(',').includes('is_day'));
  const daily = url.searchParams.get('daily').split(',');
  assert.ok(daily.includes('sunset'));
  assert.ok(daily.includes('moonrise'));
  assert.ok(daily.includes('moonset'));
});

test('月出月落保留城市当地时间，独立处理当天缺少的事件', async () => {
  const { normalizeForecast } = await import('../src/weather.js');
  const data = normalizeForecast({
    timezone: 'Asia/Shanghai',
    current: { time: '2026-12-17T12:00' },
    hourly: { time: [] },
    daily: {
      time: ['2026-12-17', '2026-12-18', '2026-12-19'],
      moonrise: ['2026-12-17T11:51', '2026-12-18T12:19'],
      moonset: [null, '2026-12-18T00:20', '2026-12-19T01:21'],
    },
  });
  assert.deepEqual(data.daily.map(({ moonrise, moonset }) => [moonrise, moonset]), [
    ['11:51', null], ['12:19', '00:20'], [null, '01:21'],
  ]);
});

test('逐小时预报跳过已开始的小时，跨午夜连续提供 24 项', async () => {
  const { normalizeForecast } = await import('../src/weather.js');
  const time = ['2026-11-29T23:00', ...Array.from({ length: 24 }, (_, hour) =>
    `2026-11-30T${String(hour).padStart(2, '0')}:00`), '2026-12-01T00:00'];
  const data = normalizeForecast({
    timezone: 'Asia/Shanghai',
    current: { time: '2026-11-29T23:15', temperature_2m: 8 },
    hourly: { time, temperature_2m: time.map((_, index) => index), precipitation_probability: [0, null] },
    daily: { time: ['2026-11-29', '2026-11-30'], temperature_2m_min: [5, 3] },
  });
  assert.equal(data.hourly.length, 24);
  assert.deepEqual(data.hourly[0], { time: '2026-11-30T00:00', temperature: 1, rain: null });
  assert.equal(data.hourly.at(-1).time, '2026-11-30T23:00');
  assert.equal(data.daily[1].low, 3);
  assert.equal(data.current.temperature, 8);
});

test('缓存逐小时预报按城市当前时间向后补齐，旧缓存只展示仍在未来的记录', async () => {
  const { normalizeForecast, upcomingHours } = await import('../src/weather.js');
  const time = Array.from({ length: 40 }, (_, i) =>
    new Date(Date.UTC(2026, 11, 12, 10 + i)).toISOString().slice(0, 16));
  const data = normalizeForecast({
    current: { time: '2026-12-12T10:45' },
    hourly: { time, temperature_2m: time.map((_, i) => i) },
    daily: { time: ['2026-12-12'] },
  });
  const local = { date: '2026-12-12', clock: '13:59' };
  const hours = upcomingHours(data, local);
  assert.equal(hours.length, 24);
  assert.equal(hours[0].time, '2026-12-12T14:00');
  assert.equal(hours.at(-1).time, '2026-12-13T13:00');
  assert.equal(hours.at(-1).temperature, 27);
  assert.equal(upcomingHours({ hourly: data.hourly }, local).length, 21);
  assert.equal(data.hourly[0].time, '2026-12-12T11:00');
});

test('缺失的温度与零度分别显示，天气码映射到对应的场景', async () => {
  const { degrees, condition } = await import('../src/weather.js');
  assert.equal(degrees(null), '—');
  assert.equal(degrees(0), '0°');
  assert.equal(condition(null).label, '天气未知');
  assert.equal(condition(0, true).icon, 'moon');
  assert.equal(condition(66).scene, 'rain');
  assert.equal(condition(77).scene, 'snow');
  assert.equal(condition(97).scene, 'storm');
});

test('城市搜索保留同名城市的地点信息并过滤不完整记录', async () => {
  const { searchCities } = await import('../src/weather.js');
  const results = await searchCities(' Paris ', { fetcher: async (url) => {
    assert.equal(url.searchParams.get('name'), 'Paris');
    assert.equal(url.searchParams.get('language'), 'zh');
    return { ok: true, json: async () => ({ results: [
      { id: 1, name: '巴黎', latitude: 48.86, longitude: 2.35, admin1: '法兰西岛', country: '法国' },
      { id: 2, name: '巴黎', latitude: 33.66, longitude: -95.55, admin1: '得克萨斯州', country: '美国' },
      { id: 3, name: '巴黎', latitude: null, longitude: 0 },
    ] }) };
  } });
  assert.deepEqual(results.map(({ id, region }) => [id, region]), [[1, '法兰西岛 · 法国'], [2, '得克萨斯州 · 美国']]);
});

test('繁体查询同时匹配简体别名，结果显示为繁体并按 ID 去重', async () => {
  const { searchCities } = await import('../src/weather.js');
  const queries = [];
  const results = await searchCities('蘇州', { locale: 'zh-TW', fetcher: async (url) => {
    const name = url.searchParams.get('name');
    queries.push(name);
    assert.equal(url.searchParams.get('language'), 'zh');
    return { ok: true, json: async () => ({ results: name === '苏州' ? [
      { id: 1886760, name: '苏州', latitude: 31.3, longitude: 120.6, admin1: '江苏', country: '中国' },
      { id: 1886760, name: '蘇州', latitude: 31.3, longitude: 120.6 },
    ] : [] }) };
  } });
  assert.deepEqual(queries, ['蘇州', '苏州']);
  assert.deepEqual(results.map(({ id, name, region }) => [id, name, region]), [[1886760, '蘇州', '江蘇 · 中國']]);
});

test('台北别名命中正确地点，保留原始查询与网络失败的区分', async () => {
  const { searchCities } = await import('../src/weather.js');
  const taipei = { id: 1668341, name: 'Taipei', latitude: 25, longitude: 121 };
  const results = await searchCities('臺北市', { locale: 'en', fetcher: async (url) => {
    if (url.pathname.endsWith('/get')) return { ok: true, json: async () => taipei };
    return { ok: true, json: async () => ({ results: url.searchParams.get('name') === 'Taipei' ? [taipei] : [] }) };
  } });
  assert.equal(results[0]?.id, 1668341);
  await assert.rejects(searchCities('臺北市', { fetcher: async () => { throw new Error('offline'); } }), /offline/);
});

test('英文界面的中文查询可使用中文索引匹配，再取回英文地名', async () => {
  const { searchCities } = await import('../src/weather.js');
  const place = { id: 1814906, name: '重庆', latitude: 29.56, longitude: 106.55 };
  const results = await searchCities('重慶', { locale: 'en', fetcher: async (url) => {
    const language = url.searchParams.get('language');
    if (url.pathname.endsWith('/get')) {
      assert.equal(language, 'en');
      return { ok: true, json: async () => ({ ...place, name: 'Chongqing' }) };
    }
    const results = language === 'zh' && url.searchParams.get('name') === '重庆' ? [place] : [];
    return { ok: true, json: async () => ({ results }) };
  } });
  assert.equal(results[0]?.name, 'Chongqing');
  assert.equal(results[0]?.latitude, place.latitude);
});

test('旧城市可按 ID 获取英文地名，保留原来的坐标和时区', async () => {
  const { localizeCity } = await import('../src/weather.js');
  const place = { id: 1, name: '巴黎', region: '法国', latitude: 48.86, longitude: 2.35, timezone: 'Europe/Paris' };
  const translated = await localizeCity(place, 'en', { fetcher: async (url) => {
    assert.equal(url.pathname, '/v1/get');
    assert.equal(url.searchParams.get('id'), '1');
    assert.equal(url.searchParams.get('language'), 'en');
    return { ok: true, json: async () => ({ id: 1, name: 'Paris', latitude: 49, longitude: 2, country: 'France' }) };
  } });
  assert.deepEqual(translated, { ...place, name: 'Paris', region: 'France', locale: 'en' });
});

test('按浏览器语言选择简中、繁中或英文，天气状态同步翻译', async () => {
  const { resolveLocale } = await import('../src/i18n.js');
  const { condition } = await import('../src/weather.js');
  assert.equal(resolveLocale(null, ['fr', 'zh-HK', 'en-US']), 'zh-TW');
  assert.equal(resolveLocale(null, ['zh-Hans-TW']), 'zh-CN');
  assert.equal(resolveLocale('en', ['zh-CN']), 'en');
  assert.equal(resolveLocale(null, ['fr']), 'zh-CN');
  assert.equal(condition(63, false, 'en').label, 'Moderate rain');
  assert.equal(condition(95, false, 'zh-TW').label, '雷暴');
});

test('时钟和缓存日期使用城市时区，午夜不显示上一日缓存', async () => {
  const { cityTime, cacheIsUsable } = await import('../src/weather.js');
  const midnight = new Date('2026-11-29T16:02:00Z');
  assert.equal(cityTime(midnight, 'Asia/Shanghai').clock, '00:02');
  assert.equal(cityTime(midnight, 'Asia/Shanghai').date, '2026-11-30');
  const cached = { current: { time: '2026-11-29T23:45' }, timezone: 'Asia/Shanghai' };
  const savedAt = Date.parse('2026-11-29T15:50:00Z');
  assert.ok(cacheIsUsable(cached, savedAt, new Date('2026-11-29T15:55:00Z')));
  assert.equal(cacheIsUsable(cached, savedAt, midnight), false);
});

test('每个城市使用自己的近期预报，旧版缓存仍可按城市读取', async () => {
  const { readCachedForecast } = await import('../src/weather.js');
  const now = new Date('2026-11-30T02:20:00Z');
  const forecast = (cityId, temperature, savedAt) => ({
    cityId, savedAt: Date.parse(savedAt),
    data: { timezone: 'Asia/Shanghai', current: { time: '2026-11-30T10:00', temperature }, hourly: [], daily: [] },
  });
  const cache = new Map([
    ['forecast.1', forecast(1, 12, '2026-11-30T02:15:00Z')],
    ['forecast.2', forecast(2, 7, '2026-11-30T02:00:00Z')],
    ['forecast', forecast(3, 20, '2026-11-30T02:10:00Z')],
    ['forecast.4', forecast(4, 1, '2026-11-29T23:00:00Z')],
    ['forecast.5', { ...forecast(5, 1, '2026-11-30T02:00:00Z'), data: { current: { time: 123 } } }],
  ]);
  const read = (key) => cache.get(key);
  assert.equal(readCachedForecast(1, read, now)?.data.current.temperature, 12);
  assert.equal(readCachedForecast(2, read, now)?.data.current.temperature, 7);
  assert.equal(readCachedForecast(3, read, now)?.data.current.temperature, 20);
  assert.equal(readCachedForecast(4, read, now), null);
  assert.equal(readCachedForecast(5, read, now), null);
  assert.equal(readCachedForecast(6, read, now), null);
});

test('上次定位预报可在等待定位时读取，新位置只能复用同一区域的缓存', async () => {
  const { readCachedLocationForecast } = await import('../src/weather.js');
  const now = new Date('2026-11-30T02:20:00Z');
  const entry = {
    area: '3181,11998',
    savedAt: Date.parse('2026-11-30T02:10:00Z'),
    data: { timezone: 'Asia/Shanghai', current: { time: '2026-11-30T10:00', temperature: 12 }, hourly: [], daily: [] },
  };
  const read = (key) => key === 'forecast.location' ? entry : null;
  assert.equal(readCachedLocationForecast(read, now), entry);
  assert.equal(readCachedLocationForecast(read, now, { latitude: 31.812, longitude: 119.979 }), entry);
  assert.equal(readCachedLocationForecast(read, now, { latitude: 31.221, longitude: 121.489 }), null);
  assert.equal(readCachedLocationForecast(read, new Date('2026-11-30T06:00:00Z')), null);
});

test('缓存与请求的温度单位不一致时不复用', async () => {
  const { readCachedForecast, readCachedLocationForecast } = await import('../src/weather.js');
  const now = new Date('2026-11-30T02:20:00Z');
  const entry = (unit) => ({
    cityId: 1,
    savedAt: Date.parse('2026-11-30T02:15:00Z'),
    unit,
    data: { timezone: 'Asia/Shanghai', current: { time: '2026-11-30T10:00', temperature: 12 }, hourly: [], daily: [] },
  });
  const cache = new Map([['forecast.1', entry('fahrenheit')]]);
  const read = (key) => cache.get(key);
  assert.equal(readCachedForecast(1, read, now, 'fahrenheit')?.data.current.temperature, 12);
  assert.equal(readCachedForecast(1, read, now, 'celsius'), null);
  const location = { ...entry('celsius'), area: '3181,11998' };
  const locationRead = (key) => key === 'forecast.location' ? location : null;
  assert.equal(readCachedLocationForecast(locationRead, now, undefined, 'celsius'), location);
  assert.equal(readCachedLocationForecast(locationRead, now, undefined, 'fahrenheit'), null);
  const legacy = { cityId: 2, savedAt: Date.parse('2026-11-30T02:15:00Z'), data: { timezone: 'Asia/Shanghai', current: { time: '2026-11-30T10:00' }, hourly: [], daily: [] } };
  const legacyRead = (key) => key === 'forecast.2' ? legacy : null;
  assert.equal(readCachedForecast(2, legacyRead, now, 'celsius'), legacy);
  assert.equal(readCachedForecast(2, legacyRead, now, 'fahrenheit'), null);
});

test('预报请求按所选温度单位携带 temperature_unit 参数', async () => {
  const { fetchForecast, fetchCityRanges } = await import('../src/weather.js');
  const city = { id: 1, latitude: 31.77, longitude: 119.95 };
  const seen = [];
  const fetcher = async (url) => {
    seen.push(url.searchParams.get('temperature_unit'));
    return { ok: true, json: async () => ({
      timezone: 'Asia/Shanghai',
      current: { time: '2026-11-30T10:00' },
      hourly: { time: ['2026-11-30T10:00'], temperature_2m: [8], precipitation_probability: [0] },
      daily: { time: ['2026-11-30'], temperature_2m_max: [20], temperature_2m_min: [6] },
    }) };
  };
  await fetchForecast(city, { fetcher, unit: 'fahrenheit' });
  await fetchForecast(city, { fetcher });
  await fetchCityRanges([city], { fetcher, unit: 'fahrenheit' });
  assert.deepEqual(seen, ['fahrenheit', 'celsius', 'fahrenheit']);
});

test('白昼进度以日出和日落为边界，夜间或缺少有效时间时不显示', async () => {
  const { daylightProgress } = await import('../src/weather.js');
  const day = { sunrise: '07:00', sunset: '17:00' };
  assert.equal(daylightProgress(day, '07:00'), 0);
  assert.equal(daylightProgress(day, '12:00'), .5);
  assert.equal(daylightProgress(day, '17:00'), 1);
  assert.equal(daylightProgress(day, '06:59'), null);
  assert.equal(daylightProgress(day, '17:01'), null);
  assert.equal(daylightProgress({ sunrise: null, sunset: '17:00' }, '12:00'), null);
  assert.equal(daylightProgress({ sunrise: '17:00', sunset: '07:00' }, '12:00'), null);
  assert.equal(daylightProgress(day, '12:60'), null);
});

test('温度极值跳过缺失值，并列取最早，恒温只标记一个点', async () => {
  const { temperatureExtremes } = await import('../src/weather.js');
  const hours = (values) => values.map((temperature) => ({ temperature }));
  assert.deepEqual(temperatureExtremes(hours([null, -4, 6, -4, 6, 0])), { low: 1, high: 2 });
  assert.deepEqual(temperatureExtremes(hours([0, 0])), { low: 0, high: 0 });
  assert.deepEqual(temperatureExtremes(hours([null, null])), { low: -1, high: -1 });
});

test('日期列按所选格式显示月日、日月、年月日及简写年份变体', async () => {
  const { dayNumber } = await import('../src/weather.js');
  assert.equal(dayNumber('2026-11-30', 'md'), '11-30');
  assert.equal(dayNumber('2026-11-30', 'dm'), '30-11');
  assert.equal(dayNumber('2026-11-30', 'ymd'), '2026-11-30');
  assert.equal(dayNumber('2026-11-30', 'ydm'), '2026-30-11');
  assert.equal(dayNumber('2026-11-30', 'y2md'), '26-11-30');
  assert.equal(dayNumber('2026-11-30', 'y2dm'), '26-30-11');
  assert.equal(dayNumber('2026-11-30'), '11-30');
  assert.equal(dayNumber('', 'md'), '');
  assert.equal(dayNumber('2026-11-3x', 'md'), '');
  assert.equal(dayNumber('2026-11-30', 'dm', '/', true), '30/11');
  assert.equal(dayNumber('2026-11-30', 'md', '.', true), '11.30');
  assert.equal(dayNumber('2026-03-05', 'ymd', '.', false), '2026.3.5');
  assert.equal(dayNumber('2026-03-05', 'y2md', '-', false), '26-3-5');
  assert.equal(dayNumber('2026-03-05', 'y2dm', '-', false), '26-5-3');
  assert.equal(dayNumber('2026-03-05', 'md', '-', false), '3-5');
  assert.equal(dayNumber('2026-03-05', 'dm', '-', false), '5-3');
  assert.equal(dayNumber('2026-03-05', 'md', '-', true), '03-05');
});
