import assert from 'node:assert/strict';
import test from 'node:test';

test('预报请求按当地时区覆盖今天和未来七天', async () => {
  const { forecastUrl } = await import('../src/weather.js');
  const url = forecastUrl({ latitude: 31.81, longitude: 119.97 });
  assert.equal(url.origin, 'https://api.open-meteo.com');
  assert.equal(url.searchParams.get('latitude'), '31.81');
  assert.equal(url.searchParams.get('longitude'), '119.97');
  assert.equal(url.searchParams.get('timezone'), 'auto');
  assert.equal(url.searchParams.get('forecast_days'), '8');
  assert.ok(url.searchParams.get('current').split(',').includes('is_day'));
  assert.ok(url.searchParams.get('daily').split(',').includes('sunset'));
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
