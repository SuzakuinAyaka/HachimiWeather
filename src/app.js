import { cacheIsUsable, cityTime, defaultCity, fetchForecast, isCity, searchCities } from './weather.js';
import { byId, element, icon, renderForecast } from './render.js';

const hero = byId('top');
const cityDialog = byId('city-dialog');
const settingsDialog = byId('settings-dialog');
const saverTools = byId('saver-tools');
const themeSelect = byId('appearance');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const settingInputs = [...document.querySelectorAll('[data-setting]')];
const defaults = { clock: true, date: true, city: true, temperature: true, forecast: false, motion: true, performance: false, theme: 'system' };
const interval = 15 * 60 * 1000;

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(`hachimi.${key}`));
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(`hachimi.${key}`, JSON.stringify(value));
  } catch {
    // 浏览器禁用存储时，设置在本次打开期间仍然有效。
  }
}

const savedSettings = read('settings');
const settings = { ...defaults };
// 旧版用 clock 同时控制时间和日期。
if (typeof savedSettings?.clock === 'boolean') settings.date = savedSettings.clock;
for (const input of settingInputs) {
  if (typeof savedSettings?.[input.name] === 'boolean') settings[input.name] = savedSettings[input.name];
}
if (['light', 'dark'].includes(savedSettings?.theme)) settings.theme = savedSettings.theme;

const savedCity = read('city');
let city = isCity(savedCity) ? savedCity : defaultCity;
let data = null;
let status = 'loading';
let lastRequest = 0;
let forecastRequest;
let searchRequest;
let saver = false;
let usedFullscreen = false;
let hideToolsTimer;
let wakeLock;
let requestingWakeLock = false;
let heroVisible = true;

function render() {
  renderForecast({ city, data, status });
  applySettings();
}

async function loadWeather() {
  forecastRequest?.abort();
  const request = new AbortController();
  const requestedCity = city;
  forecastRequest = request;
  lastRequest = Date.now();
  const cached = read('forecast');
  if (!data) {
    if (cached?.cityId === city.id && cacheIsUsable(cached.data, cached.savedAt, new Date())) {
      data = cached.data;
      status = 'refreshing';
    } else {
      status = 'loading';
    }
    render();
  }

  try {
    const forecast = await fetchForecast(requestedCity, { signal: request.signal });
    if (request.signal.aborted) return;
    data = forecast;
    status = 'ready';
    save('forecast', { cityId: requestedCity.id, data, savedAt: Date.now() });
  } catch {
    if (request.signal.aborted) return;
    const useCache = cached?.cityId === requestedCity.id && cacheIsUsable(cached.data, cached.savedAt, new Date());
    data = useCache ? cached.data : null;
    status = useCache ? 'cached' : 'error';
  }
  render();
}

const longDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' });

function updateClock() {
  if (!saver || (!settings.clock && !settings.date)) return;
  const { date, clock } = cityTime(new Date(), data?.timezone || city.timezone);
  const node = byId('clock');
  const datetime = `${date}T${clock}`;
  if (node.dateTime === datetime) return;
  node.dateTime = datetime;
  node.textContent = clock;
  byId('clock-date').textContent = longDate.format(new Date(`${date}T12:00:00Z`));
}

function applySettings() {
  document.documentElement.dataset.theme = settings.theme === 'system' ? (systemTheme.matches ? 'dark' : 'light') : settings.theme;
  document.documentElement.toggleAttribute('data-performance', settings.performance);
  hero.dataset.motion = settings.motion ? 'on' : 'off';
  byId('city-button').hidden = saver;
  byId('saver-city').hidden = !saver || !settings.city;
  byId('temperature-block').hidden = saver && !settings.temperature;
  byId('weather-message').hidden = status !== 'cached' || (saver && !settings.temperature);
  byId('quick-forecast').hidden = saver && !settings.forecast;
  byId('saver-clock').hidden = !saver || (!settings.clock && !settings.date);
  byId('clock').hidden = !settings.clock;
  byId('clock-date').hidden = !settings.date;
  updateClock();
}

function revealTools() {
  if (!saver) return;
  saverTools.dataset.active = '';
  clearTimeout(hideToolsTimer);
  hideToolsTimer = setTimeout(() => { delete saverTools.dataset.active; }, 3000);
}

async function keepScreenAwake() {
  if (!saver || document.hidden || !navigator.wakeLock || wakeLock || requestingWakeLock) return;
  requestingWakeLock = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!saver) {
      await lock.release();
      return;
    }
    if (lock.released) return;
    wakeLock = lock;
    lock.addEventListener('release', () => {
      if (wakeLock === lock) wakeLock = null;
    }, { once: true });
  } catch {
    // 不能锁定屏幕时，普通全屏模式仍可使用。
  } finally {
    requestingWakeLock = false;
  }
}

function setSaver(active) {
  saver = active;
  document.body.toggleAttribute('data-saver', active);
  saverTools.hidden = !active;
  byId('details').hidden = active;
  applySettings();

  if (active) {
    hero.scrollIntoView({ behavior: 'instant' });
    revealTools();
    byId('exit-saver').focus({ preventScroll: true });
    return;
  }

  if (settingsDialog.open) settingsDialog.close();
  clearTimeout(hideToolsTimer);
  delete saverTools.dataset.active;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  byId('enter-saver').focus({ preventScroll: true });
}

function enterSaver() {
  setSaver(true);
  if (document.fullscreenEnabled) document.documentElement.requestFullscreen().catch(() => {});
  void keepScreenAwake();
}

function exitSaver() {
  setSaver(false);
  if (document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
}

function updateMotion() {
  hero.toggleAttribute('data-paused', document.hidden || !heroVisible);
}

function selectCity(nextCity) {
  city = nextCity;
  data = null;
  save('city', city);
  cityDialog.close();
  void loadWeather();
}

function showSearchResults(results) {
  const rows = results.map((result) => {
    const row = element('li');
    const button = element('button');
    button.type = 'button';
    const location = element('span', null, result.name);
    if (result.region) location.append(element('small', null, result.region));
    button.append(location, icon('chevron'));
    button.addEventListener('click', () => selectCity(result));
    row.append(button);
    return row;
  });
  byId('city-results').replaceChildren(...rows);
}

async function handleSearch(event) {
  event.preventDefault();
  searchRequest?.abort();
  showSearchResults([]);
  const query = byId('city-query').value.trim();
  const message = byId('search-message');
  if (Array.from(query).length < 2) {
    message.textContent = '输入至少 2 个字符搜索城市';
    return;
  }
  const request = new AbortController();
  searchRequest = request;
  message.textContent = '正在搜索…';
  try {
    const results = await searchCities(query, { signal: request.signal });
    if (request.signal.aborted) return;
    message.textContent = results.length ? `找到 ${results.length} 个地点` : '没有找到城市，试试其他写法';
    showSearchResults(results);
  } catch {
    if (!request.signal.aborted) message.textContent = '暂时无法搜索城市，请重试';
  }
}

for (const dialog of [cityDialog, settingsDialog]) {
  dialog.querySelector('.close-button').addEventListener('click', () => dialog.close());
}
byId('city-button').addEventListener('click', () => {
  byId('city-form').reset();
  byId('search-message').textContent = '输入至少 2 个字符搜索城市';
  showSearchResults([]);
  cityDialog.showModal();
});
byId('city-form').addEventListener('submit', handleSearch);
byId('city-query').addEventListener('input', () => {
  searchRequest?.abort();
  showSearchResults([]);
  byId('search-message').textContent = '输入至少 2 个字符搜索城市';
});
cityDialog.addEventListener('close', () => searchRequest?.abort());

document.querySelectorAll('.settings-trigger').forEach((button) => {
  button.addEventListener('click', () => settingsDialog.showModal());
});
settingsDialog.addEventListener('close', revealTools);
for (const input of settingInputs) {
  input.checked = settings[input.name];
  input.addEventListener('change', () => {
    settings[input.name] = input.checked;
    save('settings', settings);
    applySettings();
  });
}
themeSelect.value = settings.theme;
themeSelect.addEventListener('change', () => {
  settings.theme = themeSelect.value;
  save('settings', settings);
  applySettings();
});
systemTheme.addEventListener('change', applySettings);

byId('retry-weather').addEventListener('click', () => { void loadWeather(); });
const forecastToggle = byId('forecast-toggle');
forecastToggle.addEventListener('click', () => {
  const more = byId('quick-more');
  const expanded = more.inert;
  more.inert = !expanded;
  forecastToggle.setAttribute('aria-expanded', String(expanded));
  forecastToggle.querySelector('span').textContent = expanded ? '收起' : '展开 7 天';
  byId('quick-title').textContent = expanded ? '未来 7 天' : '未来 3 天';
});
byId('enter-saver').addEventListener('click', enterSaver);
byId('exit-saver').addEventListener('click', exitSaver);
hero.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse') revealTools();
});
document.addEventListener('keydown', (event) => {
  if (saver && event.key === 'Escape' && !document.fullscreenElement && !settingsDialog.open) exitSaver();
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement === document.documentElement) {
    if (saver) usedFullscreen = true;
    else document.exitFullscreen().catch(() => {});
  } else if (usedFullscreen) {
    usedFullscreen = false;
    if (saver) setSaver(false);
  }
});
document.addEventListener('visibilitychange', () => {
  updateMotion();
  if (document.hidden) return;
  updateClock();
  void keepScreenAwake();
  if (Date.now() - lastRequest >= interval) void loadWeather();
});

new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  updateMotion();
}).observe(hero);
setInterval(() => {
  if (!document.hidden && Date.now() - lastRequest >= interval) void loadWeather();
}, 60_000);
setInterval(() => { if (!document.hidden) updateClock(); }, 1_000);
setTimeout(() => { hero.dataset.detailsQuiet = ''; }, 5_000);
void loadWeather();
